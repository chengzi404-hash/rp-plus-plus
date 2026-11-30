import { useState } from 'react'
import { PROVIDER_KINDS, PROVIDER_PRESETS, TOOL_DEFINITIONS } from '../../../../shared/config'
import {
  TOOL_NAMES,
  type AppConfig,
  type PermissionLevel,
  type Provider,
  type ProviderKind,
  type Settings,
  type ToolName
} from '../../../../shared/types'
import { useI18n } from '../../i18n'

const PERMISSIONS: { level: PermissionLevel; label: string; desc: string }[] = [
  { level: 'read-only', label: 'permissionReadOnly', desc: 'permissionReadOnlyDesc' },
  { level: 'ask', label: 'permissionAsk', desc: 'permissionAskDesc' },
  { level: 'auto', label: 'permissionAuto', desc: 'permissionAutoDesc' },
  { level: 'bypass', label: 'permissionBypass', desc: 'permissionBypassDesc' }
]

function uid(): string {
  const source = globalThis.crypto as Crypto & { randomUUID?: () => string }
  if (source?.randomUUID) return source.randomUUID()
  return `p-${Math.random().toString(36).slice(2)}`
}

function makeProvider(kind: ProviderKind): Provider {
  return {
    id: uid(),
    name: PROVIDER_KINDS[kind].label,
    kind,
    baseUrl: PROVIDER_KINDS[kind].baseUrl,
    apiKey: '',
    models: []
  }
}

