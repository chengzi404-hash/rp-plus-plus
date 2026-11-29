import type { CompleteArgs, ProviderResult, ToolCall, ToolName } from '../../shared/types'

type WireItem = Record<string, unknown>

interface ResponsesResponse {
  output?: {
    type?: string
    content?: { type?: string; text?: string }[]
    call_id?: string
    id?: string
    name?: string
    arguments?: string
  }[]
}

function buildInput(messages: CompleteArgs['messages']): WireItem[] {
  const input: WireItem[] = []
  for (const message of messages) {
    if (message.role === 'tool') {
      input.push({
        type: 'function_call_output',
        call_id: message.toolCallId,
        output: message.content
      })
    } else if (message.role === 'assistant') {
      input.push({ role: 'assistant', content: message.content })
      for (const call of message.toolCalls ?? []) {
        input.push({
          type: 'function_call',
          call_id: call.id,
          name: call.name,
          arguments: JSON.stringify(call.arguments)
        })
      }
    } else {
      input.push({ role: message.role, content: message.content })
    }
  }
  return input
}

export async function responsesComplete(args: CompleteArgs): Promise<ProviderResult> {
  const { provider, model, messages, tools, signal } = args
  const endpoint = `${provider.baseUrl.replace(/\/$/, '')}/responses`

  const response = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${provider.apiKey}`
    },
    body: JSON.stringify({
      model,
      input: buildInput(messages),
      tools: tools.map((tool) => ({
        type: 'function',
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters
      }))
    })
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`Responses error ${response.status}: ${body.slice(0, 500)}`)
  }

  const data = (await response.json()) as ResponsesResponse
  let content = ''
  const toolCalls: ToolCall[] = []
  for (const [index, item] of (data.output ?? []).entries()) {
    if (item.type === 'message') {
      for (const part of item.content ?? []) {
        if (part.type === 'output_text' && part.text) content += part.text
      }
    } else if (item.type === 'function_call' && item.name) {
      let parsed: Record<string, unknown>
      try {
        parsed = JSON.parse(item.arguments ?? '{}') as Record<string, unknown>
      } catch {
        parsed = {}
      }
      toolCalls.push({
        id: item.call_id ?? item.id ?? `tool_${index}`,
        name: item.name as ToolName,
        arguments: parsed
      })
    }
  }
  return { content, toolCalls }
}
