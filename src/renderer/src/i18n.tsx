/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { Locale } from '../../shared/types'

const zh: Record<string, string> = {
  newTask: '新建任务',
  searchTasks: '搜索任务',
  noWorkspace: '未选择工作区',
  selectWorkspace: '选择工作区',
  settings: '设置',
  completed: '已完成',
  running: '运行中',
  share: '分享',
  more: '更多操作',
  untitledTask: '新任务',
  noTasks: '暂无会话',
  deleteTask: '删除会话',
  todosTitle: '待办',
  composerPlaceholder: '让 Rp++ 修改代码、运行测试，或解释任何内容…',
  composerHint: 'Rp 可能会出错，合并前请检查生成的代码。',
  send: '发送',
  stop: '停止',
  attach: '添加文件',
  model: '模型',
  branch: '分支',
  selectModel: '选择模型',
  noModel: '未配置模型',
  emptyConversation: '开始一个新任务，向 Rp++ 描述你的需求。',
  thinking: '正在思考…',
  activityTitle: '工具调用',
  filesChanged: '个文件已更改',
  toolRunning: '运行中',
  toolDone: '完成',
  toolFailed: '失败',
  'tool.read': '读取文件',
  'tool.write': '写入文件',
  'tool.edit': '编辑文件',
  'tool.run': '运行命令',
  'tool.todoCreate': '创建待办',
  'tool.todoList': '查看待办',
  'tool.todoEdit': '更新待办',
  'tool.webFetch': '抓取网页',
  'toolLine.read': '读取 {value} 文件',
  'toolLine.write': '写入 {value} 文件',
  'toolLine.edit': '编辑 {value} 文件',
  'toolLine.run': '运行 {value}',
  'toolLine.todoCreate': '创建待办 {value}',
  'toolLine.todoList': '查看待办',
  'toolLine.todoEdit': '更新待办 {value}',
  'toolLine.webFetch': '抓取 {value}',
  settingsTitle: '设置',
  sessionCacheTitle: '会话缓存',
  sessionCacheDesc: '会话保存在工作区的 .rp/session 目录下。清除后将删除所有会话记录。',
  sessionCacheClear: '清除会话缓存',
  close: '关闭',
  save: '保存',
  cancel: '取消',
  add: '添加',
  providersTitle: 'Providers',
  addProvider: '添加 Provider',
  customProvider: '自定义',
  noProviders: '尚未添加 Provider',
  providerName: '名称',
  providerKind: '协议',
  baseUrl: 'Base URL',
  apiKey: 'API Key',
  models: '模型',
  modelsHint: '每行一个模型 ID',
  remove: '删除',
  permissionTitle: '权限等级',
  permissionShort: '权限',
  permissionReadOnly: '只读',
  permissionAsk: '询问',
  permissionAuto: '自动',
  permissionReadOnlyDesc: '仅允许读取与查询，禁止写入、修改和运行命令。',
  permissionAskDesc: '执行写入、修改和运行命令前弹窗确认。',
  permissionAutoDesc: '自动执行所有已启用的工具。',
  permissionBypass: '绕过',
  permissionBypassDesc: '跳过所有工具审批，直接执行写入、修改与运行命令。',
  approvalTitle: '需要确认执行',
  approvalAllow: '允许',
  approvalDeny: '拒绝',
  toolsTitle: 'Agent 工具',
  languageTitle: '语言',
  languageZh: '中文',
  languageEn: 'English',
  previewMode: '预览模式：未检测到 Electron 桥接，聊天已禁用。',
  dangerToolTip: '该工具会修改文件或执行命令，执行前受当前权限等级限制。',
  unknownError: '出错了'
}

