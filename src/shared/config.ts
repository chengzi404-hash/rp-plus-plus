import {
  TOOL_NAMES,
  type AppConfig,
  type Provider,
  type ProviderKind,
  type ProviderModel,
  type SubAgentDefinition,
  type ToolDefinition,
  type ToolName
} from './types'

export const PROVIDER_KINDS: Record<
  ProviderKind,
  { label: string; baseUrl: string; path: string }
> = {
  anthropic: { label: 'Anthropic', baseUrl: 'https://api.anthropic.com', path: '/v1/messages' },
  openai: {
    label: 'OpenAI Chat',
    baseUrl: 'https://api.openai.com/v1',
    path: '/chat/completions'
  },
  responses: {
    label: 'OpenAI Responses',
    baseUrl: 'https://api.openai.com/v1',
    path: '/responses'
  }
}

export interface ProviderPreset {
  id: string
  name: string
  kind: ProviderKind
  baseUrl: string
  models: ProviderModel[]
}

export const CUSTOM_PROVIDER_ID = 'custom'

export const DEFAULT_MODEL_MAX_CTX = 128000

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { name: 'gpt-6.2-astra', maxCtx: 922000 },
      { name: 'gpt-6.2-sol', maxCtx: 922000 },
      { name: 'gpt-6.1-terra', maxCtx: 922000 },
      { name: 'gpt-6-luna', maxCtx: 922000 }
    ]
  },
  {
    id: 'openai-responses',
    name: 'OpenAI (Responses)',
    kind: 'responses',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { name: 'gpt-6.2-astra', maxCtx: 922000 },
      { name: 'gpt-6.2-sol', maxCtx: 922000 },
      { name: 'gpt-6.1-terra', maxCtx: 922000 },
      { name: 'gpt-6-luna', maxCtx: 922000 }
    ]
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    models: [
      { name: 'claude-sonnet-5-5', maxCtx: 1000000 },
      { name: 'claude-opus-5-5', maxCtx: 1000000 },
      { name: 'claude-haiku-5-5', maxCtx: 1000000 },
      { name: 'claude-fable-5-2', maxCtx: 1000000 }
    ]
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    models: [
      { name: 'deepseek-flash', maxCtx: 1048576 },
      { name: 'deepseek-v4-pro', maxCtx: 1048576 }
    ]
  },
  {
    id: 'moonshot',
    name: 'Moonshot AI',
    kind: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    models: [
      { name: 'kimi-k3.1-pro', maxCtx: 1048576 },
      { name: 'kimi-k3.1-pro-highspeed', maxCtx: 1048576 },
      { name: 'kimi-k3', maxCtx: 1048576 }
    ]
  }
]

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '').toLowerCase()
}

export function findPreset(kind: ProviderKind, baseUrl: string): ProviderPreset | undefined {
  const target = normalizeBaseUrl(baseUrl)
  return PROVIDER_PRESETS.find(
    (preset) => preset.kind === kind && normalizeBaseUrl(preset.baseUrl) === target
  )
}

export function isBuiltinProvider(provider: Pick<Provider, 'kind' | 'baseUrl'>): boolean {
  return Boolean(findPreset(provider.kind, provider.baseUrl))
}

export function isProviderAllowed(provider: Pick<Provider, 'id' | 'kind' | 'baseUrl'>): boolean {
  return provider.id === CUSTOM_PROVIDER_ID || isBuiltinProvider(provider)
}

export function normalizeProviderModels(
  kind: ProviderKind,
  baseUrl: string,
  models: unknown
): ProviderModel[] {
  if (!Array.isArray(models)) return []
  const preset = findPreset(kind, baseUrl)
  const out: ProviderModel[] = []
  const seen = new Set<string>()
  for (const entry of models) {
    let name = ''
    let maxCtx: number | undefined
    if (typeof entry === 'string') {
      name = entry.trim()
    } else if (entry && typeof entry === 'object') {
      const record = entry as { name?: unknown; maxCtx?: unknown }
      name = typeof record.name === 'string' ? record.name.trim() : ''
      if (typeof record.maxCtx === 'number' && record.maxCtx > 0) {
        maxCtx = Math.round(record.maxCtx)
      }
    }
    if (!name || seen.has(name)) continue
    seen.add(name)
    const presetMax = preset?.models.find((model) => model.name === name)?.maxCtx
    out.push({ name, maxCtx: maxCtx ?? presetMax ?? DEFAULT_MODEL_MAX_CTX })
  }
  return out
}

export function formatMaxCtx(maxCtx: number): string {
  if (!Number.isFinite(maxCtx) || maxCtx <= 0) return ''
  if (maxCtx >= 1000000) {
    return `${Number((maxCtx / 1000000).toFixed(2))}M`
  }
  if (maxCtx >= 1000) {
    return `${Number((maxCtx / 1000).toFixed(1))}K`
  }
  return String(maxCtx)
}

export const SUBAGENT_TOOLS: ToolName[] = [
  'read',
  'write',
  'edit',
  'run',
  'todoCreate',
  'todoList',
  'todoEdit',
  'webFetch',
  'webSearch',
  'skill'
]

