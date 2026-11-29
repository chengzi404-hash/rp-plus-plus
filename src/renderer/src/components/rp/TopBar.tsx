import { useEffect, useRef, useState } from 'react'
import {
  CheckIcon,
  ChevronRightIcon,
  CodeIcon,
  DownloadIcon,
  GitBranchIcon,
  MoreIcon,
  UploadIcon
} from './icons'
import { useI18n } from '../../i18n'
import type { OpenTarget } from '../../../../shared/types'

function workspaceLabel(workspace: string): string {
  const parts = workspace.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

function TopBar({
  title,
  busy,
  workspace,
  branch,
  canExport,
  onPickWorkspace,
  onExport,
  onImport,
  onOpenWith
}: {
  title: string
  busy: boolean
  workspace: string
  branch: string
  canExport: boolean
  onPickWorkspace: () => void
  onExport: () => void
  onImport: () => void
  onOpenWith: (target: OpenTarget) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const [menuOpen, setMenuOpen] = useState(false)
  const [subOpen, setSubOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (): void => {
      setMenuOpen(false)
      setSubOpen(false)
    }
    const onPointerDown = (event: MouseEvent): void => {
      if (!menuRef.current?.contains(event.target as Node)) close()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const closeMenu = (): void => {
    setMenuOpen(false)
    setSubOpen(false)
  }

  const pick = (target: OpenTarget): void => {
    closeMenu()
    onOpenWith(target)
  }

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
            {branch || 'main'}
          </span>
        </div>
      </div>

      <div className="cx-topbar-right">
        <span className={`cx-status ${busy ? 'cx-status--running' : 'cx-status--completed'}`}>
          {busy ? <span className="cx-spinner" /> : <CheckIcon size={13} />}
          {busy ? t('running') : t('completed')}
        </span>
        <button
          type="button"
          className="cx-btn cx-btn-ghost"
          onClick={onExport}
          disabled={!canExport}
        >
          <DownloadIcon size={14} />
          {t('exportSession')}
        </button>
        <div className="cx-menu-anchor" ref={menuRef}>
          <button
            type="button"
            className="cx-icon-btn"
            aria-label={t('more')}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => {
              setMenuOpen((open) => !open)
              setSubOpen(false)
            }}
          >
            <MoreIcon size={16} />
          </button>
          {menuOpen && (
            <div className="cx-menu" role="menu">
              <button
                type="button"
                className="cx-menu-item"
                role="menuitem"
                onClick={() => {
                  closeMenu()
                  onImport()
                }}
              >
                <UploadIcon size={14} />
                <span>{t('importSession')}</span>
              </button>
              <div className="cx-menu-sub">
                <button
                  type="button"
                  className="cx-menu-item"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={subOpen}
                  onClick={() => setSubOpen((open) => !open)}
                >
                  <CodeIcon size={14} />
                  <span>{t('openWith')}</span>
                  <ChevronRightIcon size={13} className="cx-menu-caret" />
                </button>
                {subOpen && (
                  <div className="cx-submenu" role="menu">
                    <button
                      type="button"
                      className="cx-menu-item"
                      role="menuitem"
                      onClick={() => pick('vscode')}
                    >
                      <span>{t('openVscode')}</span>
                    </button>
                    <button
                      type="button"
                      className="cx-menu-item"
                      role="menuitem"
                      onClick={() => pick('jetbrains')}
                    >
                      <span>{t('openJetbrains')}</span>
                    </button>
                    <button
                      type="button"
                      className="cx-menu-item"
                      role="menuitem"
                      onClick={() => pick('system')}
                    >
                      <span>{t('openSystem')}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default TopBar
