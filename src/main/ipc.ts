import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import type {
  AgentEvent,
  AppConfig,
  ChatMessage,
  CompactResult,
  OpenTarget,
  Session,
  SessionExportResult,
  SessionList,
  SubAgentInfo
} from '../shared/types'
import { SUBAGENT_DEFINITIONS } from '../shared/config'
import { abortAgent, runAgent } from './agent'
import { resolveApproval } from './gating'
import { getConfig, updateConfig } from './config-store'
import { complete } from './providers'
import { clearSessions, readSessions } from './session-store'
import { listSkills, toInfo } from './skills'
import {
  listBranches,
  listWorkspaceFiles,
  readReferences,
  searchCodebase,
  stageExternalFile,
  switchBranch
} from './workspace'

function safeFileName(title: string): string {
  const cleaned = title.replace(/[\\/:*?"<>|]/g, '_').trim()
  return `${cleaned || 'session'}.json`
}

function normalizeImportedSession(value: unknown): Session | null {
  if (!value || typeof value !== 'object') return null
  const data = value as Partial<Session>
  if (!Array.isArray(data.messages)) return null
  const now = Date.now()
  return {
    id: typeof data.id === 'string' && data.id.length > 0 ? data.id : `s-${now}`,
    title:
      typeof data.title === 'string' && data.title.length > 0 ? data.title : 'Imported session',
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : now,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : now,
    status: 'idle',
    messages: data.messages
  }
}

const COMPACT_PROMPT = `You compact a coding-agent conversation into a dense summary for future turns. Preserve the user's goals and constraints, decisions made, files changed (paths and what changed), commands run and their outcomes, errors, and remaining next steps. Use concise bullet points. Write in the same language as the conversation. Output only the summary.`

export function registerIpc(): void {
  ipcMain.handle('config:get', () => getConfig())

  ipcMain.handle('config:update', (_event, patch: Partial<AppConfig>) => updateConfig(patch))

  ipcMain.handle('workspace:pick', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const options = {
      title: 'Select workspace',
      properties: ['openDirectory' as const]
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return getConfig()
    return updateConfig({ workspace: result.filePaths[0] })
  })

  ipcMain.handle('sessions:list', (): SessionList => {
    const config = getConfig()
    const sessions = readSessions(config.workspace).map((session) => ({
      ...session,
      status: 'idle' as const
    }))
    const activeSessionId = sessions.some((session) => session.id === config.activeSessionId)
      ? config.activeSessionId
      : (sessions[0]?.id ?? null)
    return { sessions, activeSessionId }
  })

  ipcMain.handle('sessions:clear', () => {
    const config = getConfig()
    clearSessions(config.workspace)
    return updateConfig({ sessions: [], activeSessionId: null })
  })

  ipcMain.handle(
    'session:export',
    async (event, session: Session): Promise<SessionExportResult> => {
      const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
      const options = {
        title: 'Export session',
        defaultPath: join(
          getConfig().workspace || app.getPath('documents'),
          safeFileName(session.title)
        ),
        filters: [{ name: 'Session', extensions: ['json'] }]
      }
      const result = window
        ? await dialog.showSaveDialog(window, options)
        : await dialog.showSaveDialog(options)
      if (result.canceled || !result.filePath) return { canceled: true }
      writeFileSync(result.filePath, JSON.stringify(session, null, 2), 'utf8')
      return { canceled: false, filePath: result.filePath }
    }
  )

  ipcMain.handle('session:import', async (event): Promise<Session | null> => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const options = {
      title: 'Import session',
      properties: ['openFile' as const],
      filters: [{ name: 'Session', extensions: ['json'] }]
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    try {
      return normalizeImportedSession(JSON.parse(readFileSync(result.filePaths[0], 'utf8')))
    } catch {
      return null
    }
  })

  ipcMain.handle('workspace:open', async (_event, target: OpenTarget): Promise<boolean> => {
    const workspace = getConfig().workspace
    if (!workspace) return false
    try {
      if (target === 'system') return (await shell.openPath(workspace)) === ''
      const path = workspace.replace(/\\/g, '/')
      const url =
        target === 'vscode'
          ? `vscode://file/${encodeURI(path)}`
          : `idea://open?file=${encodeURIComponent(path)}`
      await shell.openExternal(url)
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('workspace:files', () => listWorkspaceFiles(getConfig().workspace))

  ipcMain.handle('skills:list', () => listSkills(getConfig().workspace).map(toInfo))

  ipcMain.handle('subagents:list', (): SubAgentInfo[] =>
    SUBAGENT_DEFINITIONS.map(({ id, name, description, tools }) => ({
      id,
      name,
      description,
      tools
    }))
  )

  ipcMain.handle('workspace:pickFiles', async (event, sessionId?: string): Promise<string[]> => {
    const workspace = getConfig().workspace || process.cwd()
    const root = resolve(workspace)
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const options = {
      title: 'Reference files',
      defaultPath: workspace,
      properties: ['openFile' as const, 'multiSelections' as const]
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled) return []

    const paths: string[] = []
    for (const file of result.filePaths) {
      const rel = relative(root, file)
      if (rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel)) {
        paths.push(rel.split(sep).join('/'))
        continue
      }
      try {
        paths.push(stageExternalFile(root, sessionId ?? '', file))
      } catch {
        // Keep the original path so readReferences can report the failure.
        paths.push(file)
      }
    }
    return paths
  })

  ipcMain.handle('workspace:readReferences', (_event, paths: string[], sessionId?: string) =>
    readReferences(getConfig().workspace, paths, sessionId ?? 'unsaved')
  )

  ipcMain.handle('codebase:context', (_event, query: string) =>
    searchCodebase(getConfig().workspace, query)
  )

  ipcMain.handle('git:branches', () => listBranches(getConfig().workspace))

  ipcMain.handle('git:switch', (_event, branch: string) =>
    switchBranch(getConfig().workspace, branch)
  )

  ipcMain.handle(
    'session:compact',
    async (_event, messages: ChatMessage[]): Promise<CompactResult> => {
      const config = getConfig()
      const provider = config.providers.find((item) => item.id === config.settings.activeProviderId)
      const model = config.settings.activeModel
      if (!provider || !model) {
        return { ok: false, error: 'No provider or model selected.' }
      }

      const transcript = messages
        .filter((message) => message.role !== 'system' && message.content.trim().length > 0)
        .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
        .join('\n\n')
        .slice(-120000)
      if (!transcript) return { ok: true, summary: '' }

      try {
        const result = await complete({
          provider,
          model,
          messages: [
            { role: 'system', content: COMPACT_PROMPT },
            { role: 'user', content: transcript }
          ],
          tools: []
        })
        return { ok: true, summary: result.content.trim() }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }
  )

  ipcMain.handle('window:isMaximized', (event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
  })

  ipcMain.on('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.on('window:toggleMaximize', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })

  ipcMain.on('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle('chat:send', async (event, id: string, messages: ChatMessage[]) => {
    await runAgent(id, messages, (payload: AgentEvent) => {
      if (!event.sender.isDestroyed()) event.sender.send('chat:event', id, payload)
    })
  })

  ipcMain.on('chat:abort', (_event, id: string) => abortAgent(id))

  ipcMain.on('approval:respond', (_event, requestId: string, allow: boolean) =>
    resolveApproval(requestId, allow)
  )
}
