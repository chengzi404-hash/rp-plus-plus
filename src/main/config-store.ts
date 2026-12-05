import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  CUSTOM_PROVIDER_ID,
  DEFAULT_CONFIG,
  DEFAULT_MODEL_MAX_CTX,
  findPreset,
  isProviderAllowed,
  normalizeProviderModels
} from '../shared/config'
import { TOOL_NAMES } from '../shared/types'
import type {
  AppConfig,
  CustomApiConfig,
  Provider,
  ProviderKind,
  Session,
  ToolName
} from '../shared/types'
import { readSessions, writeSessions } from './session-store'

type RawCustomApi = Partial<CustomApiConfig>

const PROTOCOLS: ProviderKind[] = ['anthropic', 'openai', 'responses']

let cache: AppConfig | null = null
let rawCustomApi: RawCustomApi | null = null

function configPath(): string {
  return join(process.cwd(), 'settings.json')
}

function legacyConfigPath(): string {
  return join(app.getPath('userData'), 'rp-config.json')
}

function normalizeSessions(sessions: Session[]): Session[] {
  return sessions.map((session) => ({ ...session, status: 'idle' }))
}

function readEnv(name: string): string {
  const value = process.env[name]
  return typeof value === 'string' ? value.trim() : ''
}

function parseProtocol(value: unknown): ProviderKind | undefined {
  if (typeof value !== 'string') return undefined
  const protocol = value.trim().toLowerCase()
  return PROTOCOLS.includes(protocol as ProviderKind) ? (protocol as ProviderKind) : undefined
}

function normalizeCustomApiRaw(raw: unknown): RawCustomApi | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const out: RawCustomApi = {}
  if (typeof value.apiKey === 'string' && value.apiKey.trim()) out.apiKey = value.apiKey.trim()
  if (typeof value.endpoint === 'string' && value.endpoint.trim()) {
    out.endpoint = value.endpoint.trim()
  }
  const protocol = parseProtocol(value.protocol)
  if (protocol) out.protocol = protocol
  if (typeof value.model === 'string' && value.model.trim()) out.model = value.model.trim()
  if (typeof value.maxCtx === 'number' && value.maxCtx > 0) out.maxCtx = Math.round(value.maxCtx)
  return Object.keys(out).length > 0 ? out : null
}

function resolveCustomApi(raw: RawCustomApi | null): CustomApiConfig | null {
  const protocol = raw?.protocol ?? parseProtocol(readEnv('CUSTOM_API_PROTOCOL'))
  const endpoint = (raw?.endpoint ?? '').trim() || readEnv('CUSTOM_API_ENDPOINT')
  const apiKey = (raw?.apiKey ?? '').trim() || readEnv('CUSTOM_API_KEY')
  const model = (raw?.model ?? '').trim() || readEnv('CUSTOM_MODEL')
  const envMax = Number(readEnv('CUSTOM_MAX_CTX'))
  const maxCtx =
    raw?.maxCtx && raw.maxCtx > 0
      ? Math.round(raw.maxCtx)
      : Number.isFinite(envMax) && envMax > 0
        ? Math.round(envMax)
        : DEFAULT_MODEL_MAX_CTX
  if (!protocol || !endpoint || !apiKey || !model) return null
  return { apiKey, endpoint, protocol, model, maxCtx }
}

function buildCustomProvider(custom: CustomApiConfig | null): Provider | null {
  if (!custom) return null
  return {
    id: CUSTOM_PROVIDER_ID,
    name: 'Custom',
    kind: custom.protocol,
    baseUrl: custom.endpoint,
    apiKey: custom.apiKey,
    models: [{ name: custom.model, maxCtx: custom.maxCtx }]
  }
}

