import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faBolt, faCircleQuestion, faForward, faLock } from '@fortawesome/free-solid-svg-icons'
import { ArrowUpIcon, ChevronDownIcon, GitBranchIcon, PaperclipIcon, PlusIcon } from './icons'
import Combobox from './Combobox'
import { useI18n } from '../../i18n'
import type { PermissionLevel } from '../../../../shared/types'
import type { ModelOption } from './types'

interface ComposerProps {
  streaming: boolean
  canSend: boolean
  models: ModelOption[]
  activeProviderId: string | null
  activeModel: string | null
  permission: PermissionLevel
  onSend: (text: string) => void
  onStop: () => void
  onSelectModel: (providerId: string, model: string) => void
  onSelectPermission: (permission: PermissionLevel) => void
}

function Composer(props: ComposerProps): React.JSX.Element {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const selected =
    props.activeProviderId && props.activeModel
      ? `${props.activeProviderId}::${props.activeModel}`
      : ''

  const permissionOptions = [
    {
      value: 'read-only',
      label: t('permissionReadOnly'),
      icon: <FontAwesomeIcon icon={faLock} className="cx-perm-icon" />
    },
    {
      value: 'ask',
      label: t('permissionAsk'),
      icon: <FontAwesomeIcon icon={faCircleQuestion} className="cx-perm-icon" />
    },
    {
      value: 'auto',
      label: t('permissionAuto'),
      icon: <FontAwesomeIcon icon={faBolt} className="cx-perm-icon" />
    },
    {
      value: 'bypass',
      label: t('permissionBypass'),
      icon: <FontAwesomeIcon icon={faForward} className="cx-perm-icon" />
    }
  ]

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
            <Combobox
              className={`cx-combo--permission cx-combo--${props.permission}`}
              value={props.permission}
              ariaLabel={t('permissionTitle')}
              placement="top"
              iconOnly
              onChange={(value) => props.onSelectPermission(value as PermissionLevel)}
              options={permissionOptions}
            />
            <Combobox
              className={`cx-combo--model${props.models.length === 0 ? ' is-empty' : ''}`}
              value={selected}
              placeholder={props.models.length === 0 ? t('noModel') : t('selectModel')}
              ariaLabel={t('model')}
              placement="top"
              disabled={props.models.length === 0}
              onChange={(value) => {
                const index = value.indexOf('::')
                if (index === -1) return
                props.onSelectModel(value.slice(0, index), value.slice(index + 2))
              }}
              options={props.models.map((item) => ({
                value: `${item.providerId}::${item.model}`,
                label: item.model,
                group: item.providerName
              }))}
            />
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
