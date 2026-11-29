import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { AgentEvent, AppConfig, ChatMessage, SessionList } from '../shared/types'
import { abortAgent, resolveApproval, runAgent } from './agent'
import { getConfig, updateConfig } from './config-store'
import { clearSessions, readSessions } from './session-store'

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
