import { ElectronAPI } from '@electron-toolkit/preload'
import type { AgentEvent, AppConfig, ChatMessage, SessionList } from '../shared/types'

export interface RpApi {
  getConfig(): Promise<AppConfig>
  updateConfig(patch: Partial<AppConfig>): Promise<AppConfig>
  pickWorkspace(): Promise<AppConfig>
  listSessions(): Promise<SessionList>
  clearSessions(): Promise<AppConfig>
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