function SettingsModal({
  config,
  onClose,
  onSave,
  onClearSessions
}: {
  config: AppConfig
  onClose: () => void
  onSave: (patch: Partial<AppConfig>) => void
  onClearSessions: () => void
}): React.JSX.Element {
  const { t } = useI18n()
  const [providers, setProviders] = useState<Provider[]>(() =>
    config.providers.map((provider) => ({ ...provider, models: [...provider.models] }))
  )
  const [settings, setSettings] = useState<Settings>(() => ({
    ...config.settings,
    enabledTools: [...config.settings.enabledTools]
  }))

  const patchProvider = (id: string, patch: Partial<Provider>): void => {
    setProviders((prev) =>
      prev.map((provider) => (provider.id === id ? { ...provider, ...patch } : provider))
    )
  }

  const removeProvider = (id: string): void => {
    setProviders((prev) => prev.filter((provider) => provider.id !== id))
  }

  const changeKind = (id: string, kind: ProviderKind): void => {
    setProviders((prev) =>
      prev.map((provider) =>
        provider.id === id
          ? {
              ...provider,
              kind,
              baseUrl: PROVIDER_KINDS[kind].baseUrl,
              name: provider.name || PROVIDER_KINDS[kind].label
            }
          : provider
      )
    )
  }

  const toggleTool = (name: ToolName): void => {
    setSettings((prev) => ({
      ...prev,
      enabledTools: prev.enabledTools.includes(name)
        ? prev.enabledTools.filter((item) => item !== name)
        : [...prev.enabledTools, name]
    }))
  }

  const addPreset = (presetId: string): void => {
    if (presetId === 'custom') {
      setProviders((prev) => [...prev, makeProvider('openai')])
      return
    }
    const preset = PROVIDER_PRESETS.find((item) => item.id === presetId)
    if (!preset) return
    setProviders((prev) => [
      ...prev,
      {
        id: uid(),
        name: preset.name,
        kind: preset.kind,
        baseUrl: preset.baseUrl,
        apiKey: '',
        models: [...preset.models]
      }
    ])
  }

  const save = (): void => {
    const cleaned = providers.map((provider) => ({
      ...provider,
      name: provider.name.trim() || PROVIDER_KINDS[provider.kind].label,
      models: provider.models.map((model) => model.trim()).filter(Boolean)
    }))
    const options = cleaned.flatMap((provider) =>
      provider.models.map((model) => ({ providerId: provider.id, model }))
    )
    let activeProviderId = settings.activeProviderId
    let activeModel = settings.activeModel
    if (
      !options.some((item) => item.providerId === activeProviderId && item.model === activeModel)
    ) {
      activeProviderId = options[0]?.providerId ?? null
      activeModel = options[0]?.model ?? null
    }
    onSave({ providers: cleaned, settings: { ...settings, activeProviderId, activeModel } })
  }

  return (
    <div className="cx-overlay" role="presentation" onClick={onClose}>
      <div
        className="cx-modal"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="cx-modal-head">
          <h2>{t('settingsTitle')}</h2>
          <button
            type="button"
            className="cx-modal-close"
            onClick={onClose}
            aria-label={t('close')}
          >
            ×
          </button>
        </header>

        <div className="cx-modal-body">
          <section className="cx-section">
            <div className="cx-section-head">
              <h3>{t('providersTitle')}</h3>
              <select
                className="cx-preset-add"
                value=""
                aria-label={t('addProvider')}
                onChange={(event) => addPreset(event.target.value)}
              >
                <option value="" disabled>
                  {t('addProvider')}…
                </option>
                {PROVIDER_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
                <option value="custom">{t('customProvider')}</option>
              </select>
            </div>
            {providers.length === 0 && <p className="cx-muted">{t('noProviders')}</p>}
            {providers.map((provider) => (
              <div className="cx-provider-card" key={provider.id}>
                <div className="cx-provider-grid">
                  <label className="cx-field">
                    <span>{t('providerName')}</span>
                    <input
                      value={provider.name}
                      onChange={(event) => patchProvider(provider.id, { name: event.target.value })}
                    />
                  </label>
                  <label className="cx-field">
                    <span>{t('providerKind')}</span>
                    <select
                      value={provider.kind}
                      onChange={(event) =>
                        changeKind(provider.id, event.target.value as ProviderKind)
                      }
                    >
                      {(Object.keys(PROVIDER_KINDS) as ProviderKind[]).map((kind) => (
                        <option key={kind} value={kind}>
                          {PROVIDER_KINDS[kind].label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="cx-field cx-field--wide">
                    <span>{t('baseUrl')}</span>
                    <input
                      value={provider.baseUrl}
                      onChange={(event) =>
                        patchProvider(provider.id, { baseUrl: event.target.value })
                      }
                    />
                  </label>
                  <label className="cx-field cx-field--wide">
                    <span>{t('apiKey')}</span>
                    <input
                      type="password"
                      value={provider.apiKey}
                      placeholder="sk-…"
                      onChange={(event) =>
                        patchProvider(provider.id, { apiKey: event.target.value })
                      }
                    />
                  </label>
                  <label className="cx-field cx-field--wide">
                    <span>
                      {t('models')} <em className="cx-hint">{t('modelsHint')}</em>
                    </span>
                    <textarea
                      rows={3}
                      value={provider.models.join('\n')}
                      onChange={(event) =>
                        patchProvider(provider.id, { models: event.target.value.split('\n') })
                      }
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="cx-btn cx-btn-danger"
                  onClick={() => removeProvider(provider.id)}
                >
                  {t('remove')}
                </button>
              </div>
            ))}
          </section>

          <section className="cx-section">
            <h3>{t('permissionTitle')}</h3>
            <div className="cx-permissions">
              {PERMISSIONS.map((item) => (
                <label
                  key={item.level}
                  className={`cx-option${settings.permission === item.level ? ' is-active' : ''}`}
                >
                  <input
                    type="radio"
                    name="permission"
                    checked={settings.permission === item.level}
                    onChange={() => setSettings((prev) => ({ ...prev, permission: item.level }))}
                  />
                  <span className="cx-option-title">{t(item.label)}</span>
                  <span className="cx-option-desc">{t(item.desc)}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="cx-section">
            <h3>{t('toolsTitle')}</h3>
            <div className="cx-tools">
              {TOOL_NAMES.map((name) => {
                const definition = TOOL_DEFINITIONS.find((tool) => tool.name === name)
                return (
                  <label key={name} className="cx-tool-toggle">
                    <input
                      type="checkbox"
                      checked={settings.enabledTools.includes(name)}
                      onChange={() => toggleTool(name)}
                    />
                    <span>{t(`tool.${name}`)}</span>
                    {definition?.dangerous && (
                      <em
                        className="cx-danger-tag"
                        tabIndex={0}
                        data-tip={t('dangerToolTip')}
                        title={t('dangerToolTip')}
                        aria-label={t('dangerToolTip')}
                      >
                        !
                      </em>
                    )}
                  </label>
                )
              })}
            </div>
          </section>

          <section className="cx-section">
            <h3>{t('languageTitle')}</h3>
            <label className="cx-field cx-field--inline">
              <span>{t('languageTitle')}</span>
              <select
                value={settings.locale}
                onChange={(event) =>
                  setSettings((prev) => ({
                    ...prev,
                    locale: event.target.value === 'en' ? 'en' : 'zh'
                  }))
                }
              >
                <option value="zh">{t('languageZh')}</option>
                <option value="en">{t('languageEn')}</option>
              </select>
            </label>
          </section>

          <section className="cx-section">
            <h3>{t('autoCompactTitle')}</h3>
            <label className="cx-tool-toggle">
              <input
                type="checkbox"
                checked={settings.autoCompact}
                onChange={(event) =>
                  setSettings((prev) => ({ ...prev, autoCompact: event.target.checked }))
                }
              />
              <span>{t('autoCompactEnable')}</span>
            </label>
            <label className="cx-field cx-field--inline">
              <span>{t('autoCompactThreshold')}</span>
              <input
                type="number"
                min={1000}
                step={1000}
                value={settings.autoCompactThreshold}
                disabled={!settings.autoCompact}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  setSettings((prev) => ({
                    ...prev,
                    autoCompactThreshold: Number.isFinite(value)
                      ? Math.max(1000, Math.round(value))
                      : prev.autoCompactThreshold
                  }))
                }}
              />
            </label>
            <p className="cx-muted">{t('autoCompactDesc')}</p>
          </section>

          <section className="cx-section">
            <h3>{t('sessionCacheTitle')}</h3>
            <p className="cx-muted">{t('sessionCacheDesc')}</p>
            <button type="button" className="cx-btn cx-btn-danger" onClick={onClearSessions}>
              {t('sessionCacheClear')}
            </button>
          </section>
        </div>

        <footer className="cx-modal-foot">
          <button type="button" className="cx-btn cx-btn-ghost" onClick={onClose}>
            {t('cancel')}
          </button>
          <button type="button" className="cx-btn cx-btn-primary" onClick={save}>
            {t('save')}
          </button>
        </footer>
      </div>
    </div>
  )
}

export default SettingsModal
