import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AgentEvent,
  AppConfig,
  ChatMessage,
  CodebaseResult,
  FileReference,
  OpenTarget,
  Session,
  SessionMessage,
  ToolRun
} from '../../../../shared/types'
import { api, hasBridge } from '../../api'
import { I18nProvider, useI18n } from '../../i18n'
import ApprovalBar from './ApprovalBar'
import Composer from './Composer'
import Conversation from './Conversation'
import SettingsModal from './SettingsModal'
import Sidebar from './Sidebar'
import TitleBar from './TitleBar'
import TopBar from './TopBar'
import { countMessageTokens, countTokens } from '../../../../shared/tokenizer'
import type { ApprovalRequest, ComposerNotice, ModelOption } from './types'

let counter = 0
const nextId = (prefix: string): string => `${prefix}-${Date.now()}-${counter++}`

function updateToolTree(
  tools: ToolRun[],
  id: string,
  updater: (tool: ToolRun) => ToolRun
): ToolRun[] {
  return tools.map((tool) => {
    if (tool.id === id) return updater(tool)
    if (tool.children && tool.children.length > 0) {
      return { ...tool, children: updateToolTree(tool.children, id, updater) }
    }
    return tool
  })
}

function applySubAgentEvent(tools: ToolRun[], parentId: string, event: AgentEvent): ToolRun[] {
  return updateToolTree(tools, parentId, (parent) => {
    if (event.type === 'tool_start' || event.type === 'tool_call') {
      const calls = event.type === 'tool_start' ? [event.call] : event.calls
      const children = [...(parent.children ?? [])]
      for (const call of calls) {
        if (children.some((child) => child.id === call.id)) continue
        children.push({
          id: call.id,
          name: call.name,
          args: JSON.stringify(call.arguments),
          status: 'running'
        })
      }
      return { ...parent, children }
    }
    if (event.type === 'tool_end') {
      const children = updateToolTree(parent.children ?? [], event.call.id, (tool) => ({
        ...tool,
        status: event.ok ? ('done' as const) : ('failed' as const),
        output: event.output
      }))
      return { ...parent, children }
    }
    return parent
  })
}

function withLastAssistant(
  session: Session,
  updater: (message: SessionMessage) => SessionMessage
): Session {
  let index = -1
  for (let i = session.messages.length - 1; i >= 0; i -= 1) {
    if (session.messages[i].role === 'assistant') {
      index = i
      break
    }
  }
  if (index === -1) return session
  return {
    ...session,
    updatedAt: Date.now(),
    messages: session.messages.map((message, i) => (i === index ? updater(message) : message))
  }
}

function extractReferences(text: string): string[] {
  const refs = new Set<string>()
  for (const match of text.matchAll(/(?:^|\s)@([^\s@]+)/g)) {
    const path = match[1].replace(/[),.;:，。！？、]+$/g, '')
    if (path) refs.add(path)
  }
  return [...refs]
}

function withReferences(text: string, refs: FileReference[]): string {
  if (refs.length === 0) return text
  const blocks = refs
    .map(
      (ref) =>
        `<file path="${ref.path}">\n${ref.content}${ref.truncated ? '\n[truncated]' : ''}\n</file>`
    )
    .join('\n')
  return `${text}\n\n<referenced_files>\n${blocks}\n</referenced_files>`
}

function withCodebase(text: string, result: CodebaseResult): string {
  const lines = ['<codebase_context>']
  if (result.keywords.length > 0) {
    lines.push(`<keywords>${result.keywords.join(', ')}</keywords>`)
  }
  if (result.files.length > 0) {
    lines.push('<files>')
    for (const file of result.files) {
      lines.push(`<file path="${file.path}">`)
      lines.push(`${file.content}${file.truncated ? '\n[truncated]' : ''}`)
      lines.push('</file>')
    }
    lines.push('</files>')
  } else {
    lines.push('<note>No files matched the query; use the workspace file list below.</note>')
  }
  if (result.outline.length > 0) {
    lines.push('<workspace_files>')
    lines.push(...result.outline)
    lines.push('</workspace_files>')
  }
  lines.push('</codebase_context>')
  return `${text}\n\n${lines.join('\n')}`
}

