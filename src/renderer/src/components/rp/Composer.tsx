import { useRef, useState, type KeyboardEvent } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faBolt, faCircleQuestion, faForward, faLock } from '@fortawesome/free-solid-svg-icons'
import { ArrowUpIcon, FileIcon, GitBranchIcon, PaperclipIcon, PlusIcon } from './icons'
import Combobox from './Combobox'
import { useI18n } from '../../i18n'
import { api } from '../../api'
import type { PermissionLevel } from '../../../../shared/types'
import type { ModelOption } from './types'

interface ComposerProps {
  streaming: boolean
  canSend: boolean
  models: ModelOption[]
  activeProviderId: string | null
  activeModel: string | null
  permission: PermissionLevel
  branch: string
  branches: string[]
  branchNotice: string | null
  files: string[]
  onSend: (text: string) => void
  onStop: () => void
  onSelectModel: (providerId: string, model: string) => void
  onSelectPermission: (permission: PermissionLevel) => void
  onSelectBranch: (branch: string) => void
}

interface MentionState {
  start: number
  query: string
}

const MAX_SUGGESTIONS = 8

function Composer(props: ComposerProps): React.JSX.Element {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const [mention, setMention] = useState<MentionState | null>(null)
  const [mentionIndex, setMentionIndex] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const textRef = useRef('')

  const selected =
    props.activeProviderId && props.activeModel
      ? `${props.activeProviderId}::${props.activeModel}`
      : ''

  const suggestions = mention
    ? props.files
        .filter((file) => file.toLowerCase().includes(mention.query.toLowerCase()))
        .slice(0, MAX_SUGGESTIONS)
    : []

  const updateText = (value: string): void => {
    textRef.current = value
    setText(value)
  }

  const syncMention = (value: string, caret: number): void => {
    const before = value.slice(0, caret)
    const match = /(?:^|\s)@([^\s@]*)$/.exec(before)
    if (!match) {
      setMention(null)
      return
    }
    const query = match[1]
    setMention({ start: before.length - query.length - 1, query })
    setMentionIndex(0)
  }

  const insertAtCursor = (snippet: string, keepMention = false, suffix = ' '): void => {
    const element = textareaRef.current
    const current = textRef.current
    const start = element?.selectionStart ?? current.length
    const end = element?.selectionEnd ?? start
    const before = current.slice(0, start)
    const after = current.slice(end)
    const lead = before.length > 0 && !/\s$/.test(before) ? ' ' : ''
    const inserted = `${lead}${snippet}${suffix}`
    const next = `${before}${inserted}${after}`
    const caret = before.length + inserted.length
    updateText(next)
    if (keepMention) syncMention(next, caret)
    requestAnimationFrame(() => {
      const target = textareaRef.current
      if (!target) return
      target.focus()
      target.setSelectionRange(caret, caret)
    })
  }

  const openMention = (): void => {
    insertAtCursor('@', true, '')
  }

  const pickReferences = async (): Promise<void> => {
    const paths = await api.pickReferenceFiles()
    if (paths.length === 0) return
    insertAtCursor(paths.map((path) => `@${path}`).join(' '))
  }

  const applySuggestion = (path: string): void => {
    if (!mention) return
    const current = textRef.current
    const caret = textareaRef.current?.selectionStart ?? current.length
    const before = current.slice(0, mention.start)
    const after = current.slice(caret)
    const inserted = `@${path} `
    const next = `${before}${inserted}${after}`
    const nextCaret = before.length + inserted.length
    updateText(next)
    setMention(null)
    requestAnimationFrame(() => {
      const target = textareaRef.current
      if (!target) return
      target.focus()
      target.setSelectionRange(nextCaret, nextCaret)
    })
  }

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
    const value = textRef.current.trim()
    if (!value || !props.canSend || props.streaming) return
    setMention(null)
    props.onSend(value)
    updateText('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (mention) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMention(null)
        return
      }
      if (suggestions.length > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setMentionIndex((index) => (index + 1) % suggestions.length)
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setMentionIndex((index) => (index - 1 + suggestions.length) % suggestions.length)
          return
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault()
          applySuggestion(suggestions[mentionIndex] ?? suggestions[0])
          return
        }
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <div className="cx-composer-wrap">
      <div className="cx-composer">
        {mention && (
          <div
            className="cx-mention"
            role="listbox"
            onMouseDown={(event) => event.preventDefault()}
          >
            {suggestions.length === 0 ? (
              <div className="cx-mention-empty">{t('noMatchingFiles')}</div>
            ) : (
              suggestions.map((path, index) => (
                <button
                  key={path}
                  type="button"
                  role="option"
                  aria-selected={index === mentionIndex}
                  className={`cx-mention-item${index === mentionIndex ? ' is-active' : ''}`}
                  onMouseEnter={() => setMentionIndex(index)}
                  onClick={() => applySuggestion(path)}
                >
                  <FileIcon size={13} />
                  <span className="cx-mention-path">{path}</span>
                </button>
              ))
            )}
          </div>
        )}
        <div className="cx-composer-input">
          <textarea
            ref={textareaRef}
            rows={2}
            value={text}
            placeholder={t('composerPlaceholder')}
            aria-label={t('composerPlaceholder')}
            onChange={(event) => {
              const value = event.target.value
              updateText(value)
              syncMention(value, event.target.selectionStart ?? value.length)
            }}
            onKeyDown={onKeyDown}
          />
        </div>
        <div className="cx-composer-bar">
          <div className="cx-composer-left">
            <button
              type="button"
              className="cx-icon-btn"
              aria-label={t('referenceFiles')}
              title={t('referenceFiles')}
              onClick={openMention}
            >
              <PlusIcon size={17} />
            </button>
            <Combobox
              className="cx-combo--branch"
              value={props.branch}
              placeholder={t('branch')}
              ariaLabel={t('switchBranch')}
              placement="top"
              disabled={props.branches.length === 0}
              triggerIcon={<GitBranchIcon size={13} />}
              onChange={props.onSelectBranch}
              options={props.branches.map((branch) => ({ value: branch, label: branch }))}
            />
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
            <button
              type="button"
              className="cx-icon-btn"
              aria-label={t('referenceFiles')}
              title={t('referenceFiles')}
              onClick={() => {
                void pickReferences()
              }}
            >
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
      <div className={`cx-composer-hint${props.branchNotice ? ' is-error' : ''}`}>
        {props.branchNotice ?? t('composerHint')}
      </div>
    </div>
  )
}

export default Composer
