import { CheckIcon, SparkIcon } from './icons'
import DiffView from './DiffView'
import Markdown from './Markdown'
import { useI18n } from '../../i18n'
import type { ToolRun, UIMessage } from './types'

function ToolCard({ tools }: { tools: ToolRun[] }): React.JSX.Element {
  const { t } = useI18n()
  const finished = tools.filter((tool) => tool.status !== 'running').length
  return (
    <div className="cx-tool-card">
      <div className="cx-tool-card-head">
        <SparkIcon size={13} />
        <span>{t('activityTitle')}</span>
        <span className="cx-tool-card-count">
          {finished}/{tools.length}
        </span>
      </div>
      <ul className="cx-tool-list">
        {tools.map((tool) => (
          <li key={tool.id} className={`cx-tool cx-tool--${tool.status}`}>
            <div className="cx-tool-head">
              <span className="cx-tool-icon">
                {tool.status === 'running' ? (
                  <span className="cx-spinner" />
                ) : tool.status === 'done' ? (
                  <CheckIcon size={12} />
                ) : (
                  <span className="cx-tool-fail">×</span>
                )}
              </span>
              <span className="cx-tool-name">{t(`tool.${tool.name}`)}</span>
              <span className="cx-tool-status">
                {tool.status === 'running'
                  ? t('toolRunning')
                  : tool.status === 'done'
                    ? t('toolDone')
                    : t('toolFailed')}
              </span>
            </div>
            <div className="cx-tool-args">{tool.args}</div>
            {tool.output && <pre className="cx-tool-output">{tool.output.slice(0, 4000)}</pre>}
          </li>
        ))}
      </ul>
    </div>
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
                {message.tools.length > 0 && <ToolCard tools={message.tools} />}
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