const en: Record<string, string> = {
  newTask: 'New task',
  searchTasks: 'Search tasks',
  noWorkspace: 'No workspace',
  selectWorkspace: 'Select workspace',
  settings: 'Settings',
  completed: 'Completed',
  running: 'Running',
  share: 'Share',
  more: 'More actions',
  untitledTask: 'New task',
  noTasks: 'No sessions yet',
  deleteTask: 'Delete session',
  todosTitle: 'Todos',
  composerPlaceholder: 'Ask Rp++ to change code, run tests, or explain anything…',
  composerHint: 'Rp can make mistakes. Review generated code before merging.',
  send: 'Send',
  stop: 'Stop',
  attach: 'Add file',
  model: 'Model',
  branch: 'Branch',
  selectModel: 'Select model',
  noModel: 'No model configured',
  emptyConversation: 'Start a new task and describe what you need to Rp++.',
  thinking: 'Thinking…',
  activityTitle: 'Tool calls',
  filesChanged: 'files changed',
  toolRunning: 'Running',
  toolDone: 'Done',
  toolFailed: 'Failed',
  'tool.read': 'Read file',
  'tool.write': 'Write file',
  'tool.edit': 'Edit file',
  'tool.run': 'Run command',
  'tool.todoCreate': 'Create todo',
  'tool.todoList': 'List todos',
  'tool.todoEdit': 'Update todo',
  'tool.webFetch': 'Fetch URL',
  'toolLine.read': 'Read {value} file',
  'toolLine.write': 'Write {value} file',
  'toolLine.edit': 'Edit {value} file',
  'toolLine.run': 'Run {value}',
  'toolLine.todoCreate': 'Create todo {value}',
  'toolLine.todoList': 'List todos',
  'toolLine.todoEdit': 'Update todo {value}',
  'toolLine.webFetch': 'Fetch {value}',
  settingsTitle: 'Settings',
  sessionCacheTitle: 'Session cache',
  sessionCacheDesc:
    'Sessions are stored in .rp/session inside the workspace. Clearing removes all saved sessions.',
  sessionCacheClear: 'Clear session cache',
  close: 'Close',
  save: 'Save',
  cancel: 'Cancel',
  add: 'Add',
  providersTitle: 'Providers',
  addProvider: 'Add provider',
  customProvider: 'Custom',
  noProviders: 'No provider configured yet',
  providerName: 'Name',
  providerKind: 'Protocol',
  baseUrl: 'Base URL',
  apiKey: 'API Key',
  models: 'Models',
  modelsHint: 'One model ID per line',
  remove: 'Remove',
  permissionTitle: 'Permission level',
  permissionShort: 'Perm',
  permissionReadOnly: 'Read-only',
  permissionAsk: 'Ask',
  permissionAuto: 'Auto',
  permissionReadOnlyDesc:
    'Only reading and lookups are allowed; writes, edits and commands are blocked.',
  permissionAskDesc: 'Ask for confirmation before writes, edits and commands.',
  permissionAutoDesc: 'Automatically run every enabled tool.',
  permissionBypass: 'Bypass',
  permissionBypassDesc: 'Skip all tool approvals and run writes, edits and commands directly.',
  approvalTitle: 'Approval required',
  approvalAllow: 'Allow',
  approvalDeny: 'Deny',
  toolsTitle: 'Agent tools',
  languageTitle: 'Language',
  languageZh: '中文',
  languageEn: 'English',
  previewMode: 'Preview mode: Electron bridge not detected, chat is disabled.',
  dangerToolTip:
    'This tool modifies files or runs commands and is governed by the current permission level.',
  unknownError: 'Something went wrong'
}

const dictionaries: Record<Locale, Record<string, string>> = { zh, en }

export function translate(locale: Locale, key: string): string {
  return dictionaries[locale][key] ?? dictionaries.zh[key] ?? key
}

interface I18nValue {
  locale: Locale
  t: (key: string) => string
}

const I18nContext = createContext<I18nValue>({
  locale: 'zh',
  t: (key) => translate('zh', key)
})

export function I18nProvider({
  locale,
  children
}: {
  locale: Locale
  children: ReactNode
}): React.JSX.Element {
  const value = useMemo<I18nValue>(
    () => ({ locale, t: (key: string) => translate(locale, key) }),
    [locale]
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  return useContext(I18nContext)
}
