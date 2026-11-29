import { CheckIcon, GitBranchIcon, MoreIcon, ShareIcon } from './icons'
import { useI18n } from '../../i18n'

function workspaceLabel(workspace: string): string {
  const parts = workspace.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

function TopBar({
  title,
  busy,
  workspace,
  onPickWorkspace
}: {
  title: string
  busy: boolean
  workspace: string
  onPickWorkspace: () => void
}): React.JSX.Element {
  const { t } = useI18n()
  return (
    <header className="cx-topbar">
      <div className="cx-topbar-left">
        <h1 className="cx-task-heading">{title}</h1>
        <div className="cx-topbar-meta">
          <button
            type="button"
            className="cx-repo cx-repo-btn"
            title={workspace || t('noWorkspace')}
            onClick={onPickWorkspace}
          >
            {workspaceLabel(workspace) || t('noWorkspace')}
          </button>
          <span className="cx-sep">/</span>
          <span className="cx-chip">
            <GitBranchIcon size={12} />
            main
          </span>
        </div>
      </div>

      <div className="cx-topbar-right">
        <span className={`cx-status ${busy ? 'cx-status--running' : 'cx-status--completed'}`}>
          {busy ? <span className="cx-spinner" /> : <CheckIcon size={13} />}
          {busy ? t('running') : t('completed')}
        </span>
        <button type="button" className="cx-btn cx-btn-ghost">
          <ShareIcon size={14} />
          {t('share')}
        </button>
        <button type="button" className="cx-icon-btn" aria-label={t('more')}>
          <MoreIcon size={16} />
        </button>
      </div>
    </header>
  )
}

export default TopBar
