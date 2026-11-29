import { CheckIcon, GitBranchIcon, MoreIcon, ShareIcon } from './icons'

function TopBar(): React.JSX.Element {
  return (
    <header className="cx-topbar">
      <div className="cx-topbar-left">
        <h1 className="cx-task-heading">重构认证中间件并补充测试</h1>
        <div className="cx-topbar-meta">
          <span className="cx-repo">rp-plus-plus</span>
          <span className="cx-sep">/</span>
          <span className="cx-chip">
            <GitBranchIcon size={12} />
            feat/auth-refactor
          </span>
        </div>
      </div>

      <div className="cx-topbar-right">
        <span className="cx-status cx-status--completed">
          <CheckIcon size={13} />
          已完成
        </span>
        <button type="button" className="cx-btn cx-btn-ghost">
          <ShareIcon size={14} />
          分享
        </button>
        <button type="button" className="cx-icon-btn" aria-label="更多操作">
          <MoreIcon size={16} />
        </button>
      </div>
    </header>
  )
}

export default TopBar
