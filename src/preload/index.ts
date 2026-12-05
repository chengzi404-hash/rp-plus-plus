import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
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

const api = {
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke('config:get'),
  updateConfig: (patch: Partial<AppConfig>): Promise<AppConfig> =>
    ipcRenderer.invoke('config:update', patch),
  pickWorkspace: (): Promise<AppConfig> => ipcRenderer.invoke('workspace:pick'),
  listSessions: (): Promise<SessionList> => ipcRenderer.invoke('sessions:list'),
  exportSession: (session: Session): Promise<SessionExportResult> =>
    ipcRenderer.invoke('session:export', session),
  importSession: (): Promise<Session | null> => ipcRenderer.invoke('session:import'),
  openWorkspace: (target: OpenTarget): Promise<boolean> =>
    ipcRenderer.invoke('workspace:open', target),
  listWorkspaceFiles: (): Promise<string[]> => ipcRenderer.invoke('workspace:files'),
  listSkills: (): Promise<SkillInfo[]> => ipcRenderer.invoke('skills:list'),
  listSubAgents: (): Promise<SubAgentInfo[]> => ipcRenderer.invoke('subagents:list'),
  pickReferenceFiles: (sessionId?: string): Promise<string[]> =>
    ipcRenderer.invoke('workspace:pickFiles', sessionId),
  readReferences: (paths: string[], sessionId?: string): Promise<FileReference[]> =>
    ipcRenderer.invoke('workspace:readReferences', paths, sessionId),
  searchCodebase: (query: string): Promise<CodebaseResult> =>
    ipcRenderer.invoke('codebase:context', query),
  listBranches: (): Promise<GitBranches> => ipcRenderer.invoke('git:branches'),
  switchBranch: (branch: string): Promise<GitSwitchResult> =>
    ipcRenderer.invoke('git:switch', branch),
  compactSession: (messages: ChatMessage[]): Promise<CompactResult> =>
    ipcRenderer.invoke('session:compact', messages),
  clearSessions: (): Promise<AppConfig> => ipcRenderer.invoke('sessions:clear'),
  windowMinimize: (): void => ipcRenderer.send('window:minimize'),
  windowToggleMaximize: (): void => ipcRenderer.send('window:toggleMaximize'),
  windowClose: (): void => ipcRenderer.send('window:close'),
  isWindowMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:isMaximized'),
  onWindowMaximized: (callback: (maximized: boolean) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, maximized: boolean): void => callback(maximized)
    ipcRenderer.on('window:maximized', listener)
    return () => {
      ipcRenderer.removeListener('window:maximized', listener)
    }
  },
  sendChat: (id: string, messages: ChatMessage[]): Promise<void> =>
    ipcRenderer.invoke('chat:send', id, messages),
  abortChat: (id: string): void => ipcRenderer.send('chat:abort', id),
  respondApproval: (requestId: string, allow: boolean): void =>
    ipcRenderer.send('approval:respond', requestId, allow),
  onChatEvent: (callback: (id: string, event: AgentEvent) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, id: string, payload: AgentEvent): void =>
      callback(id, payload)
    ipcRenderer.on('chat:event', listener)
    return () => {
      ipcRenderer.removeListener('chat:event', listener)
    }
  }
}

export type RpApi = typeof api

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
