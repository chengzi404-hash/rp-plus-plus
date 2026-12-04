import type { CompleteArgs, ProviderResult, ToolCall, ToolName } from '../../shared/types'
import { isEventStream, parseArguments, readSse } from './stream'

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

interface ResponsesStreamEvent {
  type?: string
  delta?: string
  arguments?: string
  item_id?: string
  item?: { type?: string; call_id?: string; id?: string; name?: string; arguments?: string }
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
    } else if (message.role === 'user' && message.images && message.images.length > 0) {
      input.push({
        role: 'user',
        content: [
          { type: 'input_text', text: message.content },
          ...message.images.map((image) => ({
            type: 'input_image',
            image_url: `data:${image.mediaType};base64,${image.data}`
          }))
        ]
      })
    } else {
      input.push({ role: message.role, content: message.content })
    }
  }
  return input
}

function parseJson(data: ResponsesResponse): ProviderResult {
  let content = ''
  const toolCalls: ToolCall[] = []
  for (const [index, item] of (data.output ?? []).entries()) {
    if (item.type === 'message') {
      for (const part of item.content ?? []) {
        if (part.type === 'output_text' && part.text) content += part.text
      }
    } else if (item.type === 'function_call' && item.name) {
      toolCalls.push({
        id: item.call_id ?? item.id ?? `tool_${index}`,
        name: item.name as ToolName,
        arguments: parseArguments(item.arguments)
      })
    }
  }
  return { content, toolCalls }
}

export async function responsesComplete(args: CompleteArgs): Promise<ProviderResult> {
  const { provider, model, messages, tools, signal, onDelta } = args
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
      })),
      stream: true
    })
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`Responses error ${response.status}: ${body.slice(0, 500)}`)
  }

  if (!isEventStream(response)) {
    const result = parseJson((await response.json()) as ResponsesResponse)
    if (result.content) onDelta?.({ content: result.content })
    return result
  }

  let content = ''
  let announcedToolCall = false
  const calls = new Map<string, { id?: string; name?: string; arguments: string }>()

  await readSse(response, (data) => {
    let event: ResponsesStreamEvent
    try {
      event = JSON.parse(data) as ResponsesStreamEvent
    } catch {
      return
    }
    const type = event.type ?? ''

    if (type === 'response.output_text.delta' && event.delta) {
      content += event.delta
      onDelta?.({ content: event.delta })
      return
    }

    if (type.includes('reasoning') && type.endsWith('.delta') && event.delta) {
      onDelta?.({ reasoning: event.delta })
      return
    }

    if (type === 'response.output_item.added' && event.item?.type === 'function_call') {
      if (!announcedToolCall) {
        announcedToolCall = true
        onDelta?.({ toolCall: true })
      }
      const item = event.item
      const key = item.id ?? item.call_id ?? `tool_${calls.size}`
      calls.set(key, { id: item.call_id ?? item.id, name: item.name, arguments: '' })
      return
    }

    if (type === 'response.function_call_arguments.delta' && event.item_id) {
      const entry = calls.get(event.item_id) ?? { arguments: '' }
      entry.arguments += event.delta ?? ''
      calls.set(event.item_id, entry)
      return
    }

    if (type === 'response.function_call_arguments.done' && event.item_id) {
      const full = event.arguments ?? event.delta
      if (full) {
        const entry = calls.get(event.item_id) ?? { arguments: '' }
        entry.arguments = full
        calls.set(event.item_id, entry)
      }
      return
    }

    if (type === 'response.output_item.done' && event.item?.type === 'function_call') {
      const item = event.item
      const key = item.id ?? item.call_id ?? ''
      const entry = calls.get(key)
      if (entry) {
        if (item.name) entry.name = item.name
        if (item.arguments) entry.arguments = item.arguments
      } else if (item.name) {
        calls.set(key || `tool_${calls.size}`, {
          id: item.call_id ?? item.id,
          name: item.name,
          arguments: item.arguments ?? ''
        })
      }
    }
  })

  const toolCalls: ToolCall[] = [...calls.values()]
    .filter((call) => call.name)
    .map((call, index) => ({
      id: call.id ?? `tool_${index}`,
      name: call.name as ToolName,
      arguments: parseArguments(call.arguments)
    }))

  return { content, toolCalls }
}