function Workbench({
  config,
  setConfig
}: {
  config: AppConfig
  setConfig: (config: AppConfig) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const initialSessions = config.sessions ?? []
  const [sessions, setSessions] = useState<Session[]>(initialSessions)
  const [activeId, setActiveId] = useState<string | null>(
    config.activeSessionId ?? initialSessions[0]?.id ?? null
  )
  const [streaming, setStreaming] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [approval, setApproval] = useState<ApprovalRequest | null>(null)
  const [files, setFiles] = useState<string[]>([])
  const [branches, setBranches] = useState<string[]>([])
  const [branch, setBranch] = useState('')
  const [compacting, setCompacting] = useState(false)
  const [toolCalling, setToolCalling] = useState(false)
  const [notice, setNotice] = useState<ComposerNotice | null>(null)

  const sessionsRef = useRef(sessions)
  const activeIdRef = useRef(activeId)
  const approvalRef = useRef<ApprovalRequest | null>(approval)
  const activeRequest = useRef<string | null>(null)
  const requestSessionId = useRef<string | null>(null)
  sessionsRef.current = sessions
  activeIdRef.current = activeId
  approvalRef.current = approval

  const commit = useCallback((next: Session[]): void => {
    sessionsRef.current = next
    setSessions(next)
  }, [])

  const activate = useCallback((id: string | null): void => {
    activeIdRef.current = id
    setActiveId(id)
  }, [])

  const persist = useCallback(
    async (patch: Partial<AppConfig>): Promise<void> => {
      const next = await api.updateConfig(patch)
      setConfig(next)
    },
    [setConfig]
  )

  const updateSession = useCallback(
    (id: string, updater: (session: Session) => Session): Session[] => {
      const next = sessionsRef.current.map((session) =>
        session.id === id ? updater(session) : session
      )
      commit(next)
      return next
    },
    [commit]
  )

  useEffect(() => {
    return api.onChatEvent((id, event) => {
      if (id !== activeRequest.current) return
      const sessionId = requestSessionId.current
      if (!sessionId) return

      if (event.type === 'tool_start') {
        const call = event.call
        setToolCalling(false)
        updateSession(sessionId, (session) =>
          withLastAssistant(session, (message) => {
            if (message.tools.some((tool) => tool.id === call.id)) return message
            return {
              ...message,
              tools: [
                ...message.tools,
                {
                  id: call.id,
                  name: call.name,
                  args: JSON.stringify(call.arguments),
                  status: 'running'
                }
              ],
              timeline: [...(message.timeline ?? []), { kind: 'tool' as const, toolId: call.id }]
            }
          })
        )
      } else if (event.type === 'tool_call') {
        const calls = event.calls
        setToolCalling(false)
        updateSession(sessionId, (session) =>
          withLastAssistant(session, (message) => {
            const tools = [...message.tools]
            const timeline = [...(message.timeline ?? [])]
            for (const call of calls) {
              if (tools.some((tool) => tool.id === call.id)) continue
              tools.push({
                id: call.id,
                name: call.name,
                args: JSON.stringify(call.arguments),
                status: 'running'
              })
              timeline.push({ kind: 'tool' as const, toolId: call.id })
            }
            return { ...message, tools, timeline }
          })
        )
      } else if (event.type === 'tool_call_streaming') {
        setToolCalling(true)
      } else if (event.type === 'tool_end') {
        const call = event.call
        const diff = event.diff
        updateSession(sessionId, (session) =>
          withLastAssistant(session, (message) => {
            const tools = updateToolTree(message.tools, call.id, (tool) => ({
              ...tool,
              status: event.ok ? ('done' as const) : ('failed' as const),
              output: event.output
            }))
            if (!diff) return { ...message, tools }
            const diffs = (message.diffs ?? []).filter((item) => item.path !== diff.path)
            return { ...message, tools, diffs: [...diffs, diff] }
          })
        )
      } else if (event.type === 'subagent_event') {
        const parentId = event.parentId
        const inner = event.event
        if (
          inner.type !== 'tool_start' &&
          inner.type !== 'tool_call' &&
          inner.type !== 'tool_end'
        ) {
          return
        }
        updateSession(sessionId, (session) =>
          withLastAssistant(session, (message) => ({
            ...message,
            tools: applySubAgentEvent(message.tools, parentId, inner)
          }))
        )
      } else if (event.type === 'approval_request') {
        setApproval({ requestId: event.requestId, call: event.call })
      } else if (event.type === 'assistant_segment') {
        const text = event.content
        updateSession(sessionId, (session) =>
          withLastAssistant(session, (message) => {
            const timeline = [...(message.timeline ?? [])]
            const last = timeline[timeline.length - 1]
            if (last && last.kind === 'text') {
              timeline[timeline.length - 1] = { kind: 'text', text: last.text + text }
            } else {
              timeline.push({ kind: 'text', text })
            }
            return { ...message, content: message.content + text, timeline }
          })
        )
      } else if (event.type === 'reasoning_segment') {
        const text = event.content
        updateSession(sessionId, (session) =>
          withLastAssistant(session, (message) => {
            const timeline = [...(message.timeline ?? [])]
            const last = timeline[timeline.length - 1]
            if (last && last.kind === 'reasoning') {
              timeline[timeline.length - 1] = { kind: 'reasoning', text: last.text + text }
            } else {
              timeline.push({ kind: 'reasoning', text })
            }
            return { ...message, timeline }
          })
        )
      } else if (event.type === 'error') {
        const text = `⚠️ ${event.message}`
        updateSession(sessionId, (session) =>
          withLastAssistant(session, (message) => ({
            ...message,
            content: message.content ? `${message.content}\n\n${text}` : text,
            timeline: [...(message.timeline ?? []), { kind: 'text' as const, text }]
          }))
        )
      } else if (event.type === 'done') {
        const next = updateSession(sessionId, (session) => ({
          ...session,
          status: 'idle',
          updatedAt: Date.now()
        }))
        void persist({ sessions: next, activeSessionId: activeIdRef.current })
        setApproval(null)
        setStreaming(false)
        setToolCalling(false)
        activeRequest.current = null
        requestSessionId.current = null
      }
    })
  }, [updateSession, persist])

  useEffect(() => {
    let alive = true
    setNotice(null)
    void api.listWorkspaceFiles().then((list) => {
      if (alive) setFiles(list)
    })
    void api.listBranches().then((info) => {
      if (!alive) return
      setBranches(info.branches)
      setBranch(info.current)
    })
    return () => {
      alive = false
    }
  }, [config.workspace])

  const compactSessionNow = useCallback(
    async (session: Session, auto: boolean): Promise<boolean> => {
      if (compacting || streaming || session.messages.length === 0) return false

      const history: ChatMessage[] = session.messages
        .filter((message) => message.content.trim().length > 0)
        .map((message) => ({ role: message.role, content: message.content }))

      setCompacting(true)
      setNotice({ text: auto ? t('autoCompacting') : t('compacting') })
      try {
        const result = await api.compactSession(history)
        if (!result.ok) {
          setNotice({ text: `${t('compactFailed')}: ${result.error ?? ''}`.trim(), error: true })
          return false
        }
        if (!result.summary) {
          setNotice({ text: t('compactEmpty') })
          return false
        }

        const summary: SessionMessage = {
          id: nextId('a'),
          role: 'assistant',
          content: `${t('compactSummaryTitle')}\n\n${result.summary}`,
          tools: []
        }
        const nextSession: Session = {
          ...session,
          messages: [summary],
          updatedAt: Date.now(),
          status: 'idle'
        }
        const next = sessionsRef.current.map((item) =>
          item.id === nextSession.id ? nextSession : item
        )
        commit(next)
        void persist({ sessions: next, activeSessionId: activeIdRef.current })
        setNotice(auto ? null : { text: t('compactDone') })
        return true
      } finally {
        setCompacting(false)
      }
    },
    [compacting, streaming, commit, persist, t]
  )

  const compactSession = useCallback(async (): Promise<void> => {
    const session = sessionsRef.current.find((item) => item.id === activeIdRef.current)
    if (!session || session.messages.length === 0) {
      setNotice({ text: t('compactEmpty') })
      return
    }
    await compactSessionNow(session, false)
  }, [compactSessionNow, t])

  const send = useCallback(
    async (text: string): Promise<void> => {
      const trimmed = text.trim()
      if (!trimmed || streaming || compacting) return

      setNotice(null)
      setApproval(null)
      let session = sessionsRef.current.find((item) => item.id === activeIdRef.current)
      if (!session) {
        session = {
          id: nextId('s'),
          title: trimmed.slice(0, 60),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          status: 'idle',
          messages: []
        }
        commit([session, ...sessionsRef.current])
        activate(session.id)
      }

      const wantsCodebase = /(^|\s)@codebase\b/.test(trimmed)
      const referencePaths = extractReferences(trimmed).filter((path) => path !== 'codebase')
      const currentSessionId = session.id
      const [references, codebase] = await Promise.all([
        referencePaths.length > 0
          ? api.readReferences(referencePaths, currentSessionId)
          : Promise.resolve<FileReference[]>([]),
        wantsCodebase ? api.searchCodebase(trimmed) : Promise.resolve<CodebaseResult | null>(null)
      ])

      const activeProvider = config.providers.find(
        (provider) => provider.id === config.settings.activeProviderId
      )
      const activeModel = config.settings.activeModel
      const activeMaxCtx = activeProvider?.models.find(
        (model) => model.name === activeModel
      )?.maxCtx
      let shouldCompact = false
      if (
        config.settings.autoCompact &&
        activeProvider &&
        activeModel &&
        activeMaxCtx &&
        session.messages.length > 1
      ) {
        const compactPercent = Math.min(100, Math.max(1, config.settings.autoCompactPercent))
        const compactLimit = Math.floor((activeMaxCtx * compactPercent) / 100)
        const historyTokens = await countMessageTokens(
          activeProvider.kind,
          activeModel,
          session.messages
        )
        const promptTokens = await countTokens(activeProvider.kind, activeModel, trimmed)
        shouldCompact = historyTokens + promptTokens + 1000 >= compactLimit
      }

      if (shouldCompact) {
        const sessionId = session.id
        await compactSessionNow(session, true)
        session = sessionsRef.current.find((item) => item.id === sessionId) ?? session
      }

      const history: ChatMessage[] = session.messages
        .filter((message) => message.content.trim().length > 0)
        .map((message) => ({ role: message.role, content: message.content }))
      let prompt = withReferences(trimmed, references)
      if (codebase) prompt = withCodebase(prompt, codebase)
      history.push({ role: 'user', content: prompt })

      const userMessage: SessionMessage = {
        id: nextId('u'),
        role: 'user',
        content: trimmed,
        tools: []
      }
      const assistantMessage: SessionMessage = {
        id: nextId('a'),
        role: 'assistant',
        content: '',
        tools: [],
        timeline: [],
        diffs: []
      }
      const nextSession: Session = {
        ...session,
        title: session.messages.length === 0 ? trimmed.slice(0, 60) : session.title,
        status: 'running',
        updatedAt: Date.now(),
        messages: [...session.messages, userMessage, assistantMessage]
      }
      const next = sessionsRef.current.map((item) =>
        item.id === nextSession.id ? nextSession : item
      )
      commit(next)
      activate(nextSession.id)
      void persist({ sessions: next, activeSessionId: nextSession.id })

      const requestId = nextId('req')
      activeRequest.current = requestId
      requestSessionId.current = nextSession.id
      setStreaming(true)
      setToolCalling(false)
      try {
        await api.sendChat(requestId, history)
      } catch (error) {
        const failed = updateSession(nextSession.id, (item) =>
          withLastAssistant({ ...item, status: 'idle' }, (message) => ({
            ...message,
            content: `⚠️ ${error instanceof Error ? error.message : String(error)}`
          }))
        )
        void persist({ sessions: failed, activeSessionId: activeIdRef.current })
        setApproval(null)
        setStreaming(false)
        activeRequest.current = null
        requestSessionId.current = null
      }
    },
    [
      streaming,
      compacting,
      commit,
      activate,
      updateSession,
      persist,
      compactSessionNow,
      config.settings.autoCompact,
      config.settings.autoCompactPercent,
      config.settings.activeProviderId,
      config.settings.activeModel,
      config.providers
    ]
  )

  const respondApproval = useCallback((allow: boolean): void => {
    const current = approvalRef.current
    if (current) api.respondApproval(current.requestId, allow)
    approvalRef.current = null
    setApproval(null)
  }, [])

  const stop = useCallback((): void => {
    if (activeRequest.current) api.abortChat(activeRequest.current)
    setApproval(null)
  }, [])

  const selectSession = useCallback(
    (id: string): void => {
      if (id === activeIdRef.current) return
      activate(id)
      void persist({ activeSessionId: id })
    },
    [activate, persist]
  )

  const newTask = useCallback((): void => {
    if (streaming) return
    const session: Session = {
      id: nextId('s'),
      title: t('untitledTask'),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: 'idle',
      messages: []
    }
    const next = [session, ...sessionsRef.current]
    commit(next)
    activate(session.id)
    void persist({ sessions: next, activeSessionId: session.id })
  }, [streaming, commit, activate, persist, t])

  const deleteTask = useCallback(
    (id: string): void => {
      if (id === requestSessionId.current && activeRequest.current) {
        api.abortChat(activeRequest.current)
      }
      const next = sessionsRef.current.filter((session) => session.id !== id)
      commit(next)
      let nextActive = activeIdRef.current
      if (nextActive === id) nextActive = next[0]?.id ?? null
      activate(nextActive)
      void persist({ sessions: next, activeSessionId: nextActive })
    },
    [commit, activate, persist]
  )

  const models: ModelOption[] = config.providers.flatMap((provider) =>
    provider.models.map((model) => ({
      providerId: provider.id,
      providerName: provider.name,
      model: model.name,
      maxCtx: model.maxCtx
    }))
  )
  const canSend = models.length > 0 && hasBridge

  const selectModel = useCallback(
    (providerId: string, model: string): void => {
      void persist({
        settings: { ...config.settings, activeProviderId: providerId, activeModel: model }
      })
    },
    [config.settings, persist]
  )

  const saveSettings = useCallback(
    (patch: Partial<AppConfig>): void => {
      void persist(patch)
      setSettingsOpen(false)
    },
    [persist]
  )

  const pickWorkspace = useCallback(async (): Promise<void> => {
    const next = await api.pickWorkspace()
    setConfig(next)
    const list = await api.listSessions()
    commit(list.sessions)
    activate(list.activeSessionId)
  }, [setConfig, commit, activate])

  const clearSessionCache = useCallback(async (): Promise<void> => {
    const next = await api.clearSessions()
    setConfig(next)
    commit([])
    activate(null)
  }, [setConfig, commit, activate])

  const exportSession = useCallback(async (): Promise<void> => {
    const session = sessionsRef.current.find((item) => item.id === activeIdRef.current)
    if (!session) return
    await api.exportSession(session)
  }, [])

  const importSession = useCallback(async (): Promise<void> => {
    const imported = await api.importSession()
    if (!imported) return
    const session = sessionsRef.current.some((item) => item.id === imported.id)
      ? { ...imported, id: nextId('s') }
      : imported
    const next = [session, ...sessionsRef.current]
    commit(next)
    activate(session.id)
    void persist({ sessions: next, activeSessionId: session.id })
  }, [commit, activate, persist])

  const openWorkspace = useCallback((target: OpenTarget): void => {
    void api.openWorkspace(target)
  }, [])

  const selectBranch = useCallback(
    async (next: string): Promise<void> => {
      if (!next || next === branch) return
      const result = await api.switchBranch(next)
      if (!result.ok) {
        setNotice({ text: `${t('branchSwitchFailed')}: ${result.error ?? ''}`.trim(), error: true })
        return
      }
      setBranch(result.current ?? next)
      setNotice(null)
      setFiles(await api.listWorkspaceFiles())
    },
    [branch, t]
  )

  const clearSession = useCallback((): void => {
    if (streaming) return
    const session = sessionsRef.current.find((item) => item.id === activeIdRef.current)
    if (!session || session.messages.length === 0) return

    const nextSession: Session = {
      ...session,
      messages: [],
      updatedAt: Date.now(),
      status: 'idle'
    }
    const next = sessionsRef.current.map((item) =>
      item.id === nextSession.id ? nextSession : item
    )
    commit(next)
    void persist({ sessions: next, activeSessionId: nextSession.id })
    setNotice({ text: t('clearDone') })
  }, [streaming, commit, persist, t])

  const runCommand = useCallback(
    (raw: string): void => {
      if (compacting) return
      const name = raw.trim().replace(/^\//, '').split(/\s+/)[0]?.toLowerCase() ?? ''
      if (name === 'compact') {
        void compactSession()
        return
      }
      if (name === 'clear') {
        clearSession()
        return
      }
      if (name === 'new') {
        newTask()
        return
      }
      setNotice({ text: `${t('unknownCommand')}: /${name}`.trim(), error: true })
    },
    [compacting, compactSession, clearSession, newTask, t]
  )

  const activeSession = sessions.find((session) => session.id === activeId) ?? null
  const messages = activeSession?.messages ?? []
  const title = activeSession?.title ?? t('untitledTask')

  return (
    <div className="rp-window">
      <TitleBar />
      <div className="rp-app">
        <Sidebar
          sessions={sessions}
          activeSessionId={activeId}
          todos={config.todos}
          onSelect={selectSession}
          onNewTask={newTask}
          onDeleteTask={deleteTask}
          onOpenSettings={() => setSettingsOpen(true)}
          onPickWorkspace={pickWorkspace}
        />
        <main className="rp-main">
          <TopBar
            title={title}
            busy={streaming}
            workspace={config.workspace}
            branch={branch}
            canExport={Boolean(activeSession)}
            onPickWorkspace={pickWorkspace}
            onExport={() => {
              void exportSession()
            }}
            onImport={() => {
              void importSession()
            }}
            onOpenWith={openWorkspace}
          />
          <Conversation
            messages={messages}
            streaming={streaming}
            toolCalling={toolCalling}
            model={config.settings.activeModel}
          />
          <ApprovalBar
            approval={approval}
            onAllow={() => respondApproval(true)}
            onDeny={() => respondApproval(false)}
          />
          <Composer
            streaming={streaming}
            canSend={canSend && !compacting}
            models={models}
            activeProviderId={config.settings.activeProviderId}
            activeModel={config.settings.activeModel}
            permission={config.settings.permission}
            branch={branch}
            branches={branches}
            notice={notice}
            files={files}
            sessionId={activeId}
            onSend={send}
            onStop={stop}
            onSelectModel={selectModel}
            onSelectBranch={(next) => {
              void selectBranch(next)
            }}
            onCommand={runCommand}
            onSelectPermission={(permission) => {
              void persist({ settings: { ...config.settings, permission } })
            }}
          />
        </main>
        {settingsOpen && (
          <SettingsModal
            config={config}
            onClose={() => setSettingsOpen(false)}
            onSave={saveSettings}
            onClearSessions={() => {
              void clearSessionCache()
            }}
          />
        )}
      </div>
    </div>
  )
}

function RpWorkbench(): React.JSX.Element {
  const [config, setConfig] = useState<AppConfig | null>(null)

  useEffect(() => {
    void api.getConfig().then(setConfig)
  }, [])

  if (!config) return <div className="rp-loading">…</div>

  return (
    <I18nProvider locale={config.settings.locale}>
      <Workbench config={config} setConfig={setConfig} />
    </I18nProvider>
  )
}

export default RpWorkbench
