import { useEffect, useState } from 'react'
import {
  CUSTOM_PROVIDER_ID,
  formatMaxCtx,
  PROVIDER_KINDS,
  PROVIDER_PRESETS,
  TOOL_DEFINITIONS
} from '../../../../shared/config'
import {
  TOOL_NAMES,
  type AppConfig,
  type PermissionLevel,
  type Provider,
  type Settings,
  type SkillInfo,
  type SubAgentInfo,
  type ToolName
} from '../../../../shared/types'
import { api } from '../../api'
import { useI18n } from '../../i18n'
import Combobox from './Combobox'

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

function sameEndpoint(a: string, b: string): boolean {
  return a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase()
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
  const [skills, setSkills] = useState<SkillInfo[]>([])
  const [subAgents, setSubAgents] = useState<SubAgentInfo[]>([])

  useEffect(() => {
    let active = true
    api
      .listSkills()
      .then((result) => {
        if (active) setSkills(result)
      })
      .catch(() => undefined)
    api
      .listSubAgents()
      .then((result) => {
        if (active) setSubAgents(result)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const availablePresets = PROVIDER_PRESETS.filter(
    (preset) =>
      !providers.some(
        (provider) =>
          provider.id !== CUSTOM_PROVIDER_ID &&
          provider.kind === preset.kind &&
          sameEndpoint(provider.baseUrl, preset.baseUrl)
      )
  )

  const addPreset = (presetId: string): void => {
    const preset = PROVIDER_PRESETS.find((item) => item.id === presetId)
    if (!preset) return
    setProviders((prev) => {
      if (
        prev.some(
          (provider) =>
            provider.id !== CUSTOM_PROVIDER_ID &&
            provider.kind === preset.kind &&
            sameEndpoint(provider.baseUrl, preset.baseUrl)
        )
      ) {
        return prev
      }
      return [
        ...prev,
        {
          id: uid(),
          name: preset.name,
          kind: preset.kind,
          baseUrl: preset.baseUrl,
          apiKey: '',
          models: preset.models.map((model) => ({ ...model }))
        }
      ]
    })
  }

  const setApiKey = (id: string, apiKey: string): void => {
    setProviders((prev) =>
      prev.map((provider) => (provider.id === id ? { ...provider, apiKey } : provider))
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

  const save = (): void => {
    const options = providers.flatMap((provider) =>
      provider.models.map((model) => ({ providerId: provider.id, model: model.name }))
    )
    let activeProviderId = settings.activeProviderId
    let activeModel = settings.activeModel
    if (
      !options.some((item) => item.providerId === activeProviderId && item.model === activeModel)
    ) {
      activeProviderId = options[0]?.providerId ?? null
      activeModel = options[0]?.model ?? null
    }
    onSave({
      providers,
      settings: { ...settings, activeProviderId, activeModel }
    })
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
                disabled={availablePresets.length === 0}
                onChange={(event) => addPreset(event.target.value)}
              >
                <option value="" disabled>
                  {t('addProvider')}…
                </option>
                {availablePresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>
            {providers.length === 0 && <p className="cx-muted">{t('noProviders')}</p>}
            {providers.map((provider) => {
              const isCustom = provider.id === CUSTOM_PROVIDER_ID
              return (
                <div className="cx-provider-card" key={provider.id}>
                  <div className="cx-provider-head">
                    <span className="cx-provider-name">{provider.name}</span>
                    <span className="cx-provider-tag">{PROVIDER_KINDS[provider.kind].label}</span>
                    {isCustom && <span className="cx-provider-tag">{t('customProvider')}</span>}
                  </div>
                  <dl className="cx-provider-meta">
                    <div>
                      <dt>{t('baseUrl')}</dt>
                      <dd>{provider.baseUrl}</dd>
                    </div>
                    {isCustom && (
                      <div>
                        <dt>{t('apiKey')}</dt>
                        <dd>{provider.apiKey ? t('apiKeyConfigured') : t('apiKeyMissing')}</dd>
                      </div>
                    )}
                    <div className="cx-provider-models">
                      <dt>{t('models')}</dt>
                      <dd>
                        {provider.models.map((model) => (
                          <span className="cx-model-chip" key={model.name}>
                            {model.name}
                            <em>{formatMaxCtx(model.maxCtx)}</em>
                          </span>
                        ))}
                      </dd>
                    </div>
                  </dl>
                  {!isCustom && (
                    <label className="cx-field cx-field--wide">
                      <span>{t('apiKey')}</span>
                      <input
                        type="password"
                        value={provider.apiKey}
                        placeholder="sk-…"
                        onChange={(event) => setApiKey(provider.id, event.target.value)}
                      />
                    </label>
                  )}
                </div>
              )
            })}
            <p className="cx-muted">{t('providersLockedHint')}</p>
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
            <h3>{t('subAgentsTitle')}</h3>
            <p className="cx-muted">{t('subAgentsDesc')}</p>
            <div className="cx-skills">
              {subAgents.map((agent) => (
                <div className="cx-skill-card" key={agent.id}>
                  <div className="cx-skill-head">
                    <span className="cx-skill-name">{agent.name}</span>
                    <code className="cx-skill-id">{agent.id}</code>
                  </div>
                  <p className="cx-skill-desc">{agent.description}</p>
                  <span className="cx-skill-path">
                    {t('subAgentsTools')}: {agent.tools.join(', ')}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="cx-section">
            <h3>{t('skillsTitle')}</h3>
            <p className="cx-muted">{t('skillsDesc')}</p>
            {skills.length === 0 ? (
              <p className="cx-muted">{t('skillsEmpty')}</p>
            ) : (
              <div className="cx-skills">
                {skills.map((skill) => (
                  <div className="cx-skill-card" key={`${skill.id}-${skill.path}`}>
                    <div className="cx-skill-head">
                      <span className="cx-skill-name">{skill.name}</span>
                      <code className="cx-skill-id">{skill.id}</code>
                      <span className="cx-skill-method">{t(`skillMethod.${skill.method}`)}</span>
                    </div>
                    {skill.description && <p className="cx-skill-desc">{skill.description}</p>}
                    <span className="cx-skill-path">{skill.path}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="cx-section">
            <h3>{t('languageTitle')}</h3>
            <div className="cx-field cx-field--inline">
              <span>{t('languageTitle')}</span>
              <Combobox
                className="cx-combo--language"
                value={settings.locale}
                ariaLabel={t('languageTitle')}
                placement="bottom"
                onChange={(value) =>
                  setSettings((prev) => ({ ...prev, locale: value === 'en' ? 'en' : 'zh' }))
                }
                options={[
                  { value: 'zh', label: t('languageZh') },
                  { value: 'en', label: t('languageEn') }
                ]}
              />
            </div>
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
              <span>{t('autoCompactPercent')}</span>
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                value={settings.autoCompactPercent}
                disabled={!settings.autoCompact}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  setSettings((prev) => ({
                    ...prev,
                    autoCompactPercent: Number.isFinite(value)
                      ? Math.min(100, Math.max(1, Math.round(value)))
                      : prev.autoCompactPercent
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