function normalizeProvider(raw: unknown): Provider | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Partial<Provider>
  const kind = parseProtocol(value.kind)
  const baseUrl = typeof value.baseUrl === 'string' ? value.baseUrl.trim() : ''
  if (!kind || !baseUrl) return null
  const preset = findPreset(kind, baseUrl)
  return {
    id:
      typeof value.id === 'string' && value.id.length > 0 && value.id !== CUSTOM_PROVIDER_ID
        ? value.id
        : `p-${Math.random().toString(36).slice(2)}`,
    name:
      typeof value.name === 'string' && value.name.trim()
        ? value.name.trim()
        : (preset?.name ?? kind),
    kind,
    baseUrl,
    apiKey: typeof value.apiKey === 'string' ? value.apiKey : '',
    models: preset
      ? preset.models.map((model) => ({ ...model }))
      : normalizeProviderModels(kind, baseUrl, value.models)
  }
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

  const builtinProviders = Array.isArray(loaded.providers)
    ? loaded.providers
        .map(normalizeProvider)
        .filter((provider): provider is Provider => provider !== null)
        .filter((provider) => isProviderAllowed(provider))
    : []
  const customProvider = buildCustomProvider(resolveCustomApi(rawCustomApi))
  const providers = customProvider ? [...builtinProviders, customProvider] : builtinProviders

  const settings = { ...DEFAULT_CONFIG.settings, ...(loaded.settings ?? {}) }
  delete (settings as Record<string, unknown>).autoCompactThreshold
  if (Array.isArray(settings.enabledTools)) {
    const valid = settings.enabledTools.filter((name): name is ToolName =>
      (TOOL_NAMES as readonly string[]).includes(name)
    )
    if (!valid.includes('skill')) valid.push('skill')
    if (!valid.includes('webSearch')) valid.push('webSearch')
    if (!valid.includes('task')) valid.push('task')
    settings.enabledTools = valid
  } else {
    settings.enabledTools = [...DEFAULT_CONFIG.settings.enabledTools]
  }
  if (!Number.isFinite(settings.autoCompactPercent)) {
    settings.autoCompactPercent = DEFAULT_CONFIG.settings.autoCompactPercent
  } else {
    settings.autoCompactPercent = Math.min(
      100,
      Math.max(1, Math.round(settings.autoCompactPercent))
    )
  }
  const activeProvider = providers.find((provider) => provider.id === settings.activeProviderId)
  if (
    !activeProvider ||
    !activeProvider.models.some((model) => model.name === settings.activeModel)
  ) {
    settings.activeProviderId = providers[0]?.id ?? null
    settings.activeModel = providers[0]?.models[0]?.name ?? null
  }

  return {
    config: {
      providers,
      customApi: resolveCustomApi(rawCustomApi),
      settings,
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
  const legacyFile = legacyConfigPath()
  try {
    let loaded: Partial<AppConfig> | null = null
    let fromLegacy = false
    if (existsSync(file)) {
      loaded = JSON.parse(readFileSync(file, 'utf8')) as Partial<AppConfig>
    } else if (existsSync(legacyFile)) {
      loaded = JSON.parse(readFileSync(legacyFile, 'utf8')) as Partial<AppConfig>
      fromLegacy = true
    }

    if (!loaded) {
      rawCustomApi = null
      cache = structuredClone(DEFAULT_CONFIG)
      return cache
    }

    rawCustomApi = normalizeCustomApiRaw(loaded.customApi)
    const { config, migrate } = buildConfig(loaded)
    cache = config
    const hasLegacySessions = Array.isArray(loaded.sessions) && loaded.sessions.length > 0
    if (migrate || fromLegacy || hasLegacySessions) {
      if (migrate) writeSessions(config.workspace, config.sessions)
      saveConfig(config)
    }
  } catch {
    rawCustomApi = null
    cache = structuredClone(DEFAULT_CONFIG)
  }
  return cache
}

export function saveConfig(config: AppConfig): AppConfig {
  cache = config
  const file = configPath()
  mkdirSync(dirname(file), { recursive: true })
  const persisted: Record<string, unknown> = {
    providers: config.providers.filter((provider) => provider.id !== CUSTOM_PROVIDER_ID),
    settings: config.settings,
    workspace: config.workspace,
    todos: config.todos,
    activeSessionId: config.activeSessionId
  }
  if (rawCustomApi) persisted.customApi = rawCustomApi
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
  } else if (patch.workspace !== undefined) {
    sessions = normalizeSessions(readSessions(workspace))
    if (!sessions.some((session) => session.id === activeSessionId)) {
      activeSessionId = sessions[0]?.id ?? null
    }
  }

  const builtinProviders = (patch.providers ?? current.providers)
    .filter((provider) => provider.id !== CUSTOM_PROVIDER_ID)
    .map(normalizeProvider)
    .filter((provider): provider is Provider => provider !== null)
    .filter((provider) => isProviderAllowed(provider))
  const customProvider = buildCustomProvider(resolveCustomApi(rawCustomApi))
  const providers = customProvider ? [...builtinProviders, customProvider] : builtinProviders

  const next: AppConfig = {
    providers,
    customApi: resolveCustomApi(rawCustomApi),
    settings: { ...current.settings, ...(patch.settings ?? {}) },
    workspace,
    todos: patch.todos ?? current.todos,
    sessions,
    activeSessionId
  }
  return saveConfig(next)
}
