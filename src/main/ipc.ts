import { BrowserWindow, ipcMain } from 'electron'
import type { AgentEvent, AppConfig, ChatMessage } from '../shared/types'
import { abortAgent, runAgent } from './agent'
import { getConfig, updateConfig } from './config-store'

export function registerIpc(): void {
  ipcMain.handle('config:get', () => getConfig())

  ipcMain.handle('config:update', (_event, patch: Partial<AppConfig>) => updateConfig(patch))

  ipcMain.handle('chat:send', async (event, id: string, messages: ChatMessage[]) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined
    await runAgent(
      id,
      messages,
      (payload: AgentEvent) => {
        if (!event.sender.isDestroyed()) event.sender.send('chat:event', id, payload)
      },
      window
    )
  })

  ipcMain.on('chat:abort', (_event, id: string) => abortAgent(id))
}
