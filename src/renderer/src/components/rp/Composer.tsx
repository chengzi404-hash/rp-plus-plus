import { useState } from 'react'
import { ArrowUpIcon, ChevronDownIcon, GitBranchIcon, PaperclipIcon, PlusIcon } from './icons'
import { useI18n } from '../../i18n'
import type { ModelOption } from './types'

interface ComposerProps {
  streaming: boolean
  canSend: boolean
  models: ModelOption[]
  activeProviderId: string | null
  activeModel: string | null
  onSend: (text: string) => void
  onStop: () => void
  onSelectModel: (providerId: string, model: string) => void
}

function Composer(props: ComposerProps): React.JSX.Element {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const selected =
    props.activeProviderId && props.activeModel
      ? `${props.activeProviderId}::${props.activeModel}`
      : ''
  const providerIds = Array.from(new Set(props.models.map((item) => item.providerId)))

  const submit = (): void => {
    const value = text.trim()
    if (!value || !props.canSend || props.streaming) return
    props.onSend(value)
    setText('')
  }

  return (
    <div className="cx-composer-wrap">
      <div className="cx-composer">
        <div className="cx-composer-input">
          <textarea
            rows={2}
            value={text}
            placeholder={t('composerPlaceholder')}
            aria-label={t('composerPlaceholder')}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                submit()
              }
            }}
          />
        </div>
        <div className="cx-composer-bar">
          <div className="cx-composer-left">
            <button type="button" className="cx-icon-btn" aria-label={t('attach')}>
              <PlusIcon size={17} />
            </button>
            <span className="cx-pill">
              <GitBranchIcon size={13} />
              main
              <ChevronDownIcon size={13} />
            </span>
            <span className={`cx-model-field${props.models.length === 0 ? ' is-empty' : ''}`}>
              <select
                className="cx-model-select"
                value={selected}
                disabled={props.models.length === 0}
                aria-label={t('model')}
                onChange={(event) => {
                  const value = event.target.value
                  const index = value.indexOf('::')
                  if (index === -1) return
                  props.onSelectModel(value.slice(0, index), value.slice(index + 2))
                }}
              >
                <option value="">
                  {props.models.length === 0 ? t('noModel') : t('selectModel')}
                </option>
                {providerIds.map((providerId) => {
                  const group = props.models.filter((item) => item.providerId === providerId)
                  return (
                    <optgroup key={providerId} label={group[0]?.providerName ?? providerId}>
                      {group.map((item) => (
                        <option
                          key={`${providerId}-${item.model}`}
                          value={`${providerId}::${item.model}`}
                        >
                          {item.model}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
              <ChevronDownIcon size={13} />
            </span>
          </div>
          <div className="cx-composer-right">
            <button type="button" className="cx-icon-btn" aria-label={t('attach')}>
              <PaperclipIcon size={16} />
            </button>
            {props.streaming ? (
              <button
                type="button"
                className="cx-send cx-send--stop"
                onClick={props.onStop}
                aria-label={t('stop')}
              >
                <span className="cx-stop-square" />
              </button>
            ) : (
              <button
                type="button"
                className="cx-send"
                onClick={submit}
                disabled={!props.canSend || text.trim().length === 0}
                aria-label={t('send')}
              >
                <ArrowUpIcon size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="cx-composer-hint">{t('composerHint')}</div>
    </div>
  )
}

export default Composer
