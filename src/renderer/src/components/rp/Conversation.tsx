import { CheckIcon, CopyIcon, FileIcon, SparkIcon, TerminalIcon } from './icons'
import { activitySteps, changedFiles, diffLines, type ChangedFile, type Step } from './data'

function DiffCard(): React.JSX.Element {
  const additions = changedFiles.reduce((sum, file) => sum + file.additions, 0)
  const deletions = changedFiles.reduce((sum, file) => sum + file.deletions, 0)

  return (
    <div className="cx-diff-card">
      <div className="cx-diff-head">
        <span className="cx-diff-title">
          <FileIcon size={14} />
          {changedFiles.length} 个文件已更改
        </span>
        <span className="cx-diff-stat">
          <span className="cx-add">+{additions}</span>
          <span className="cx-del">−{deletions}</span>
        </span>
      </div>

      <ul className="cx-diff-files">
        {changedFiles.map((file: ChangedFile) => (
          <li className="cx-diff-file" key={file.path}>
            <span className={`cx-file-status cx-file-status--${file.status}`}>{file.status}</span>
            <span className="cx-file-path">{file.path}</span>
            <span className="cx-file-stat">
              {file.additions > 0 && <span className="cx-add">+{file.additions}</span>}
              {file.deletions > 0 && <span className="cx-del">−{file.deletions}</span>}
            </span>
          </li>
        ))}
      </ul>

      <div className="cx-code">
        <div className="cx-code-head">
          <TerminalIcon size={13} />
          <span className="cx-code-file">src/main/auth/middleware.ts</span>
          <button type="button" className="cx-icon-btn cx-code-copy" aria-label="复制差异">
            <CopyIcon size={13} />
          </button>
        </div>
        <div className="cx-diff-body">
          {diffLines.map((line, index) => (
            <div className={`cx-diff-line cx-diff-line--${line.type}`} key={index}>
              <span className="cx-ln">{line.left ?? ''}</span>
              <span className="cx-ln">{line.right ?? ''}</span>
              <span className="cx-sign">
                {line.type === 'add' ? '+' : line.type === 'del' ? '−' : ' '}
              </span>
              <span className="cx-txt">{line.text || '\u00A0'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function StepIcon({ state }: { state: Step['state'] }): React.JSX.Element {
  if (state === 'running') {
    return <span className="cx-spinner" />
  }
  if (state === 'done') {
    return <CheckIcon size={12} />
  }
  return <span className="cx-step-hollow" />
}

function ActivityCard(): React.JSX.Element {
  return (
    <div className="cx-activity">
      <div className="cx-activity-head">
        <SparkIcon size={13} />
        活动
        <span className="cx-activity-count">{activitySteps.length} 个步骤</span>
      </div>
      <ul className="cx-steps">
        {activitySteps.map((step) => (
          <li key={step.id} className={`cx-step cx-step--${step.state}`}>
            <span className="cx-step-icon">
              <StepIcon state={step.state} />
            </span>
            <span className="cx-step-label">{step.label}</span>
            {step.detail && <span className="cx-step-detail">{step.detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Conversation(): React.JSX.Element {
  return (
    <div className="cx-conversation">
      <div className="cx-conversation-inner">
        <div className="cx-msg cx-msg--user">
          <div className="cx-msg-bubble">
            重构认证中间件以使用新的会话存储，并为令牌刷新流程补充单元测试。确保类型检查通过。
          </div>
        </div>

        <div className="cx-msg cx-msg--assistant">
          <div className="cx-assistant-head">
            <span className="cx-avatar">
              <SparkIcon size={15} />
            </span>
            <span className="cx-assistant-name">Rp++</span>
            <span className="cx-assistant-model">Model</span>
          </div>

          <div className="cx-assistant-body">
            <p>
              已将 <span className="cx-inline-code">authMiddleware</span> 改为通过新的{' '}
              <span className="cx-inline-code">sessionStore</span>{' '}
              解析会话，并补充了令牌刷新路径的测试覆盖。
            </p>

            <ActivityCard />

            <DiffCard />

            <p className="cx-assistant-note">
              <CheckIcon size={13} />
              类型检查通过，12 个认证测试全部通过。
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Conversation
