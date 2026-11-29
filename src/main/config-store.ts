import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DEFAULT_CONFIG } from '../shared/config'
import type { AppConfig, Session } from '../shared/types'

let cache: AppConfig | null = null

function configPath(): string {
  return join(app.getPath('userData'), 'rp-config.json')
}

function normalize(loaded: Partial<AppConfig>): AppConfig {
  const loadedSessions: Session[] = Array.isArray(loaded.sessions)
    ? (loaded.sessions as Session[])
    : []
  const sessions: Session[] = loadedSessions.map((session) => ({ ...session, status: 'idle' }))
  const activeSessionId = sessions.some((session) => session.id === loaded.activeSessionId)
    ? (loaded.activeSessionId ?? null)
    : (sessions[0]?.id ?? null)
  return {
    providers: Array.isArray(loaded.providers) ? loaded.providers : [],
    todos: Array.isArray(loaded.todos) ? loaded.todos : [],
    workspace: typeof loaded.workspace === 'string' ? loaded.workspace : '',
    sessions,
    activeSessionId,
    settings: { ...DEFAULT_CONFIG.settings, ...(loaded.settings ?? {}) }
  }
}

export function getConfig(): AppConfig {
  if (cache) return cache
  const file = configPath()
  try {
    if (existsSync(file)) {
      cache = normalize(JSON.parse(readFileSync(file, 'utf8')) as Partial<AppConfig>)
    } else {
      cache = structuredClone(DEFAULT_CONFIG)
    }
  } catch {
    cache = structuredClone(DEFAULT_CONFIG)
  }
  return cache
}

export function saveConfig(config: AppConfig): AppConfig {
  cache = config
  const file = configPath()
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(config, null, 2), 'utf8')
  return config
}

export function updateConfig(patch: Partial<AppConfig>): AppConfig {
  const current = getConfig()
  const next: AppConfig = {
    providers: patch.providers ?? current.providers,
    workspace: patch.workspace ?? current.workspace,
    todos: patch.todos ?? current.todos,
    sessions: patch.sessions ?? current.sessions,
    activeSessionId:
      patch.activeSessionId !== undefined ? patch.activeSessionId : current.activeSessionId,
    settings: { ...current.settings, ...(patch.settings ?? {}) }
  }
  return saveConfig(next)
}
