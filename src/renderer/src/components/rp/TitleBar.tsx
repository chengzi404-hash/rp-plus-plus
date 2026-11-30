import { useEffect, useState } from 'react'
import { api, hasBridge } from '../../api'
import { useI18n } from '../../i18n'
import { CloseIcon, MaximizeIcon, MinusIcon, RestoreIcon, SparkIcon } from './icons'

function TitleBar(): React.JSX.Element {
  const { t } = useI18n()
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!hasBridge) return
    let alive = true
    void api.isWindowMaximized().then((value) => {
      if (alive) setMaximized(value)
    })
    const unsubscribe = api.onWindowMaximized(setMaximized)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])

  return (
    <header className="cx-titlebar">
      <div className="cx-titlebar-brand">
        <span className="cx-titlebar-mark">
          <SparkIcon size={12} />
        </span>
        <span>Rp++</span>
      </div>
      <div className="cx-titlebar-drag" onDoubleClick={() => api.windowToggleMaximize()} />
      <div className="cx-titlebar-controls">
        <button
          type="button"
          className="cx-titlebar-btn"
          aria-label={t('minimizeWindow')}
          title={t('minimizeWindow')}
          onClick={() => api.windowMinimize()}
        >
          <MinusIcon size={14} />
        </button>
        <button
          type="button"
          className="cx-titlebar-btn"
          aria-label={maximized ? t('restoreWindow') : t('maximizeWindow')}
          title={maximized ? t('restoreWindow') : t('maximizeWindow')}
          onClick={() => api.windowToggleMaximize()}
        >
          {maximized ? <RestoreIcon size={13} /> : <MaximizeIcon size={12} />}
        </button>
        <button
          type="button"
          className="cx-titlebar-btn cx-titlebar-btn--close"
          aria-label={t('closeWindow')}
          title={t('closeWindow')}
          onClick={() => api.windowClose()}
        >
          <CloseIcon size={14} />
        </button>
      </div>
    </header>
  )
}

export default TitleBar
