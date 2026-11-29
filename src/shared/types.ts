export type ProviderKind = 'anthropic' | 'openai' | 'responses'

export type PermissionLevel = 'read-only' | 'ask' | 'auto' | 'bypass'

export type Locale = 'zh' | 'en'

export const TOOL_NAMES = [
  'read',
  'write',
  'edit',
  'run',
  'todoCreate',
  'todoList',
  'todoEdit',
  'webFetch'
] as const

export type ToolName = (typeof TOOL_NAMES)[number]

export interface Provider {
  id: string
  name: string
  kind: ProviderKind
  baseUrl: string
  apiKey: string
  models: string[]
}

export type TodoStatus = 'pending' | 'in_progress' | 'completed'

export interface Todo {
  id: string
  content: string
  status: TodoStatus
}

export type ToolRunStatus = 'running' | 'done' | 'failed'

export interface ToolRun {
  id: string
  name: string
  args: string
  status: ToolRunStatus
  output?: string
}

export interface SessionMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  tools: ToolRun[]
}

export type SessionStatus = 'idle' | 'running'

export interface Session {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  status: SessionStatus
  messages: SessionMessage[]
}

export interface Settings {
  locale: Locale
  permission: PermissionLevel
  enabledTools: ToolName[]
  activeProviderId: string | null
  activeModel: string | null
}

export interface AppConfig {
  providers: Provider[]
  settings: Settings
  workspace: string
  todos: Todo[]
  sessions: Session[]
  activeSessionId: string | null
}

export interface ToolCall {
  id: string
  name: ToolName
  arguments: Record<string, unknown>
}

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool'

export interface ChatMessage {
  role: ChatRole
  content: string
  toolCalls?: ToolCall[]
  toolCallId?: string
  name?: string
}

export interface ToolDefinition {
  name: ToolName
  description: string
  parameters: Record<string, unknown>
  dangerous: boolean
}

export interface CompleteArgs {
  provider: Provider
  model: string
  messages: ChatMessage[]
  tools: ToolDefinition[]
  signal?: AbortSignal
}

export interface ProviderResult {
  content: string
  toolCalls: ToolCall[]
}

export type AgentEvent =
  | { type: 'assistant'; content: string }
  | { type: 'tool_start'; call: ToolCall }
  | { type: 'tool_end'; call: ToolCall; ok: boolean; output: string }
  | { type: 'approval_request'; requestId: string; call: ToolCall }
  | { type: 'error'; message: string }
  | { type: 'done' }
