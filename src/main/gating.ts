import { TOOL_DEFINITIONS } from '../shared/config'
import type { AgentEvent, AppConfig, ToolCall } from '../shared/types'

const approvals = new Map<string, (allow: boolean) => void>()

export function resolveApproval(requestId: string, allow: boolean): void {
  approvals.get(requestId)?.(allow)
}

export function requestApproval(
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

export async function gate(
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
