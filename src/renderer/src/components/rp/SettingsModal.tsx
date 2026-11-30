import { useState } from 'react'
import {
  CUSTOM_PROVIDER_ID,
  formatMaxCtx,
  PROVIDER_KINDS,
  TOOL_DEFINITIONS
} from '../../../../shared/config'
import {
  TOOL_NAMES,
  type AppConfig,
  type PermissionLevel,
  type Settings,
  type ToolName
} from '../../../../shared/types'
import { useI18n } from '../../i18n'
import Combobox from './Combobox'

const PERMISSIONS: { level: PermissionLevel; label: string; desc: string }[] = [
  { level: 'read-only', label: 'permissionReadOnly', desc: 'permissionReadOnlyDesc' },
  { level: 'ask', label: 'permissionAsk', desc: 'permissionAskDesc' },
  { level: 'auto', label: 'permissionAuto', desc: 'permissionAutoDesc' },
  { level: 'bypass', label: 'permissionBypass', desc: 'permissionBypassDesc' }
]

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
  const [settings, setSettings] = useState<Settings>(() => ({
    ...config.settings,
    enabledTools: [...config.settings.enabledTools]
  }))

  const toggleTool = (name: ToolName): void => {
    setSettings((prev) => ({
      ...prev,
      enabledTools: prev.enabledTools.includes(name)
        ? prev.enabledTools.filter((item) => item !== name)
        : [...prev.enabledTools, name]
    }))
  }

  const save = (): void => {
    onSave({ settings })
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
            </div>
            {config.providers.length === 0 && <p className="cx-muted">{t('noProviders')}</p>}
            {config.providers.map((provider) => (
              <div className="cx-provider-card" key={provider.id}>
                <div className="cx-provider-head">
                  <span className="cx-provider-name">{provider.name}</span>
                  <span className="cx-provider-tag">{PROVIDER_KINDS[provider.kind].label}</span>
                  {provider.id === CUSTOM_PROVIDER_ID && (
                    <span className="cx-provider-tag">{t('customProvider')}</span>
                  )}
                </div>
                <dl className="cx-provider-meta">
                  <div>
                    <dt>{t('baseUrl')}</dt>
                    <dd>{provider.baseUrl}</dd>
                  </div>
                  <div>
                    <dt>{t('apiKey')}</dt>
                    <dd>{provider.apiKey ? t('apiKeyConfigured') : t('apiKeyMissing')}</dd>
                  </div>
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
              </div>
            ))}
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
