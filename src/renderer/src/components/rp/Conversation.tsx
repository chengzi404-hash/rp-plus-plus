import { useState } from 'react'
import { CheckIcon, ChevronDownIcon, SparkIcon } from './icons'
import DiffView from './DiffView'
import Markdown from './Markdown'
import { useI18n } from '../../i18n'
import type { ToolRun, UIMessage } from './types'

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const value = JSON.parse(raw) as unknown
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function toolSummary(tool: ToolRun, t: (key: string) => string): string {
  const args = parseArgs(tool.args)
  const valueOf = (key: string): string => {
    const value = args[key]
    return typeof value === 'string' ? value : ''
  }
  const fill = (key: string, value: string): string => t(key).replace('{value}', value)

  switch (tool.name) {
    case 'read': {
      const path = valueOf('path')
      return path ? fill('toolLine.read', path) : t('tool.read')
    }
    case 'write': {
      const path = valueOf('path')
      return path ? fill('toolLine.write', path) : t('tool.write')
    }
    case 'edit': {
      const path = valueOf('path')
      return path ? fill('toolLine.edit', path) : t('tool.edit')
    }
    case 'run': {
      const command = valueOf('command')
      return command ? fill('toolLine.run', command) : t('tool.run')
    }
    case 'todoCreate': {
      const content = valueOf('content')
      return content ? fill('toolLine.todoCreate', content) : t('tool.todoCreate')
    }
    case 'todoList':
      return t('toolLine.todoList')
    case 'todoEdit': {
      const id = valueOf('id')
      return id ? fill('toolLine.todoEdit', id) : t('tool.todoEdit')
    }
    case 'webFetch': {
      const url = valueOf('url')
      return url ? fill('toolLine.webFetch', url) : t('tool.webFetch')
    }
    case 'webSearch': {
      const query = valueOf('query')
      return query ? fill('toolLine.webSearch', query) : t('tool.webSearch')
    }
    case 'skill': {
      const id = valueOf('id')
      return id ? fill('toolLine.skill', id) : t('tool.skill')
    }
    case 'task': {
      const description = valueOf('description')
      const agent = valueOf('agent')
      const label = description || agent
      return label ? fill('toolLine.task', label) : t('tool.task')
    }
    default:
      return tool.name
  }
}

