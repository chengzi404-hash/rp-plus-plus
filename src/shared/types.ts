export type ProviderKind = 'anthropic' | 'openai' | 'responses'

export type PermissionLevel = 'read-only' | 'ask' | 'auto' | 'bypass'

export type Locale = 'zh' | 'en'

export type SearchProvider = 'bing' | 'baidu' | 'duckduckgo'

export const TOOL_NAMES = [
  'read',
  'write',
  'edit',
  'run',
  'todoCreate',
  'todoList',
  'todoEdit',
  'webFetch',
  'webSearch',
  'skill',
  'task'
] as const

export type ToolName = (typeof TOOL_NAMES)[number]

export type SkillMethod = 'marketplace' | 'migration' | 'manual'

export interface SkillInfo {
  id: string
  name: string
  description: string
  path: string
  baseDir: string
  method: SkillMethod
}

export interface Skill extends SkillInfo {
  body: string
  hidden: boolean
  files: string[]
}

export interface SubAgentInfo {
  id: string
  name: string
  description: string
  tools: ToolName[]
}

export interface SubAgentDefinition extends SubAgentInfo {
  prompt: string
}

export interface ProviderModel {
  name: string
  maxCtx: number
}

export interface Provider {
  id: string
  name: string
  kind: ProviderKind
  baseUrl: string
  apiKey: string
  models: ProviderModel[]
}

export interface CustomApiConfig {
  apiKey: string
  endpoint: string
  protocol: ProviderKind
  model: string
  maxCtx: number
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
  children?: ToolRun[]
}

export type DiffLineType = 'ctx' | 'add' | 'del'

export interface DiffLine {
  type: DiffLineType
  text: string
  left?: number
  right?: number
}

export interface DiffHunk {
  header: string
  lines: DiffLine[]
}

export type FileChangeStatus = 'A' | 'M' | 'D'

export interface FileDiff {
  path: string
  status: FileChangeStatus
  additions: number
  deletions: number
  hunks: DiffHunk[]
}

export type MessageTimelineEntry =
  | { kind: 'text'; text: string }
  | { kind: 'reasoning'; text: string }
  | { kind: 'tool'; toolId: string }

export interface SessionMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  tools: ToolRun[]
  reasoning?: string
  timeline?: MessageTimelineEntry[]
  diffs?: FileDiff[]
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

export interface SessionList {
  sessions: Session[]
  activeSessionId: string | null
}

export type OpenTarget = 'vscode' | 'jetbrains' | 'system'

export interface SessionExportResult {
  canceled: boolean
  filePath?: string
}

export interface FileReference {
  path: string
  content: string
  truncated: boolean
}

export interface CodebaseResult {
  keywords: string[]
  files: FileReference[]
  outline: string[]
}

export interface GitBranches {
  current: string
  branches: string[]
}

export interface GitSwitchResult {
  ok: boolean
  current?: string
  error?: string
}

export interface CompactResult {
  ok: boolean
  summary?: string
  error?: string
}

export interface Settings {
  locale: Locale
  permission: PermissionLevel
  enabledTools: ToolName[]
  activeProviderId: string | null
  activeModel: string | null
  autoCompact: boolean
  autoCompactPercent: number
}

export interface AppConfig {
  providers: Provider[]
  customApi: CustomApiConfig | null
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

export interface ImageAttachment {
  mediaType: string
  data: string
  path?: string
}

export interface ChatMessage {
  role: ChatRole
  content: string
  images?: ImageAttachment[]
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

export interface StreamDelta {
  content?: string
  reasoning?: string
  toolCall?: boolean
}

export interface CompleteArgs {
  provider: Provider
  model: string
  messages: ChatMessage[]
  tools: ToolDefinition[]
  signal?: AbortSignal
  onDelta?: (delta: StreamDelta) => void
}

export interface ProviderResult {
  content: string
  toolCalls: ToolCall[]
}

export type AgentEvent =
  | { type: 'assistant_segment'; content: string }
  | { type: 'reasoning_segment'; content: string }
  | { type: 'tool_call_streaming' }
  | { type: 'tool_call'; calls: ToolCall[] }
  | { type: 'tool_start'; call: ToolCall }
  | { type: 'tool_end'; call: ToolCall; ok: boolean; output: string; diff?: FileDiff }
  | { type: 'approval_request'; requestId: string; call: ToolCall }
  | { type: 'subagent_start'; parentId: string; agent: string; description: string }
  | { type: 'subagent_event'; parentId: string; event: AgentEvent }
  | { type: 'error'; message: string }
  | { type: 'done' }