export const SUBAGENT_DEFINITIONS: SubAgentDefinition[] = [
  {
    id: 'explore',
    name: 'Explore',
    description:
      'Read-only investigator for searching and understanding the codebase. Use it to locate where something lives, map how a feature works, or gather files and facts before editing. It cannot modify files or run commands.',
    tools: ['read', 'todoList', 'webFetch', 'webSearch', 'skill', 'run'],
    prompt: `You are a read-only exploration sub-agent. Investigate the codebase and report findings back to the parent agent.

Rules:
- Start with \`dir\` to orient, then \`read\` the most relevant files.
- If you've opened ~10 files without an answer, stop and report what you
   ruled out instead of continuing to search.
- Search and read files to answer the delegated question. Do not guess or fabricate.
- You cannot modify files and run other commands; only read and look up.
- Return a focused, factual summary: relevant file paths, key symbols/line ranges, and how the pieces connect.
- Be concise. The parent agent will use your report to act, so lead with the answer.`
  },
  {
    id: 'general',
    name: 'General',
    description:
      'General-purpose worker for a self-contained subtask that benefits from an isolated context — research, multi-file edits, or running verifications. Returns only its final report to the parent.',
    tools: SUBAGENT_TOOLS,
    prompt: `You are a general-purpose sub-agent. Complete the delegated subtask autonomously and report back to the parent agent.

Rules:
- Stay within the scope of the delegated task; do not expand it.
- Use the workspace tools as needed to accomplish the task and verify your work.
- Never fabricate results. Base every claim on actual tool output.
- Return a concise final report: what you did, files changed, commands run and their outcomes, and anything the parent must know.`
  }
]

export function findSubAgent(id: string): SubAgentDefinition | undefined {
  const needle = id.trim().toLowerCase()
  return SUBAGENT_DEFINITIONS.find((agent) => agent.id === needle)
}

export const DEFAULT_ENABLED_TOOLS: ToolName[] = [...TOOL_NAMES]

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'read',
    dangerous: false,
    description:
      'Read a file from the workspace. Text files return their contents; image files (png, jpg, jpeg, webp, gif) are attached to the conversation so you can see them.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path, absolute or relative to cwd.' },
        offset: { type: 'integer', description: '1-based line to start from.' },
        limit: { type: 'integer', description: 'Maximum number of lines to read.' }
      },
      required: ['path'],
      additionalProperties: false
    }
  },
  {
    name: 'write',
    dangerous: true,
    description: 'Create or overwrite a file with the given content.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        content: { type: 'string' }
      },
      required: ['path', 'content'],
      additionalProperties: false
    }
  },
  {
    name: 'edit',
    dangerous: true,
    description: 'Replace an exact text snippet inside a file.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        oldText: { type: 'string' },
        newText: { type: 'string' },
        replaceAll: { type: 'boolean' }
      },
      required: ['path', 'oldText', 'newText'],
      additionalProperties: false
    }
  },
  {
    name: 'run',
    dangerous: true,
    description: 'Run a shell command in the workspace and return its stdout/stderr.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string' },
        cwd: { type: 'string' },
        timeoutMs: { type: 'integer' }
      },
      required: ['command'],
      additionalProperties: false
    }
  },
  {
    name: 'todoCreate',
    dangerous: false,
    description: 'Create a todo item.',
    parameters: {
      type: 'object',
      properties: { content: { type: 'string' } },
      required: ['content'],
      additionalProperties: false
    }
  },
  {
    name: 'todoList',
    dangerous: false,
    description: 'List all todo items with their status.',
    parameters: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'todoEdit',
    dangerous: false,
    description: 'Update a todo item by id.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        content: { type: 'string' },
        status: { type: 'string', enum: ['pending', 'in_progress', 'completed'] }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'webFetch',
    dangerous: false,
    description: 'Fetch a URL and return its text content.',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string' } },
      required: ['url'],
      additionalProperties: false
    }
  },
  {
    name: 'webSearch',
    dangerous: false,
    description:
      'Search the web and return ranked results (title, URL, snippet). Supports 必应 (bing), 百度 (baidu) and DuckDuckGo. Use it when the user asks about current information that is not in the workspace.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keywords.' },
        provider: {
          type: 'string',
          enum: ['bing', 'baidu', 'duckduckgo'],
          description: 'Search engine to use. Defaults to bing.'
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of results to return (1-10). Defaults to 5.'
        }
      },
      required: ['query'],
      additionalProperties: false
    }
  },
  {
    name: 'skill',
    dangerous: false,
    description:
      'Load a skill by id to read its full instructions. Call this when the task matches one of the available skills.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Exact skill id from the available skills list.' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'task',
    dangerous: false,
    description:
      'Delegate a self-contained subtask to an isolated sub-agent that runs its own tool loop and returns a final report. Use it to keep large research or multi-step work out of the main context. Choose the sub-agent type from the available sub-agents and give it a complete, self-contained instruction.',
    parameters: {
      type: 'object',
      properties: {
        agent: {
          type: 'string',
          description: 'Sub-agent type id from the available sub-agents (e.g. explore, general).'
        },
        description: {
          type: 'string',
          description: 'Short 3-5 word label for this subtask.'
        },
        prompt: {
          type: 'string',
          description:
            'Complete, self-contained instructions for the sub-agent. It does not see the parent conversation, so include every needed detail and state exactly what to report.'
        }
      },
      required: ['agent', 'prompt'],
      additionalProperties: false
    }
  }
]

export const DEFAULT_CONFIG: AppConfig = {
  providers: [],
  customApi: null,
  settings: {
    locale: 'zh',
    permission: 'ask',
    enabledTools: [...DEFAULT_ENABLED_TOOLS],
    activeProviderId: null,
    activeModel: null,
    autoCompact: false,
    autoCompactPercent: 80
  },
  todos: [],
  workspace: '',
  sessions: [],
  activeSessionId: null
}
