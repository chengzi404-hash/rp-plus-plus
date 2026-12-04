import type { CompleteArgs, ProviderResult, ToolCall, ToolName } from '../../shared/types'
import { isEventStream, parseArguments, readSse } from './stream'

type WireBlock = Record<string, unknown>

interface AnthropicResponse {
  content?: {
    type?: string
    text?: string
    thinking?: string
    id?: string
    name?: string
    input?: Record<string, unknown>
  }[]
}

interface AnthropicStreamEvent {
  type?: string
  index?: number
  content_block?: { type?: string; id?: string; name?: string }
  delta?: { type?: string; text?: string; thinking?: string; partial_json?: string }
}

function buildMessages(
  messages: CompleteArgs['messages']
): { role: 'user' | 'assistant'; content: WireBlock[] }[] {
  const out: { role: 'user' | 'assistant'; content: WireBlock[] }[] = []
  const push = (role: 'user' | 'assistant', blocks: WireBlock[]): void => {
    if (blocks.length === 0) return
    const last = out[out.length - 1]
    if (last && last.role === role) last.content.push(...blocks)
    else out.push({ role, content: blocks })
  }

  for (const message of messages) {
    if (message.role === 'system') continue
    if (message.role === 'user') {
      const blocks: WireBlock[] = []
      if (message.content) blocks.push({ type: 'text', text: message.content })
      for (const image of message.images ?? []) {
        blocks.push({
          type: 'image',
          source: { type: 'base64', media_type: image.mediaType, data: image.data }
        })
      }
      push('user', blocks)
    } else if (message.role === 'assistant') {
      const blocks: WireBlock[] = []
      if (message.content) blocks.push({ type: 'text', text: message.content })
      for (const call of message.toolCalls ?? []) {
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments })
      }
      push('assistant', blocks)
    } else if (message.role === 'tool') {
      push('user', [
        { type: 'tool_result', tool_use_id: message.toolCallId, content: message.content }
      ])
    }
  }
  return out
}

function parseJson(data: AnthropicResponse): ProviderResult {
  let content = ''
  const toolCalls: ToolCall[] = []
  for (const [index, block] of (data.content ?? []).entries()) {
    if (block.type === 'text' && block.text) {
      content += block.text
    } else if (block.type === 'tool_use' && block.name) {
      toolCalls.push({
        id: block.id ?? `tool_${index}`,
        name: block.name as ToolName,
        arguments: block.input ?? {}
      })
    }
  }
  return { content, toolCalls }
}

export async function anthropicComplete(args: CompleteArgs): Promise<ProviderResult> {
  const { provider, model, messages, tools, signal, onDelta } = args
  const root = provider.baseUrl.replace(/\/$/, '')
  const endpoint = root.endsWith('/v1') ? `${root}/messages` : `${root}/v1/messages`
  const system = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n')

  const response = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': provider.apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system: system || undefined,
      messages: buildMessages(messages),
      tools: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters
      })),
      stream: true
    })
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`Anthropic error ${response.status}: ${body.slice(0, 500)}`)
  }

  if (!isEventStream(response)) {
    const result = parseJson((await response.json()) as AnthropicResponse)
    if (result.content) onDelta?.({ content: result.content })
    return result
  }

  let content = ''
  let announcedToolCall = false
  const blocks = new Map<
    number,
    { type?: string; id?: string; name?: string; text: string; thinking: string; json: string }
  >()

  await readSse(response, (data) => {
    let event: AnthropicStreamEvent
    try {
      event = JSON.parse(data) as AnthropicStreamEvent
    } catch {
      return
    }

    if (event.type === 'content_block_start') {
      const index = event.index ?? 0
      const block = event.content_block ?? {}
      blocks.set(index, {
        type: block.type,
        id: block.id,
        name: block.name,
        text: '',
        thinking: '',
        json: ''
      })
      if (block.type === 'tool_use' && !announcedToolCall) {
        announcedToolCall = true
        onDelta?.({ toolCall: true })
      }
      return
    }

    if (event.type !== 'content_block_delta') return
    const index = event.index ?? 0
    const block = blocks.get(index) ?? { text: '', thinking: '', json: '' }
    const delta = event.delta ?? {}

    if (delta.type === 'text_delta' && delta.text) {
      block.text += delta.text
      content += delta.text
      onDelta?.({ content: delta.text })
    } else if (delta.type === 'thinking_delta' && delta.thinking) {
      block.thinking += delta.thinking
      onDelta?.({ reasoning: delta.thinking })
    } else if (delta.type === 'input_json_delta' && delta.partial_json) {
      block.json += delta.partial_json
    }
    blocks.set(index, block)
  })

  const toolCalls: ToolCall[] = []
  for (const [index, block] of blocks.entries()) {
    if (block.type === 'tool_use' && block.name) {
      toolCalls.push({
        id: block.id ?? `tool_${index}`,
        name: block.name as ToolName,
        arguments: parseArguments(block.json)
      })
    }
  }

  return { content, toolCalls }
}
