import { TOOL_DEFINITIONS } from '../shared/config'
import type {
  AgentEvent,
  AppConfig,
  ChatMessage,
  ImageAttachment,
  ToolCall,
  ToolDefinition
} from '../shared/types'
import { getConfig } from './config-store'
import { complete } from './providers'
import { buildSystemPrompt } from './prompt'
import { advertiseSkills, listSkills } from './skills'
import { executeTool } from './tools'

const MAX_TURNS = 12
const controllers = new Map<string, AbortController>()
const approvals = new Map<string, (allow: boolean) => void>()

export function abortAgent(id: string): void {
  controllers.get(id)?.abort()
}

export function resolveApproval(requestId: string, allow: boolean): void {
  approvals.get(requestId)?.(allow)
}

function requestApproval(
  call: ToolCall,
  emit: (event: AgentEvent) => void,
  signal: AbortSignal
): Promise<boolean> {
  const requestId = `approval-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  return new Promise<boolean>((resolve) => {
    let settled = false
    const finish = (allow: boolean): void => {
      if (settled) return
      settled = true
      approvals.delete(requestId)
      resolve(allow)
    }
    const onAbort = (): void => finish(false)
    if (signal.aborted) {
      resolve(false)
      return
    }
    approvals.set(requestId, finish)
    signal.addEventListener('abort', onAbort, { once: true })
    emit({ type: 'approval_request', requestId, call })
  })
}

async function gate(
  call: ToolCall,
  config: AppConfig,
  emit: (event: AgentEvent) => void,
  signal: AbortSignal
): Promise<true | string> {
  const definition = TOOL_DEFINITIONS.find((tool) => tool.name === call.name)
  if (!definition) return `Unknown tool: ${call.name}`
  if (!config.settings.enabledTools.includes(call.name)) {
    return `Tool "${call.name}" is disabled in settings.`
  }
  if (!definition.dangerous) return true

  if (config.settings.permission === 'bypass') return true
  if (config.settings.permission === 'read-only') {
    return 'Permission denied: the current permission level is read-only.'
  }
  if (config.settings.permission === 'ask') {
    const allow = await requestApproval(call, emit, signal)
    return allow ? true : 'The user denied this action.'
  }
  return true
}

export async function runAgent(
  id: string,
  incoming: ChatMessage[],
  emit: (event: AgentEvent) => void
): Promise<void> {
  const config = getConfig()
  const provider = config.providers.find((item) => item.id === config.settings.activeProviderId)
  const model = config.settings.activeModel

  if (!provider || !model) {
    emit({
      type: 'error',
      message: 'No provider or model selected. Open settings to configure one.'
    })
    emit({ type: 'done' })
    return
  }

  const skills = listSkills(config.workspace)
  const advertised = advertiseSkills(skills)
  const tools: ToolDefinition[] = TOOL_DEFINITIONS.filter((tool) =>
    config.settings.enabledTools.includes(tool.name)
  ).filter((tool) => tool.name !== 'skill' || skills.length > 0)
  const history: ChatMessage[] = [
    { role: 'system', content: buildSystemPrompt(config, advertised) },
    ...incoming.filter((message) => message.role !== 'system')
  ]
  const controller = new AbortController()
  controllers.set(id, controller)

  try {
    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      const result = await complete({
        provider,
        model,
        messages: history,
        tools,
        signal: controller.signal,
        onDelta: (delta) => {
          if (delta.reasoning) emit({ type: 'reasoning_segment', content: delta.reasoning })
          if (delta.content) emit({ type: 'assistant_segment', content: delta.content })
          if (delta.toolCall) emit({ type: 'tool_call_streaming' })
        }
      })

      if (result.toolCalls.length > 0) {
        emit({ type: 'tool_call', calls: result.toolCalls })
        history.push({ role: 'assistant', content: result.content, toolCalls: result.toolCalls })
        const images: ImageAttachment[] = []
        for (const call of result.toolCalls) {
          emit({ type: 'tool_start', call })
          const verdict = await gate(call, config, emit, controller.signal)
          const outcome =
            verdict === true
              ? await executeTool(call)
              : { ok: false, output: verdict, diff: undefined, image: undefined }
          emit({
            type: 'tool_end',
            call,
            ok: outcome.ok,
            output: outcome.output,
            diff: outcome.diff
          })
          history.push({
            role: 'tool',
            toolCallId: call.id,
            name: call.name,
            content: outcome.output
          })
          if (outcome.image) images.push(outcome.image)
        }
        if (images.length > 0) {
          history.push({
            role: 'user',
            content: `Attached ${images.length} reference image${images.length > 1 ? 's' : ''} read from the workspace.`,
            images
          })
        }
        continue
      }

      history.push({ role: 'assistant', content: result.content })
      break
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      emit({ type: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  } finally {
    controllers.delete(id)
    emit({ type: 'done' })
  }
}
