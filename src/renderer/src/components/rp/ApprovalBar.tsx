import { useI18n } from '../../i18n'
import type { ApprovalRequest } from './types'

function ApprovalBar({
  approval,
  onAllow,
  onDeny
}: {
  approval: ApprovalRequest | null
  onAllow: () => void
  onDeny: () => void
}): React.JSX.Element | null {
  const { t } = useI18n()
  if (!approval) return null

  return (
    <div className="cx-approval">
      <div className="cx-approval-main">
        <span className="cx-approval-badge">!</span>
        <div className="cx-approval-text">
          <div className="cx-approval-title">
            {t('approvalTitle')} · {t(`tool.${approval.call.name}`)}
          </div>
          <div className="cx-approval-args">{JSON.stringify(approval.call.arguments)}</div>
        </div>
      </div>
      <div className="cx-approval-actions">
        <button type="button" className="cx-btn cx-btn-ghost" onClick={onDeny}>
          {t('approvalDeny')}
        </button>
        <button type="button" className="cx-btn cx-btn-primary" onClick={onAllow}>
          {t('approvalAllow')}
        </button>
      </div>
    </div>
  )
}

export default ApprovalBar
