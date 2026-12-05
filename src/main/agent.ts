import { findSubAgent, SUBAGENT_DEFINITIONS, TOOL_DEFINITIONS } from '../shared/config'
import type {
  AgentEvent,
  AppConfig,
  ChatMessage,
  ImageAttachment,
  SubAgentDefinition,
  ToolCall,
  ToolDefinition,
  ToolName
} from '../shared/types'
import { getConfig } from './config-store'
import { gate } from './gating'
import { complete } from './providers'
import { buildSubAgentPrompt, buildSystemPrompt } from './prompt'
import { advertiseSkills, listSkills } from './skills'
import { executeTool, type ToolResult } from './tools'

const SUBAGENT_OUTPUT_LIMIT = 20000

const controllers = new Map<string, AbortController>()

export function abortAgent(id: string): void {
  controllers.get(id)?.abort()
}

function clamp(text: string): string {
  if (text.length <= SUBAGENT_OUTPUT_LIMIT) return text
  return `${text.slice(0, SUBAGENT_OUTPUT_LIMIT)}\n… (${text.length - SUBAGENT_OUTPUT_LIMIT} characters truncated)`
}

interface LoopOptions {
  config: AppConfig
  tools: ToolDefinition[]
  systemPrompt: string
  messages: ChatMessage[]
  signal: AbortSignal
  emit: (event: AgentEvent) => void
}

async function runLoop(options: LoopOptions): Promise<string> {
  const { config, tools, systemPrompt, messages, signal, emit } = options
  const provider = config.providers.find((item) => item.id === config.settings.activeProviderId)
  const model = config.settings.activeModel
  if (!provider || !model) {
    throw new Error('No provider or model selected. Open settings to configure one.')
  }

  const history: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...messages.filter((message) => message.role !== 'system')
  ]

  for (;;) {
    const result = await complete({
      provider,
      model,
      messages: history,
      tools,
      signal,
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
        const verdict = await gate(call, config, emit, signal)
        let outcome: ToolResult
        if (verdict !== true) {
          outcome = { ok: false, output: verdict }
        } else if (call.name === 'task') {
          outcome = await runSubAgent(call, config, emit, signal)
        } else {
          outcome = await executeTool(call)
        }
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
    return result.content
  }
}

async function runSubAgent(
  call: ToolCall,
  config: AppConfig,
  emit: (event: AgentEvent) => void,
  signal: AbortSignal
): Promise<ToolResult> {
  const agentId = typeof call.arguments.agent === 'string' ? call.arguments.agent : ''
  const prompt = typeof call.arguments.prompt === 'string' ? call.arguments.prompt : ''
  const description =
    typeof call.arguments.description === 'string' ? call.arguments.description : ''
  if (!agentId) return { ok: false, output: 'Missing required argument: agent' }
  if (!prompt) return { ok: false, output: 'Missing required argument: prompt' }
  const agent = findSubAgent(agentId)
  if (!agent) {
    const available = SUBAGENT_DEFINITIONS.map((item) => item.id).join(', ')
    return { ok: false, output: `Unknown sub-agent: ${agentId}. Available: ${available}` }
  }

  const tools = subAgentTools(agent, config)

  emit({ type: 'subagent_start', parentId: call.id, agent: agent.id, description })

  const relay = (event: AgentEvent): void => {
    if (event.type === 'done') return
    if (event.type === 'approval_request') {
      emit(event)
      return
    }
    emit({ type: 'subagent_event', parentId: call.id, event })
  }

  try {
    const report = await runLoop({
      config,
      tools,
      systemPrompt: buildSubAgentPrompt(config, agent),
      messages: [{ role: 'user', content: prompt }],
      signal,
      emit: relay
    })
    const trimmed = report.trim()
    return { ok: true, output: clamp(trimmed || '(sub-agent returned no report)') }
  } catch (error) {
    if (signal.aborted) {
      return { ok: false, output: 'Sub-agent run was aborted.' }
    }
    return { ok: false, output: error instanceof Error ? error.message : String(error) }
  }
}

function subAgentTools(agent: SubAgentDefinition, config: AppConfig): ToolDefinition[] {
  return agent.tools
    .filter((name): name is ToolName => config.settings.enabledTools.includes(name))
    .map((name) => TOOL_DEFINITIONS.find((tool) => tool.name === name))
    .filter((tool): tool is ToolDefinition => tool !== undefined)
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
  const controller = new AbortController()
  controllers.set(id, controller)

  try {
    await runLoop({
      config,
      tools,
      systemPrompt: buildSystemPrompt(config, advertised),
      messages: incoming,
      signal: controller.signal,
      emit
    })
  } catch (error) {
    if (!controller.signal.aborted) {
      emit({ type: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  } finally {
    controllers.delete(id)
    emit({ type: 'done' })
  }
}
