import {
  TOOL_NAMES,
  type AppConfig,
  type ProviderKind,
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
  models: string[]
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna']
  },
  {
    id: 'openai-responses',
    name: 'OpenAI (Responses)',
    kind: 'responses',
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna']
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2']
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    models: ['deepseek-flash', 'deepseek-v4-pro']
  },
  {
    id: 'moonshot',
    name: 'Moonshot AI',
    kind: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    models: ['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed', 'kimi-k3']
  }
]

export const DEFAULT_ENABLED_TOOLS: ToolName[] = [...TOOL_NAMES]

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'read',
    dangerous: false,
    description: 'Read a text file from the workspace and return its contents.',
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
  }
]

export const DEFAULT_CONFIG: AppConfig = {
  providers: [],
  settings: {
    locale: 'zh',
    permission: 'ask',
    enabledTools: [...DEFAULT_ENABLED_TOOLS],
    activeProviderId: null,
    activeModel: null,
    autoCompact: false,
    autoCompactThreshold: 100000
  },
  todos: [],
  workspace: '',
  sessions: [],
  activeSessionId: null
}
