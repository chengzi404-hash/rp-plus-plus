import { useState } from 'react'
import { ChevronDownIcon, FileIcon } from './icons'
import { useI18n } from '../../i18n'
import type { FileDiff } from '../../../../shared/types'

function DiffView({ diffs }: { diffs: FileDiff[] }): React.JSX.Element | null {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  if (diffs.length === 0) return null

  const additions = diffs.reduce((sum, file) => sum + file.additions, 0)
  const deletions = diffs.reduce((sum, file) => sum + file.deletions, 0)

  const toggle = (path: string): void => {
    setExpanded((prev) => ({ ...prev, [path]: !prev[path] }))
  }

  return (
    <div className="cx-ediff">
      <div className="cx-ediff-head">
        <span className="cx-ediff-title">
          <FileIcon size={14} />
          {diffs.length} {t('filesChanged')}
        </span>
        <span className="cx-ediff-stat">
          <span className="cx-add">+{additions}</span>
          <span className="cx-del">−{deletions}</span>
        </span>
      </div>
      <ul className="cx-ediff-files">
        {diffs.map((file) => {
          const open = Boolean(expanded[file.path])
          return (
            <li key={file.path} className={`cx-ediff-file${open ? ' is-open' : ''}`}>
              <button
                type="button"
                className="cx-ediff-file-head"
                onClick={() => toggle(file.path)}
              >
                <span className={`cx-file-status cx-file-status--${file.status}`}>
                  {file.status}
                </span>
                <span className="cx-file-path">{file.path}</span>
                <span className="cx-file-stat">
                  {file.additions > 0 && <span className="cx-add">+{file.additions}</span>}
                  {file.deletions > 0 && <span className="cx-del">−{file.deletions}</span>}
                </span>
                <ChevronDownIcon size={13} className="cx-ediff-chevron" />
              </button>
              {open && (
                <div className="cx-ediff-body">
                  {file.hunks.map((hunk, hunkIndex) => (
                    <div className="cx-ediff-hunk" key={hunkIndex}>
                      <div className="cx-ediff-hunk-head">{hunk.header}</div>
                      {hunk.lines.map((line, lineIndex) => (
                        <div
                          className={`cx-ediff-line cx-ediff-line--${line.type}`}
                          key={lineIndex}
                        >
                          <span className="cx-ln">{line.left ?? ''}</span>
                          <span className="cx-ln">{line.right ?? ''}</span>
                          <span className="cx-sign">
                            {line.type === 'add' ? '+' : line.type === 'del' ? '−' : ' '}
                          </span>
                          <span className="cx-txt">{line.text || '\u00A0'}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default DiffView
