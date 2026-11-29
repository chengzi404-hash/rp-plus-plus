import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DEFAULT_CONFIG } from '../shared/config'
import type { AppConfig, Session } from '../shared/types'
import { readSessions, writeSessions } from './session-store'

let cache: AppConfig | null = null

function configPath(): string {
  return join(app.getPath('userData'), 'rp-config.json')
}

function normalizeSessions(sessions: Session[]): Session[] {
  return sessions.map((session) => ({ ...session, status: 'idle' }))
}

function buildConfig(loaded: Partial<AppConfig>): { config: AppConfig; migrate: boolean } {
  const workspace = typeof loaded.workspace === 'string' ? loaded.workspace : ''
  const legacySessions = Array.isArray(loaded.sessions)
    ? normalizeSessions(loaded.sessions as Session[])
    : []
  const diskSessions = normalizeSessions(readSessions(workspace))
  const migrate = diskSessions.length === 0 && legacySessions.length > 0
  const sessions = migrate ? legacySessions : diskSessions
  const activeSessionId = sessions.some((session) => session.id === loaded.activeSessionId)
    ? (loaded.activeSessionId ?? null)
    : (sessions[0]?.id ?? null)

  return {
    config: {
      providers: Array.isArray(loaded.providers) ? loaded.providers : [],
      settings: { ...DEFAULT_CONFIG.settings, ...(loaded.settings ?? {}) },
      workspace,
      todos: Array.isArray(loaded.todos) ? loaded.todos : [],
      sessions,
      activeSessionId
    },
    migrate
  }
}

export function getConfig(): AppConfig {
  if (cache) return cache
  const file = configPath()
  try {
    if (existsSync(file)) {
      const loaded = JSON.parse(readFileSync(file, 'utf8')) as Partial<AppConfig>
      const { config, migrate } = buildConfig(loaded)
      cache = config
      if (migrate) {
        writeSessions(config.workspace, config.sessions)
        saveConfig(config)
      } else if (Array.isArray(loaded.sessions) && loaded.sessions.length > 0) {
        saveConfig(config)
      }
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
  const persisted: Omit<AppConfig, 'sessions'> = {
    providers: config.providers,
    settings: config.settings,
    workspace: config.workspace,
    todos: config.todos,
    activeSessionId: config.activeSessionId
  }
  writeFileSync(file, JSON.stringify(persisted, null, 2), 'utf8')
  return config
}

export function updateConfig(patch: Partial<AppConfig>): AppConfig {
  const current = getConfig()
  const workspace = patch.workspace ?? current.workspace
  let sessions = current.sessions
  let activeSessionId =
    patch.activeSessionId !== undefined ? patch.activeSessionId : current.activeSessionId

  if (patch.sessions) {
    sessions = patch.sessions
    writeSessions(workspace, sessions)
  } else if (patch.workspace !== undefined && patch.workspace !== current.workspace) {
    sessions = normalizeSessions(readSessions(workspace))
    if (!sessions.some((session) => session.id === activeSessionId)) {
      activeSessionId = sessions[0]?.id ?? null
    }
  }

  const next: AppConfig = {
    providers: patch.providers ?? current.providers,
    settings: { ...current.settings, ...(patch.settings ?? {}) },
    workspace,
    todos: patch.todos ?? current.todos,
    sessions,
    activeSessionId
  }
  return saveConfig(next)
}
