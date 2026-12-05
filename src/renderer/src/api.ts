import { DEFAULT_CONFIG } from '../../shared/config'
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
} from '../../shared/types'

type Bridge = Window['api']

const bridge: Bridge | undefined =
  typeof window !== 'undefined' ? (window as unknown as { api?: Bridge }).api : undefined

export const hasBridge = Boolean(bridge)

export const api = {
  getConfig: (): Promise<AppConfig> =>
    bridge ? bridge.getConfig() : Promise.resolve(structuredClone(DEFAULT_CONFIG)),
  updateConfig: (patch: Partial<AppConfig>): Promise<AppConfig> =>
    bridge ? bridge.updateConfig(patch) : Promise.resolve(DEFAULT_CONFIG),
  pickWorkspace: (): Promise<AppConfig> =>
    bridge ? bridge.pickWorkspace() : Promise.resolve(DEFAULT_CONFIG),
  listSessions: (): Promise<SessionList> =>
    bridge
      ? bridge.listSessions()
      : Promise.resolve({
          sessions: structuredClone(DEFAULT_CONFIG.sessions ?? []),
          activeSessionId: DEFAULT_CONFIG.activeSessionId ?? null
        }),
  exportSession: (session: Session): Promise<SessionExportResult> =>
    bridge ? bridge.exportSession(session) : Promise.resolve({ canceled: true }),
  importSession: (): Promise<Session | null> =>
    bridge ? bridge.importSession() : Promise.resolve(null),
  openWorkspace: (target: OpenTarget): Promise<boolean> =>
    bridge ? bridge.openWorkspace(target) : Promise.resolve(false),
  listWorkspaceFiles: (): Promise<string[]> =>
    bridge ? bridge.listWorkspaceFiles() : Promise.resolve([]),
  listSkills: (): Promise<SkillInfo[]> => (bridge ? bridge.listSkills() : Promise.resolve([])),
  listSubAgents: (): Promise<SubAgentInfo[]> =>
    bridge ? bridge.listSubAgents() : Promise.resolve([]),
  pickReferenceFiles: (sessionId?: string): Promise<string[]> =>
    bridge ? bridge.pickReferenceFiles(sessionId) : Promise.resolve([]),
  readReferences: (paths: string[], sessionId?: string): Promise<FileReference[]> =>
    bridge ? bridge.readReferences(paths, sessionId) : Promise.resolve([]),
  searchCodebase: (query: string): Promise<CodebaseResult> =>
    bridge
      ? bridge.searchCodebase(query)
      : Promise.resolve({ keywords: [], files: [], outline: [] }),
  listBranches: (): Promise<GitBranches> =>
    bridge ? bridge.listBranches() : Promise.resolve({ current: '', branches: [] }),
  switchBranch: (branch: string): Promise<GitSwitchResult> =>
    bridge ? bridge.switchBranch(branch) : Promise.resolve({ ok: false, error: 'preview' }),
  compactSession: (messages: ChatMessage[]): Promise<CompactResult> =>
    bridge ? bridge.compactSession(messages) : Promise.resolve({ ok: false, error: 'preview' }),
  clearSessions: (): Promise<AppConfig> =>
    bridge ? bridge.clearSessions() : Promise.resolve(structuredClone(DEFAULT_CONFIG)),
  windowMinimize: (): void => {
    bridge?.windowMinimize()
  },
  windowToggleMaximize: (): void => {
    bridge?.windowToggleMaximize()
  },
  windowClose: (): void => {
    bridge?.windowClose()
  },
  isWindowMaximized: (): Promise<boolean> =>
    bridge ? bridge.isWindowMaximized() : Promise.resolve(false),
  onWindowMaximized: (callback: (maximized: boolean) => void): (() => void) =>
    bridge ? bridge.onWindowMaximized(callback) : () => undefined,
  sendChat: (id: string, messages: ChatMessage[]): Promise<void> => {
    if (!bridge) return Promise.reject(new Error('preview'))
    return bridge.sendChat(id, messages)
  },
  abortChat: (id: string): void => {
    bridge?.abortChat(id)
  },
  respondApproval: (requestId: string, allow: boolean): void => {
    bridge?.respondApproval(requestId, allow)
  },
  onChatEvent: (callback: (id: string, event: AgentEvent) => void): (() => void) =>
    bridge ? bridge.onChatEvent(callback) : () => undefined
}
