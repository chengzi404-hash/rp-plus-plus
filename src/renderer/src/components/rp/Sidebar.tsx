import { ChevronDownIcon, PlusIcon, SearchIcon, SettingsIcon, SparkIcon } from './icons'
import { useI18n } from '../../i18n'
import type { Session, Todo } from '../../../../shared/types'

function formatDate(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`
}

function Sidebar({
  sessions,
  activeSessionId,
  todos,
  onSelect,
  onNewTask,
  onDeleteTask,
  onOpenSettings,
  onPickWorkspace
}: {
  sessions: Session[]
  activeSessionId: string | null
  todos: Todo[]
  onSelect: (id: string) => void
  onNewTask: () => void
  onDeleteTask: (id: string) => void
  onOpenSettings: () => void
  onPickWorkspace: () => void
}): React.JSX.Element {
  const { t } = useI18n()
  return (
    <aside className="rp-sidebar">
      <div className="cx-brand">
        <div className="cx-brand-mark">
          <SparkIcon size={15} />
        </div>
        <span className="cx-brand-name">Rp++</span>
        <button
          type="button"
          className="cx-icon-btn cx-brand-menu"
          onClick={onPickWorkspace}
          title={t('selectWorkspace')}
          aria-label={t('selectWorkspace')}
        >
          <ChevronDownIcon size={15} />
        </button>
      </div>

      <div className="cx-sidebar-actions">
        <button type="button" className="cx-newtask" onClick={onNewTask}>
          <span className="cx-newtask-icon">
            <PlusIcon size={15} />
          </span>
          <span>{t('newTask')}</span>
          <span className="cx-newtask-hint">⌘N</span>
        </button>
        <div className="cx-search">
          <SearchIcon size={14} />
          <input
            type="text"
            placeholder={t('searchTasks')}
            readOnly
            aria-label={t('searchTasks')}
          />
        </div>
      </div>

      <nav className="cx-task-nav">
        <ul>
          {sessions.length === 0 && <li className="cx-task-empty">{t('noTasks')}</li>}
          {sessions.map((session) => (
            <li
              key={session.id}
              className={`cx-task-item${session.id === activeSessionId ? ' is-active' : ''}`}
              onClick={() => onSelect(session.id)}
            >
              <span className={`cx-dot${session.status === 'running' ? ' cx-dot--alive' : ''}`} />
              <div className="cx-task-text">
                <span className="cx-task-title">{session.title || t('untitledTask')}</span>
                <span className="cx-task-meta">{formatDate(session.updatedAt)}</span>
              </div>
              <button
                type="button"
                className="cx-task-delete"
                aria-label={t('deleteTask')}
                onClick={(event) => {
                  event.stopPropagation()
                  onDeleteTask(session.id)
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {todos.length > 0 && (
        <div className="cx-todo-panel">
          <div className="cx-todo-head">
            {t('todosTitle')}
            <span>{todos.length}</span>
          </div>
          <ul>
            {todos.map((todo) => (
              <li key={todo.id} className={`cx-todo-item cx-todo-item--${todo.status}`}>
                <span className="cx-todo-dot" />
                <span className="cx-todo-text">{todo.content}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="cx-sidebar-footer">
        <button type="button" className="cx-settings-btn" onClick={onOpenSettings}>
          <SettingsIcon size={16} />
          <span>{t('settings')}</span>
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
