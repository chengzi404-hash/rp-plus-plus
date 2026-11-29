import type { CompleteArgs, ProviderResult, ToolCall, ToolName } from '../../shared/types'

type WireMessage = Record<string, unknown>

interface OpenAIResponse {
  choices?: {
    message?: {
      content?: string | null
      tool_calls?: {
        id?: string
        function?: { name?: string; arguments?: string }
      }[]
    }
  }[]
}

function buildMessages(messages: CompleteArgs['messages']): WireMessage[] {
  return messages.map((message) => {
    if (message.role === 'tool') {
      return { role: 'tool', tool_call_id: message.toolCallId, content: message.content }
    }
    if (message.role === 'assistant') {
      return {
        role: 'assistant',
        content: message.content || null,
        tool_calls: message.toolCalls?.map((call) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: JSON.stringify(call.arguments) }
        }))
      }
    }
    return { role: message.role, content: message.content }
  })
}

export async function openaiComplete(args: CompleteArgs): Promise<ProviderResult> {
  const { provider, model, messages, tools, signal } = args
  const endpoint = `${provider.baseUrl.replace(/\/$/, '')}/chat/completions`

  const response = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${provider.apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: buildMessages(messages),
      tools: tools.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters
        }
      })),
      tool_choice: 'auto'
    })
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`OpenAI error ${response.status}: ${body.slice(0, 500)}`)
  }

  const data = (await response.json()) as OpenAIResponse
  const message = data.choices?.[0]?.message
  const content = message?.content ?? ''
  const toolCalls: ToolCall[] = (message?.tool_calls ?? []).map((call, index) => {
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(call.function?.arguments ?? '{}') as Record<string, unknown>
    } catch {
      parsed = {}
    }
    return {
      id: call.id ?? `tool_${index}`,
      name: (call.function?.name ?? '') as ToolName,
      arguments: parsed
    }
  })
  return { content, toolCalls }
}