function ToolLine({ tool }: { tool: ToolRun }): React.JSX.Element {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const children = tool.children ?? []
  const showChildren = children.length > 0 && (open || tool.status === 'running')

  return (
    <div className={`cx-tool-line cx-tool-line--${tool.status}${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="cx-tool-line-head"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="cx-tool-line-icon">
          {tool.status === 'running' ? (
            <span className="cx-spinner" />
          ) : tool.status === 'done' ? (
            <CheckIcon size={12} />
          ) : (
            <span className="cx-tool-fail">×</span>
          )}
        </span>
        <span className="cx-tool-line-label">{toolSummary(tool, t)}</span>
        {children.length > 0 && <span className="cx-tool-line-count">{children.length}</span>}
        <ChevronDownIcon size={13} className="cx-tool-line-chevron" />
      </button>
      {open && (
        <div className="cx-tool-line-body">
          <div className="cx-tool-line-args">{tool.args}</div>
          {tool.output && <pre className="cx-tool-output">{tool.output.slice(0, 4000)}</pre>}
        </div>
      )}
      {showChildren && (
        <div className="cx-tool-line-children">
          {children.map((child) => (
            <ToolLine key={child.id} tool={child} />
          ))}
        </div>
      )}
    </div>
  )
}

function ReasoningBlock({ text, active }: { text: string; active: boolean }): React.JSX.Element {
  const { t } = useI18n()
  const [open, setOpen] = useState(active)

  return (
    <div className={`cx-reasoning${active ? ' is-active' : ''}${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="cx-reasoning-head"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="cx-reasoning-pulse" />
        <span>{t('reasoningTitle')}</span>
        <ChevronDownIcon size={13} className="cx-reasoning-chevron" />
      </button>
      {open && <div className="cx-reasoning-body">{text}</div>}
    </div>
  )
}

function ThinkingDots(): React.JSX.Element {
  return (
    <span className="cx-thinking-dots" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  )
}

function MessageBody({
  message,
  streaming
}: {
  message: UIMessage
  streaming: boolean
}): React.JSX.Element {
  const timeline = message.timeline

  if (!timeline || timeline.length === 0) {
    return (
      <>
        {message.reasoning && <ReasoningBlock text={message.reasoning} active={false} />}
        {message.content && <Markdown content={message.content} />}
        {message.tools.length > 0 && (
          <div className="cx-tool-lines">
            {message.tools.map((tool) => (
              <ToolLine key={tool.id} tool={tool} />
            ))}
          </div>
        )}
      </>
    )
  }

  const elements: React.JSX.Element[] = []
  let buffer: ToolRun[] = []
  const hasReasoning = timeline.some((entry) => entry.kind === 'reasoning')

  const flush = (): void => {
    if (buffer.length === 0) return
    const tools = buffer
    buffer = []
    elements.push(
      <div className="cx-tool-lines" key={`tools-${elements.length}`}>
        {tools.map((tool) => (
          <ToolLine key={tool.id} tool={tool} />
        ))}
      </div>
    )
  }

  if (message.reasoning && !hasReasoning) {
    elements.push(<ReasoningBlock key="legacy-reasoning" text={message.reasoning} active={false} />)
  }

  timeline.forEach((entry, index) => {
    if (entry.kind === 'reasoning') {
      flush()
      elements.push(
        <ReasoningBlock
          key={`reasoning-${index}`}
          text={entry.text}
          active={streaming && index === timeline.length - 1}
        />
      )
    } else if (entry.kind === 'text') {
      flush()
      elements.push(<Markdown key={`text-${index}`} content={entry.text} />)
    } else {
      const tool = message.tools.find((item) => item.id === entry.toolId)
      if (tool) buffer.push(tool)
    }
  })
  flush()

  return <>{elements}</>
}

function Conversation({
  messages,
  streaming,
  toolCalling,
  model
}: {
  messages: UIMessage[]
  streaming: boolean
  toolCalling: boolean
  model: string | null
}): React.JSX.Element {
  const { t } = useI18n()

  if (messages.length === 0) {
    return (
      <div className="cx-conversation">
        <div className="cx-empty">
          <span className="cx-empty-icon">
            <SparkIcon size={22} />
          </span>
          <p>{t('emptyConversation')}</p>
        </div>
      </div>
    )
  }

  const streamingId = streaming
    ? ([...messages].reverse().find((message) => message.role === 'assistant')?.id ?? null)
    : null

  return (
    <div className="cx-conversation">
      <div className="cx-conversation-inner">
        {messages.map((message) => {
          if (message.role === 'user') {
            return (
              <div className="cx-msg cx-msg--user" key={message.id}>
                <div className="cx-msg-bubble">{message.content}</div>
              </div>
            )
          }

          const isStreaming = message.id === streamingId
          const waitingForOutput = isStreaming && message.content === ''
          const hasReasoning =
            Boolean(message.reasoning) ||
            (message.timeline ?? []).some((entry) => entry.kind === 'reasoning')
          const showThinking =
            waitingForOutput && !toolCalling && message.tools.length === 0 && !hasReasoning
          return (
            <div className="cx-msg cx-msg--assistant" key={message.id}>
              <div className="cx-assistant-head">
                <span className="cx-avatar">
                  <SparkIcon size={15} />
                </span>
                <span className="cx-assistant-name">Rp++</span>
                {model && <span className="cx-assistant-model">{model}</span>}
              </div>
              <div className="cx-assistant-body">
                <MessageBody message={message} streaming={isStreaming} />
                {isStreaming && message.content !== '' && (
                  <span className="cx-caret" aria-hidden="true" />
                )}
                {showThinking && (
                  <div className="cx-thinking cx-thinking--dots">
                    <ThinkingDots />
                    {t('thinking')}
                  </div>
                )}
                {isStreaming && toolCalling && (
                  <div className="cx-tool-calling">
                    <ThinkingDots />
                    {t('callingTools')}
                  </div>
                )}
                {!isStreaming && message.diffs && message.diffs.length > 0 && (
                  <DiffView diffs={message.diffs} />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default Conversation
