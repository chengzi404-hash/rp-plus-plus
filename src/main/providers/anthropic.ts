import type { CompleteArgs, ProviderResult, ToolCall, ToolName } from '../../shared/types'

type WireBlock = Record<string, unknown>

interface AnthropicResponse {
  content?: {
    type?: string
    text?: string
    id?: string
    name?: string
    input?: Record<string, unknown>
  }[]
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
      push('user', [{ type: 'text', text: message.content }])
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

export async function anthropicComplete(args: CompleteArgs): Promise<ProviderResult> {
  const { provider, model, messages, tools, signal } = args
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
      }))
    })
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`Anthropic error ${response.status}: ${body.slice(0, 500)}`)
  }

  const data = (await response.json()) as AnthropicResponse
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
