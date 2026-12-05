import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  AgentEvent,
  AppConfig,
  ChatMessage,
  CodebaseResult,
  CompactResult,
  FileReference,
  GitBranches,
  GitSwitchResult,
  OpenTarget,
  Session,
  SessionExportResult,
  SessionList,
  SkillInfo,
  SubAgentInfo
} from '../shared/types'

export interface RpApi {
  getConfig(): Promise<AppConfig>
  updateConfig(patch: Partial<AppConfig>): Promise<AppConfig>
  pickWorkspace(): Promise<AppConfig>
  listSessions(): Promise<SessionList>
  exportSession(session: Session): Promise<SessionExportResult>
  importSession(): Promise<Session | null>
  openWorkspace(target: OpenTarget): Promise<boolean>
  listWorkspaceFiles(): Promise<string[]>
  listSkills(): Promise<SkillInfo[]>
  listSubAgents(): Promise<SubAgentInfo[]>
  pickReferenceFiles(sessionId?: string): Promise<string[]>
  readReferences(paths: string[], sessionId?: string): Promise<FileReference[]>
  searchCodebase(query: string): Promise<CodebaseResult>
  listBranches(): Promise<GitBranches>
  switchBranch(branch: string): Promise<GitSwitchResult>
  compactSession(messages: ChatMessage[]): Promise<CompactResult>
  clearSessions(): Promise<AppConfig>
  windowMinimize(): void
  windowToggleMaximize(): void
  windowClose(): void
  isWindowMaximized(): Promise<boolean>
  onWindowMaximized(callback: (maximized: boolean) => void): () => void
  sendChat(id: string, messages: ChatMessage[]): Promise<void>
  abortChat(id: string): void
  respondApproval(requestId: string, allow: boolean): void
  onChatEvent(callback: (id: string, event: AgentEvent) => void): () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: RpApi
  }
}
