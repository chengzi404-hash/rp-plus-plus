import {
  ArrowUpIcon,
  ChevronDownIcon,
  GitBranchIcon,
  PaperclipIcon,
  PlusIcon,
  SparkIcon
} from './icons'

function Composer(): React.JSX.Element {
  return (
    <div className="cx-composer-wrap">
      <div className="cx-composer">
        <div className="cx-composer-input">
          <textarea
            rows={2}
            readOnly
            placeholder="让 Rp++ 修改代码、运行测试，或解释任何内容…"
            aria-label="给 Rp++ 发送消息"
          />
        </div>
        <div className="cx-composer-bar">
          <div className="cx-composer-left">
            <button type="button" className="cx-icon-btn" aria-label="添加文件">
              <PlusIcon size={17} />
            </button>
            <button type="button" className="cx-pill">
              <GitBranchIcon size={13} />
              main
              <ChevronDownIcon size={13} />
            </button>
            <button type="button" className="cx-pill">
              <SparkIcon size={13} />
              Model
              <ChevronDownIcon size={13} />
            </button>
          </div>
          <div className="cx-composer-right">
            <button type="button" className="cx-icon-btn" aria-label="附加文件">
              <PaperclipIcon size={16} />
            </button>
            <button type="button" className="cx-send" aria-label="发送">
              <ArrowUpIcon size={16} />
            </button>
          </div>
        </div>
      </div>
      <div className="cx-composer-hint">Rp 可能会出错，合并前请检查生成的代码。</div>
    </div>
  )
}

export default Composer
