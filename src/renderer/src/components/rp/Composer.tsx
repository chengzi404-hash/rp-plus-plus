/* eslint-disable react-hooks/refs */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faBolt, faCircleQuestion, faForward, faLock } from '@fortawesome/free-solid-svg-icons'
import { ArrowUpIcon, FileIcon, GitBranchIcon, PaperclipIcon, PlusIcon, SparkIcon } from './icons'
import Combobox from './Combobox'
import { SLASH_COMMANDS } from './commands'
import { useI18n } from '../../i18n'
import { formatMaxCtx } from '../../../../shared/config'
import { api } from '../../api'
import type { PermissionLevel } from '../../../../shared/types'
import type { ComposerNotice, ModelOption } from './types'

interface ComposerProps {
  streaming: boolean
  canSend: boolean
  models: ModelOption[]
  activeProviderId: string | null
  activeModel: string | null
  permission: PermissionLevel
  branch: string
  branches: string[]
  notice: ComposerNotice | null
  files: string[]
  sessionId: string | null
  onSend: (text: string) => void
  onStop: () => void
  onSelectModel: (providerId: string, model: string) => void
  onSelectPermission: (permission: PermissionLevel) => void
  onSelectBranch: (branch: string) => void
  onCommand: (raw: string) => void
}

interface MentionState {
  start: number
  query: string
}

type MentionOption = { kind: 'codebase' } | { kind: 'file'; path: string }

const MAX_SUGGESTIONS = 8

function Composer(props: ComposerProps): React.JSX.Element {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const [mention, setMention] = useState<MentionState | null>(null)
  const [mentionIndex, setMentionIndex] = useState(0)
  const [slash, setSlash] = useState<string | null>(null)
  const [slashIndex, setSlashIndex] = useState(0)
  const [caretTarget, setCaretTarget] = useState<number | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const textRef = useRef('')

  useEffect(() => {
    if (caretTarget === null) return
    const target = textareaRef.current
    if (target) {
      target.focus()
      target.setSelectionRange(caretTarget, caretTarget)
    }
  }, [caretTarget])

  const selected =
    props.activeProviderId && props.activeModel
      ? `${props.activeProviderId}::${props.activeModel}`
      : ''

  const codebaseVisible = mention !== null && 'codebase'.startsWith(mention.query.toLowerCase())

  const mentionOptions: MentionOption[] = mention
    ? [
        ...(codebaseVisible ? [{ kind: 'codebase' as const }] : []),
        ...props.files
          .filter((file) => file.toLowerCase().includes(mention.query.toLowerCase()))
          .slice(0, MAX_SUGGESTIONS)
          .map((path) => ({ kind: 'file' as const, path }))
      ]
    : []

  const slashSuggestions =
    slash === null
      ? []
      : SLASH_COMMANDS.filter((command) => command.name.startsWith(slash.toLowerCase()))

  const updateText = (value: string): void => {
    textRef.current = value
    setText(value)
  }

  const syncTriggers = (value: string, caret: number): void => {
    const before = value.slice(0, caret)
    const slashMatch = /^\/([^\s/]*)$/.exec(before)
    if (slashMatch) {
      setSlash(slashMatch[1])
      setSlashIndex(0)
      setMention(null)
      return
    }
    setSlash(null)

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
    if (keepMention) syncTriggers(next, caret)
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
    const paths = await api.pickReferenceFiles(props.sessionId ?? undefined)
    if (paths.length === 0) return
    insertAtCursor(paths.map((path) => `@${path}`).join(' '))
  }

  const applyMention = (option: MentionOption): void => {
    if (!mention) return
    const before = text.slice(0, mention.start)
    const end = mention.start + mention.query.length + 1
    const after = text.slice(end)
    const inserted = option.kind === 'codebase' ? '@codebase ' : `@${option.path} `
    const next = `${before}${inserted}${after}`
    updateText(next)
    setMention(null)
    setCaretTarget(before.length + inserted.length)
  }

  const applyCommand = (name: string): void => {
    updateText('')
    setMention(null)
    setSlash(null)
    props.onCommand(`/${name}`)
    requestAnimationFrame(() => textareaRef.current?.focus())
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
    if (!value || props.streaming) return
    if (value.startsWith('/')) {
      setMention(null)
      setSlash(null)
      updateText('')
      props.onCommand(value)
      return
    }
    if (!props.canSend) return
    setMention(null)
    setSlash(null)
    props.onSend(value)
    updateText('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (slash !== null) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setSlash(null)
        return
      }
      if (slashSuggestions.length > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setSlashIndex((index) => (index + 1) % slashSuggestions.length)
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setSlashIndex((index) => (index - 1 + slashSuggestions.length) % slashSuggestions.length)
          return
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault()
          applyCommand((slashSuggestions[slashIndex] ?? slashSuggestions[0]).name)
          return
        }
      }
    }
    if (mention) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMention(null)
        return
      }
      if (mentionOptions.length > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setMentionIndex((index) => (index + 1) % mentionOptions.length)
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setMentionIndex((index) => (index - 1 + mentionOptions.length) % mentionOptions.length)
          return
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault()
          applyMention(mentionOptions[mentionIndex] ?? mentionOptions[0])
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
        {slash !== null && (
          <div
            className="cx-mention"
            role="listbox"
            onMouseDown={(event) => event.preventDefault()}
          >
            {slashSuggestions.length === 0 ? (
              <div className="cx-mention-empty">{t('noMatchingCommands')}</div>
            ) : (
              slashSuggestions.map((command, index) => (
                <button
                  key={command.name}
                  type="button"
                  role="option"
                  aria-selected={index === slashIndex}
                  className={`cx-mention-item${index === slashIndex ? ' is-active' : ''}`}
                  onMouseEnter={() => setSlashIndex(index)}
                  onClick={() => applyCommand(command.name)}
                >
                  <span className="cx-command-name">/{command.name}</span>
                  <span className="cx-command-desc">{t(command.descriptionKey)}</span>
                </button>
              ))
            )}
          </div>
        )}
        {mention && (
          <div
            className="cx-mention"
            role="listbox"
            onMouseDown={(event) => event.preventDefault()}
          >
            {mentionOptions.length === 0 ? (
              <div className="cx-mention-empty">{t('noMatchingFiles')}</div>
            ) : (
              mentionOptions.map((option, index) => (
                <button
                  key={option.kind === 'codebase' ? 'codebase' : option.path}
                  type="button"
                  role="option"
                  aria-selected={index === mentionIndex}
                  className={`cx-mention-item${index === mentionIndex ? ' is-active' : ''}`}
                  onMouseEnter={() => setMentionIndex(index)}
                  onClick={() => applyMention(option)}
                >
                  {option.kind === 'codebase' ? <SparkIcon size={13} /> : <FileIcon size={13} />}
                  <span className="cx-mention-path">
                    {option.kind === 'codebase' ? '@codebase' : option.path}
                  </span>
                  {option.kind === 'codebase' && (
                    <span className="cx-command-desc">{t('codebaseMentionDesc')}</span>
                  )}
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
              syncTriggers(value, event.target.selectionStart ?? value.length)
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
                group: item.providerName,
                hint: formatMaxCtx(item.maxCtx)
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
                disabled={
                  text.trim().length === 0 || (!props.canSend && !text.trim().startsWith('/'))
                }
                aria-label={t('send')}
              >
                <ArrowUpIcon size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
      <div className={`cx-composer-hint${props.notice?.error ? ' is-error' : ''}`}>
        {props.notice?.text ?? t('composerHint')}
      </div>
    </div>
  )
}

export default Composer
