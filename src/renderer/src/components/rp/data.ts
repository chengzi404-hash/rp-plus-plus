export type TaskStatus = 'running' | 'completed' | 'review' | 'failed'

export interface Task {
  id: string
  title: string
  date: string
  status: TaskStatus
}

export const activeTaskId = 't1'

export const tasks: Task[] = [
  {
    id: 't1',
    title: '重构认证中间件并补充测试',
    date: '2026/11/29',
    status: 'completed'
  },
  {
    id: 't2',
    title: '修复仪表盘分页测试偶发失败',
    date: '2026/11/29',
    status: 'running'
  },
  {
    id: 't3',
    title: '为设计系统添加暗色模式变量',
    date: '2026/11/29',
    status: 'review'
  },
  {
    id: 't4',
    title: '将设置页迁移到 Server Actions',
    date: '2026/11/28',
    status: 'completed'
  },
  {
    id: 't5',
    title: '排查 Worker 线程池内存飙升',
    date: '2026/11/28',
    status: 'failed'
  },
  {
    id: 't6',
    title: '为账单钩子编写集成测试',
    date: '2026/11/24',
    status: 'completed'
  },
  {
    id: 't7',
    title: '升级 Electron 到 v44',
    date: '2026/11/23',
    status: 'completed'
  },
  {
    id: 't8',
    title: '为任务列表设计空状态',
    date: '2026/11/22',
    status: 'review'
  }
]

export type StepState = 'done' | 'running' | 'pending'

export interface Step {
  id: string
  label: string
  detail?: string
  state: StepState
}

export const activitySteps: Step[] = [
  { id: 's1', label: '探索仓库结构', state: 'done' },
  { id: 's2', label: '阅读认证中间件与会话存储', state: 'done' },
  { id: 's3', label: '将中间件改为使用 sessionStore', state: 'done' },
  { id: 's4', label: '补充令牌刷新单元测试', state: 'done', detail: '+3 个文件' },
  { id: 's5', label: '运行 npm run typecheck', state: 'done', detail: '通过' }
]

export type DiffLineType = 'ctx' | 'add' | 'del'

export interface DiffLine {
  type: DiffLineType
  left?: number
  right?: number
  text: string
}

export interface ChangedFile {
  path: string
  status: 'M' | 'A' | 'D'
  additions: number
  deletions: number
}

export const changedFiles: ChangedFile[] = [
  { path: 'src/main/auth/middleware.ts', status: 'M', additions: 42, deletions: 18 },
  { path: 'src/main/auth/session-store.ts', status: 'M', additions: 27, deletions: 3 },
  { path: 'src/main/auth/middleware.test.ts', status: 'A', additions: 61, deletions: 0 }
]

export const diffLines: DiffLine[] = [
  { type: 'ctx', left: 14, right: 14, text: "import { sessionStore } from '../session/store'" },
  { type: 'del', left: 15, text: "import { getSessionFromCookie } from '../auth/cookies'" },
  { type: 'ctx', left: 16, right: 15, text: '' },
  { type: 'ctx', left: 17, right: 16, text: 'export async function authMiddleware(' },
  { type: 'ctx', left: 18, right: 17, text: '  req: Request, res: Response, next: NextFunction' },
  { type: 'ctx', left: 19, right: 18, text: ') {' },
  { type: 'del', left: 20, text: '  const session = await getSessionFromCookie(req)' },
  { type: 'add', right: 19, text: '  const session = await sessionStore.get(req.cookies.sid)' },
  { type: 'ctx', left: 21, right: 20, text: '' },
  { type: 'del', left: 22, text: '  if (!session) return res.status(401).end()' },
  { type: 'add', right: 21, text: '  if (!session?.user) {' },
  { type: 'add', right: 22, text: "    return res.status(401).json({ error: 'unauthorized' })" },
  { type: 'add', right: 23, text: '  }' },
  { type: 'ctx', left: 23, right: 24, text: '' },
  { type: 'add', right: 25, text: '  req.user = session.user' },
  { type: 'ctx', left: 24, right: 26, text: '  next()' },
  { type: 'ctx', left: 25, right: 27, text: '}' }
]
