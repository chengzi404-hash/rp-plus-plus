import { ChevronDownIcon, PlusIcon, SearchIcon, SettingsIcon, SparkIcon } from './icons'
import { activeTaskId, tasks, type TaskStatus } from './data'

function StatusDot({ status }: { status: TaskStatus }): React.JSX.Element {
  const alive = status === 'running'
  return <span className={`cx-dot${alive ? ' cx-dot--alive' : ''}`} />
}

function Sidebar(): React.JSX.Element {
  return (
    <aside className="rp-sidebar">
      <div className="cx-brand">
        <div className="cx-brand-mark">
          <SparkIcon size={15} />
        </div>
        <span className="cx-brand-name">Rp++</span>
        <button type="button" className="cx-icon-btn cx-brand-menu" aria-label="切换工作区">
          <ChevronDownIcon size={15} />
        </button>
      </div>

      <div className="cx-sidebar-actions">
        <button type="button" className="cx-newtask">
          <span className="cx-newtask-icon">
            <PlusIcon size={15} />
          </span>
          <span>新建任务</span>
          <span className="cx-newtask-hint">⌘N</span>
        </button>
        <div className="cx-search">
          <SearchIcon size={14} />
          <input type="text" placeholder="搜索任务" readOnly aria-label="搜索任务" />
        </div>
      </div>

      <nav className="cx-task-nav">
        <ul>
          {tasks.map((task) => (
            <li
              key={task.id}
              className={`cx-task-item${task.id === activeTaskId ? ' is-active' : ''}`}
            >
              <StatusDot status={task.status} />
              <div className="cx-task-text">
                <span className="cx-task-title">{task.title}</span>
                <span className="cx-task-meta">{task.date}</span>
              </div>
            </li>
          ))}
        </ul>
      </nav>

      <div className="cx-sidebar-footer">
        <button type="button" className="cx-settings-btn">
          <SettingsIcon size={16} />
          <span>设置</span>
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
