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
    default:
      return tool.name
  }
}

function ToolList({ tools }: { tools: ToolRun[] }): React.JSX.Element {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const toggle = (id: string): void => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <ul className="cx-tool-lines">
      {tools.map((tool) => {
        const open = Boolean(expanded[tool.id])
        return (
          <li
            key={tool.id}
            className={`cx-tool-line cx-tool-line--${tool.status}${open ? ' is-open' : ''}`}
          >
            <button
              type="button"
              className="cx-tool-line-head"
              aria-expanded={open}
              onClick={() => toggle(tool.id)}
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
              <ChevronDownIcon size={13} className="cx-tool-line-chevron" />
            </button>
            {open && (
              <div className="cx-tool-line-body">
                <div className="cx-tool-line-args">{tool.args}</div>
                {tool.output && <pre className="cx-tool-output">{tool.output.slice(0, 4000)}</pre>}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Conversation({
  messages,
  streaming,
  model
}: {
  messages: UIMessage[]
  streaming: boolean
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

  return (
    <div className="cx-conversation">
      <div className="cx-conversation-inner">
        {messages.map((message) =>
          message.role === 'user' ? (
            <div className="cx-msg cx-msg--user" key={message.id}>
              <div className="cx-msg-bubble">{message.content}</div>
            </div>
          ) : (
            <div className="cx-msg cx-msg--assistant" key={message.id}>
              <div className="cx-assistant-head">
                <span className="cx-avatar">
                  <SparkIcon size={15} />
                </span>
                <span className="cx-assistant-name">Rp++</span>
                {model && <span className="cx-assistant-model">{model}</span>}
              </div>
              <div className="cx-assistant-body">
                {message.content && <Markdown content={message.content} />}
                {message.diffs && message.diffs.length > 0 && <DiffView diffs={message.diffs} />}
                {message.tools.length > 0 && <ToolList tools={message.tools} />}
                {streaming && message.content === '' && message.tools.length === 0 && (
                  <div className="cx-thinking">
                    <span className="cx-spinner" />
                    {t('thinking')}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  )
}

export default Conversation
