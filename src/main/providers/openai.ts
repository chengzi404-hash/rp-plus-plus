import type { CompleteArgs, ProviderResult, ToolCall, ToolName } from '../../shared/types'
import { isEventStream, parseArguments, readSse } from './stream'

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

interface OpenAIChunk {
  choices?: {
    delta?: {
      content?: string | null
      reasoning_content?: string | null
      reasoning?: string | null
      tool_calls?: {
        index?: number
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
    if (message.images && message.images.length > 0) {
      return {
        role: message.role,
        content: [
          { type: 'text', text: message.content },
          ...message.images.map((image) => ({
            type: 'image_url',
            image_url: { url: `data:${image.mediaType};base64,${image.data}` }
          }))
        ]
      }
    }
    return { role: message.role, content: message.content }
  })
}

function toToolCalls(calls: { id?: string; name?: string; arguments?: string }[]): ToolCall[] {
  return calls
    .filter((call) => call.name)
    .map((call, index) => ({
      id: call.id ?? `tool_${index}`,
      name: call.name as ToolName,
      arguments: parseArguments(call.arguments)
    }))
}

function parseJson(data: OpenAIResponse): ProviderResult {
  const message = data.choices?.[0]?.message
  return {
    content: message?.content ?? '',
    toolCalls: toToolCalls(
      (message?.tool_calls ?? []).map((call) => ({
        id: call.id,
        name: call.function?.name,
        arguments: call.function?.arguments
      }))
    )
  }
}

export async function openaiComplete(args: CompleteArgs): Promise<ProviderResult> {
  const { provider, model, messages, tools, signal, onDelta } = args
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
      tool_choice: 'auto',
      stream: true
    })
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`OpenAI error ${response.status}: ${body.slice(0, 500)}`)
  }

  if (!isEventStream(response)) {
    const result = parseJson((await response.json()) as OpenAIResponse)
    if (result.content) onDelta?.({ content: result.content })
    return result
  }

  let content = ''
  const calls = new Map<number, { id?: string; name?: string; arguments: string }>()
  let announcedToolCall = false

  await readSse(response, (data) => {
    if (data === '[DONE]') return
    let chunk: OpenAIChunk
    try {
      chunk = JSON.parse(data) as OpenAIChunk
    } catch {
      return
    }
    const delta = chunk.choices?.[0]?.delta
    if (!delta) return

    const reasoning = delta.reasoning_content ?? delta.reasoning
    if (reasoning) onDelta?.({ reasoning })

    if (delta.content) {
      content += delta.content
      onDelta?.({ content: delta.content })
    }

    for (const call of delta.tool_calls ?? []) {
      if (!announcedToolCall) {
        announcedToolCall = true
        onDelta?.({ toolCall: true })
      }
      const index = call.index ?? 0
      const entry = calls.get(index) ?? { arguments: '' }
      if (call.id) entry.id = call.id
      if (call.function?.name) entry.name = call.function.name
      if (call.function?.arguments) entry.arguments += call.function.arguments
      calls.set(index, entry)
    }
  })

  return {
    content,
    toolCalls: toToolCalls([...calls.values()])
  }
}
