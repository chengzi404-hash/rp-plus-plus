import { BrowserWindow, dialog } from 'electron'
import { TOOL_DEFINITIONS } from '../shared/config'
import type { AgentEvent, AppConfig, ChatMessage, ToolCall, ToolDefinition } from '../shared/types'
import { getConfig } from './config-store'
import { complete } from './providers'
import { executeTool } from './tools'

const MAX_TURNS = 12
const controllers = new Map<string, AbortController>()

export function abortAgent(id: string): void {
  controllers.get(id)?.abort()
}

async function gate(
  call: ToolCall,
  config: AppConfig,
  window?: BrowserWindow
): Promise<true | string> {
  const definition = TOOL_DEFINITIONS.find((tool) => tool.name === call.name)
  if (!definition) return `Unknown tool: ${call.name}`
  if (!config.settings.enabledTools.includes(call.name)) {
    return `Tool "${call.name}" is disabled in settings.`
  }
  if (!definition.dangerous) return true

  if (config.settings.permission === 'read-only') {
    return 'Permission denied: the current permission level is read-only.'
  }

  if (config.settings.permission === 'ask' && window) {
    const result = await dialog.showMessageBox(window, {
      type: 'question',
      buttons: ['Allow', 'Deny'],
      defaultId: 1,
      cancelId: 1,
      title: 'Confirm tool execution',
      message: `Allow "${call.name}" to run?`,
      detail: JSON.stringify(call.arguments, null, 2).slice(0, 1000)
    })
    return result.response === 0 ? true : 'The user denied this action.'
  }

  return true
}

export async function runAgent(
  id: string,
  incoming: ChatMessage[],
  emit: (event: AgentEvent) => void,
  window?: BrowserWindow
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

  const tools: ToolDefinition[] = TOOL_DEFINITIONS.filter((tool) =>
    config.settings.enabledTools.includes(tool.name)
  )
  const history: ChatMessage[] = [...incoming]
  const controller = new AbortController()
  controllers.set(id, controller)

  try {
    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      const result = await complete({
        provider,
        model,
        messages: history,
        tools,
        signal: controller.signal
      })

      if (result.toolCalls.length > 0) {
        history.push({ role: 'assistant', content: result.content, toolCalls: result.toolCalls })
        for (const call of result.toolCalls) {
          emit({ type: 'tool_start', call })
          const verdict = await gate(call, config, window)
          const outcome =
            verdict === true ? await executeTool(call) : { ok: false, output: verdict }
          emit({ type: 'tool_end', call, ok: outcome.ok, output: outcome.output })
          history.push({
            role: 'tool',
            toolCallId: call.id,
            name: call.name,
            content: outcome.output
          })
        }
        continue
      }

      history.push({ role: 'assistant', content: result.content })
      emit({ type: 'assistant', content: result.content })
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
