# rp-plus-plus API 文档

本文件描述 rp-plus-plus 对外可编程接口的完整契约：渲染进程可用的 `window.api` 桥接方法、底层 IPC 通道、Agent 事件流、工具（Tool）协议、模型供应商请求协议，以及共享数据类型。

> 所有接口定义以 `src/preload/index.ts`、`src/main/ipc.ts` 与 `src/shared/types.ts` 为准。修改接口时请同步更新本文档。

## 目录

1. [架构总览](#1-架构总览)
2. [渲染进程 API（`window.api`）](#2-渲染进程-apiwindowapi)
3. [IPC 通道参考](#3-ipc-通道参考)
4. [Agent 事件流](#4-agent-事件流)
5. [工具 API](#5-工具-api)
6. [权限门控](#6-权限门控)
7. [模型供应商协议](#7-模型供应商协议)
8. [配置与会话存储](#8-配置与会话存储)
9. [共享类型](#9-共享类型)
10. [限制与常量](#10-限制与常量)

---

## 1. 架构总览

```
renderer (React UI)
    │  window.api.*            ← contextBridge 暴露
preload (src/preload/index.ts)
    │  ipcRenderer.invoke / send / on
main (src/main/ipc.ts)
    ├── agent.ts        对话循环 + 权限门控
    ├── tools.ts        工具执行
    ├── search.ts       网页搜索（必应 / 百度 / DuckDuckGo）
    ├── providers/      各供应商请求实现
    ├── workspace.ts    文件 / 代码检索 / Git
    ├── config-store.ts 配置持久化
    ├── session-store.ts 会话持久化
    └── diff.ts         编辑差异计算
```

- 渲染进程与主进程通过 Electron IPC 通信；`preload` 在 `contextIsolation` 开启时把 `api` 与 `electron` 挂到 `window`。
- `window.api` 的 TypeScript 类型由 `RpApi` 接口描述（见 `src/preload/index.d.ts`）。
- 请求-响应类接口用 `ipcRenderer.invoke`（返回 `Promise`），通知类接口用 `ipcRenderer.send`，流式事件用 `ipcRenderer.on`。

---

## 2. 渲染进程 API（`window.api`）

### 2.1 配置

#### `getConfig(): Promise<AppConfig>`

读取并缓存当前应用配置。首次调用会从 `settings.json` 加载（见 [配置存储](#8-配置与会话存储)）。

#### `updateConfig(patch: Partial<AppConfig>): Promise<AppConfig>`

对配置做浅合并并立即持久化，返回更新后的完整配置。合并规则：

| 字段                  | 行为                                             |
| --------------------- | ------------------------------------------------ |
| `providers` / `todos` | 提供即整体替换                                   |
| `settings`            | 与现有 `settings` 浅合并                         |
| `workspace`           | 提供即切换工作区，并从新工作区重新读取会话       |
| `sessions`            | 提供即写入工作区会话目录                         |
| `activeSessionId`     | 提供即覆盖；若指向不存在的会话则回退到第一个会话 |

### 2.2 工作区

#### `pickWorkspace(): Promise<AppConfig>`

弹出目录选择框。用户取消时返回当前配置；选择后返回 `workspace` 已更新的配置。

#### `openWorkspace(target: OpenTarget): Promise<boolean>`

用外部程序打开当前工作区：

| target      | 行为                             |
| ----------- | -------------------------------- |
| `vscode`    | 通过 `vscode://file/...` 打开    |
| `jetbrains` | 通过 `idea://open?file=...` 打开 |
| `system`    | 用系统文件管理器打开目录         |

未设置工作区或打开失败时返回 `false`。

#### `listWorkspaceFiles(): Promise<string[]>`

递归列出工作区文件（POSIX 风格相对路径，已排序）。会跳过 `node_modules`、`.git`、`.rp`、`dist`、`out`、`build` 等目录。受文件数/深度上限约束（见 [限制与常量](#10-限制与常量)）。

#### `listSubAgents(): Promise<SubAgentInfo[]>`

返回内置子代理的定义（`id`、`name`、`description`、`tools`），供设置界面展示。子代理定义位于 `src/shared/config.ts` 的 `SUBAGENT_DEFINITIONS`。

#### `pickReferenceFiles(sessionId?: string): Promise<string[]>`

弹出多文件选择框，返回可引用的相对 POSIX 路径。工作区内的文件直接返回其相对路径；工作区外的文件会先复制到 `.rp/files/<sessionId>/`（同名同内容则复用），再返回复制后的相对路径。取消时返回空数组。

#### `readReferences(paths: string[], sessionId?: string): Promise<FileReference[]>`

读取引用文件内容，用于 `@path` 引用。单文件限 64 KB、总量限 256 KB，超限时 `truncated: true`。

- 工作区内路径按原样读取。
- 工作区外路径（绝对路径或 `..` 越界）会先复制到 `.rp/files/<sessionId>/` 再读取，返回的 `path` 为复制后的相对路径；无法访问时返回 `FileReference` 且 `content` 说明原因，不再静默跳过。

#### `searchCodebase(query: string): Promise<CodebaseResult>`

基于关键词的文件检索，用于 `@codebase` 上下文。

- 提取最多 8 个关键词（过滤停用词，支持中英文）。
- 按路径命中（权重 8）与内容命中打分，返回得分最高的最多 6 个文件（每个限 12 KB）。
- `outline` 为工作区文件列表前 160 项。

### 2.3 会话

#### `listSessions(): Promise<SessionList>`

从工作区会话目录读取会话，按 `updatedAt` 降序，`status` 统一置为 `idle`。`activeSessionId` 若无效则回退到第一个会话。

#### `clearSessions(): Promise<AppConfig>`

删除工作区会话目录并重建，同时清空配置中的 `sessions` 与 `activeSessionId`。

#### `exportSession(session: Session): Promise<SessionExportResult>`

弹出保存框，把会话以格式化 JSON 写入文件。取消返回 `{ canceled: true }`。

#### `importSession(): Promise<Session | null>`

弹出打开框并解析会话 JSON。文件无效或取消时返回 `null`；成功时补全缺失的 `id`/`title`/时间戳，`status` 置为 `idle`。

#### `compactSession(messages: ChatMessage[]): Promise<CompactResult>`

用当前激活的供应商/模型把对话压缩成摘要。仅取非 `system` 且有内容的最后 120,000 字符。未选择供应商或模型时返回 `{ ok: false, error }`。

### 2.4 Git

#### `listBranches(): Promise<GitBranches>`

返回当前分支与本地分支列表。工作区不存在或 Git 调用失败时返回 `{ current: '', branches: [] }`。

#### `switchBranch(branch: string): Promise<GitSwitchResult>`

切换到指定分支。分支不存在返回 `{ ok: false, error: 'Unknown branch' }`；`git checkout` 失败时返回其 `stderr`。

### 2.5 对话

#### `sendChat(id: string, messages: ChatMessage[]): Promise<void>`

以会话 ID `id` 启动一次 Agent 运行。Promise 在整轮运行（含工具循环）结束后才 resolve。运行期间通过 `onChatEvent` 推送事件。

#### `abortChat(id: string): void`

中止指定会话正在运行的任务（触发内部 `AbortController`）。

#### `respondApproval(requestId: string, allow: boolean): void`

回应一次审批请求。`requestId` 来自 `approval_request` 事件。

#### `onChatEvent(callback: (id: string, event: AgentEvent) => void): () => void`

订阅 Agent 事件流，返回取消订阅函数。事件定义见 [Agent 事件流](#4-agent-事件流)。

### 2.6 窗口控制

| 方法                                                              | 说明                                 |
| ----------------------------------------------------------------- | ------------------------------------ |
| `windowMinimize(): void`                                          | 最小化当前窗口                       |
| `windowToggleMaximize(): void`                                    | 最大化 / 还原切换                    |
| `windowClose(): void`                                             | 关闭当前窗口                         |
| `isWindowMaximized(): Promise<boolean>`                           | 查询当前是否最大化                   |
| `onWindowMaximized(cb: (maximized: boolean) => void): () => void` | 订阅最大化状态变化，返回取消订阅函数 |

---

## 3. IPC 通道参考

### 3.1 请求-响应（`ipcRenderer.invoke`）

| 通道                       | 参数                    | 返回                         |
| -------------------------- | ----------------------- | ---------------------------- |
| `config:get`               | —                       | `AppConfig`                  |
| `config:update`            | `Partial<AppConfig>`    | `AppConfig`                  |
| `workspace:pick`           | —                       | `AppConfig`                  |
| `workspace:open`           | `OpenTarget`            | `boolean`                    |
| `workspace:files`          | —                       | `string[]`                   |
| `subagents:list`           | —                       | `SubAgentInfo[]`             |
| `workspace:pickFiles`      | `sessionId?`            | `string[]`                   |
| `workspace:readReferences` | `paths[]`, `sessionId?` | `FileReference[]`            |
| `codebase:context`         | `string`                | `CodebaseResult`             |
| `sessions:list`            | —                       | `SessionList`                |
| `sessions:clear`           | —                       | `AppConfig`                  |
| `session:export`           | `Session`               | `SessionExportResult`        |
| `session:import`           | —                       | `Session \| null`            |
| `session:compact`          | `ChatMessage[]`         | `CompactResult`              |
| `git:branches`             | —                       | `GitBranches`                |
| `git:switch`               | `string`                | `GitSwitchResult`            |
| `window:isMaximized`       | —                       | `boolean`                    |
| `chat:send`                | `(id, ChatMessage[])`   | `void`（运行结束后 resolve） |

### 3.2 通知（`ipcRenderer.send`）

| 通道                    | 参数                 | 行为        |
| ----------------------- | -------------------- | ----------- |
| `window:minimize`       | —                    | 最小化      |
| `window:toggleMaximize` | —                    | 最大化/还原 |
| `window:close`          | —                    | 关闭        |
| `chat:abort`            | `id`                 | 中止 Agent  |
| `approval:respond`      | `(requestId, allow)` | 审批回执    |

### 3.3 主进程 → 渲染进程事件（`ipcRenderer.on`）

| 通道               | 载荷               | 说明               |
| ------------------ | ------------------ | ------------------ |
| `chat:event`       | `(id, AgentEvent)` | Agent 流式事件     |
| `window:maximized` | `boolean`          | 窗口最大化状态变化 |

> `window:maximized` 由主进程在 `maximize` / `unmaximize` 时主动推送。

---

## 4. Agent 事件流

`sendChat` 运行期间通过 `chat:event` 按时间顺序推送以下事件：

```ts
type AgentEvent =
  | { type: 'assistant_segment'; content: string }
  | { type: 'reasoning_segment'; content: string }
  | { type: 'tool_call_streaming' }
  | { type: 'tool_call'; calls: ToolCall[] }
  | { type: 'tool_start'; call: ToolCall }
  | { type: 'tool_end'; call: ToolCall; ok: boolean; output: string; diff?: FileDiff }
  | { type: 'approval_request'; requestId: string; call: ToolCall }
  | { type: 'subagent_start'; parentId: string; agent: string; description: string }
  | { type: 'subagent_event'; parentId: string; event: AgentEvent }
  | { type: 'error'; message: string }
  | { type: 'done' }
```

| 事件                  | 触发时机                                                                               |
| --------------------- | -------------------------------------------------------------------------------------- |
| `assistant_segment`   | 模型流式返回的一段正文（增量）                                                         |
| `reasoning_segment`   | 推理模型流式返回的一段思考内容（增量）                                                 |
| `tool_call_streaming` | 模型开始流式生成工具调用（用于显示“正在调用工具”动画）                                 |
| `tool_call`           | 本轮工具调用参数已确定，UI 可提前显示工具条目                                          |
| `tool_start`          | 开始执行某个工具调用                                                                   |
| `approval_request`    | `ask` 权限下危险工具需要用户审批；须用 `respondApproval` 回应                          |
| `tool_end`            | 工具执行完成（含被拒绝/失败），`diff` 仅对写/改文件有内容                              |
| `subagent_start`      | 子代理任务开始，`parentId` 为父级 `task` 调用 id                                       |
| `subagent_event`      | 子代理内部工具事件（`tool_start`/`tool_call`/`tool_end` 等），包裹在父级 `parentId` 下 |
| `error`               | 未选择供应商/模型、请求失败等错误（不包含用户主动中止）                                |
| `done`                | 本次运行结束，始终作为最后一个事件                                                     |

> 子代理内部的 `approval_request` 会直接以顶层事件推送（不包裹在 `subagent_event` 中），以便 UI 复用同一个审批条。

### 运行循环

1. 组装历史：`system`（由当前配置生成）+ 用户传入的非 `system` 消息。
2. 循环执行：流式调用供应商，边收边推送 `reasoning_segment` / `assistant_segment`（工具调用开始时推送 `tool_call_streaming`）→ 有工具调用时先推送 `tool_call`，再逐个 `tool_start` / 门控 / 执行 / `tool_end`，并把结果写回历史，进入下一轮。
3. 无工具调用时结束循环；`finally` 中必定推送 `done` 并清理控制器。
4. `abortChat` 触发 `AbortController`，审批等待中的请求会被自动拒绝，且不再推送 `error`。

---

## 5. 工具 API

工具定义位于 `src/shared/config.ts` 的 `TOOL_DEFINITIONS`，执行逻辑位于 `src/main/tools.ts`。所有路径参数相对工作区解析（绝对路径按原样使用）；工作区为空时回退到进程 cwd。

| 工具         | 危险 | 参数                                                                                             | 行为                                                                                                       |
| ------------ | ---- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `read`       | 否   | `path`（必填）、`offset`（1 起）、`limit`                                                        | 读取文件；文本按行切片并截断至 20,000 字符；png/jpg/jpeg/webp/gif（≤10MB）以多模态图片附加到会话供模型查看 |
| `skill`      | 否   | `id`（必填）                                                                                     | 按 OpenCode 技能 ID 加载 `SKILL.md` 正文（不含 frontmatter），并附带技能目录与最多 10 个支持文件路径       |
| `write`      | 是   | `path`、`content`（必填）                                                                        | 递归创建目录并覆盖写入；有变更时返回 `FileDiff`                                                            |
| `edit`       | 是   | `path`、`oldText`、`newText`（必填）、`replaceAll`                                               | 精确替换子串；`oldText` 不存在则失败；返回 `FileDiff`                                                      |
| `run`        | 是   | `command`（必填）、`cwd`、`timeoutMs`（默认 60000）                                              | 在工作区执行 shell 命令，合并 stdout/stderr；输出截断至 20,000 字符                                        |
| `todoCreate` | 否   | `content`（必填）                                                                                | 新建 `pending` 待办，返回其 JSON                                                                           |
| `todoList`   | 否   | —                                                                                                | 返回全部待办的格式化 JSON                                                                                  |
| `todoEdit`   | 否   | `id`（必填）、`content`、`status`                                                                | 按 id 更新待办；不存在则失败                                                                               |
| `webFetch`   | 否   | `url`（必填）                                                                                    | 抓取 URL 文本；`ok` 取决于响应状态                                                                         |
| `webSearch`  | 否   | `query`（必填）、`provider`（`bing`/`baidu`/`duckduckgo`，默认 `bing`）、`limit`（1-10，默认 5） | 网页搜索，返回带标题、链接与摘要的排序结果；无结果或请求失败返回 `ok: false`                               |
| `task`       | 否   | `agent`（必填）、`prompt`（必填）、`description`                                                 | 委派子代理：在隔离上下文运行子代理自己的工具循环，返回其最终报告；子代理可用工具见 `SUBAGENT_DEFINITIONS`  |

### 执行结果

工具执行统一返回内部结构（不直接暴露给渲染进程，经 `tool_end` 转述）：

```ts
interface ToolResult {
  ok: boolean
  output: string
  diff?: FileDiff
}
```

- 参数缺失、文件不存在、命令失败等都以 `ok: false` + 说明文本返回，不抛异常。
- `write` / `edit` 仅在 `additions + deletions > 0` 时附带 `diff`。
- `FileDiff` 由 `src/main/diff.ts` 生成：`status` 为 `A`（新建）或 `M`（修改），含 `additions`、`deletions` 与带 3 行上下文的 `hunks`。超大文件对会退化为整段删除 + 新增，避免 O(n·m) 爆炸。

### 参数格式

每个工具以 JSON Schema 描述参数（`ToolDefinition.parameters`），供应商请求时按各自协议转换（见下节）。

### 子代理（task 工具）

主代理通过 `task` 工具把子任务委派给子代理。子代理在隔离上下文中运行自己的工具循环，仅把最终报告作为 `task` 的工具结果返回主代理，因此中间过程（大量读取、探索）不会占用主代理的上下文。

- 定义位于 `src/shared/config.ts` 的 `SUBAGENT_DEFINITIONS`，内置：
  - `explore`：只读研究员（`read`、`todoList`、`webFetch`、`webSearch`、`skill`），用于定位代码、梳理调用关系、收集事实。
  - `general`：通用执行者（`SUBAGENT_TOOLS` 中的工具），用于自包含的多步骤子任务。
- 子代理的工具总是与 `settings.enabledTools` 求交集；`task` 本身不在子代理可用工具中，从而避免无限递归。
- 子代理内部的每一次工具调用都会重新经过权限门控（`src/main/gating.ts` 的 `gate`），`ask` 模式下的审批请求以顶层 `approval_request` 事件推送给 UI。
- 子代理的最终报告截断至 20,000 字符后作为 `task` 结果返回。

---

## 6. 权限门控

`settings.permission` 决定危险工具（`dangerous: true`）是否执行：

| 等级        | 危险工具                                        | 非危险工具 |
| ----------- | ----------------------------------------------- | ---------- |
| `read-only` | 直接拒绝，返回 `Permission denied: ...`         | 允许       |
| `ask`       | 推送 `approval_request`，等待 `respondApproval` | 允许       |
| `auto`      | 允许                                            | 允许       |
| `bypass`    | 允许                                            | 允许       |

此外：

- 未在 `settings.enabledTools` 中的工具直接拒绝（`Tool "x" is disabled in settings.`）。
- 未知工具名拒绝（`Unknown tool: x`）。
- 审批等待期间若运行被中止，视为拒绝（`The user denied this action.`）。

---

## 7. 模型供应商协议

### 7.1 统一入口

```ts
complete(args: CompleteArgs): Promise<ProviderResult>
```

按 `provider.kind` 分派到 `anthropic` / `openai` / `responses` 实现。错误以抛出异常形式上抛，由调用方转换为 `error` 事件或 `CompactResult.error`。

三者默认以 `stream: true` 发起请求并解析 SSE：正文、思考内容与工具调用参数分别通过 `onDelta({ content })`、`onDelta({ reasoning })`、`onDelta({ toolCall: true })` 增量回调；最终仍返回完整的 `ProviderResult` 供 Agent 写入历史。若服务端未返回 `text/event-stream`，则回退为一次性的 JSON 解析。

带 `images` 的用户消息会按协议序列化为图片内容：OpenAI Chat 使用 `image_url`（data URL），Anthropic 使用 base64 `image` 块，Responses 使用 `input_image`。`read` 工具读取图片后，Agent 会在工具结果之后追加一条带图片的用户消息再继续下一轮。

```ts
interface StreamDelta {
  content?: string
  reasoning?: string
  toolCall?: boolean
}

interface CompleteArgs {
  provider: Provider
  model: string
  messages: ChatMessage[]
  tools: ToolDefinition[]
  signal?: AbortSignal
  onDelta?: (delta: StreamDelta) => void
}

interface ProviderResult {
  content: string
  toolCalls: ToolCall[]
}
```

### 7.2 供应商 Kind

| kind        | 预设                              | 请求路径                                                   | 鉴权头                                        |
| ----------- | --------------------------------- | ---------------------------------------------------------- | --------------------------------------------- |
| `anthropic` | Anthropic                         | `baseUrl` 以 `/v1` 结尾则 `/messages`，否则 `/v1/messages` | `x-api-key` + `anthropic-version: 2023-06-01` |
| `openai`    | OpenAI Chat / DeepSeek / Moonshot | `{baseUrl}/chat/completions`                               | `Authorization: Bearer`                       |
| `responses` | OpenAI Responses                  | `{baseUrl}/responses`                                      | `Authorization: Bearer`                       |

### 7.3 消息映射

**Anthropic**

- `system` 消息合并为顶层 `system` 字符串。
- `assistant` 的文本与 `toolCalls` → `text` / `tool_use` 块。
- `tool` 消息 → `tool_result` 块（`tool_use_id`）。
- 工具 → `{ name, description, input_schema }`；`max_tokens` 固定 4096。
- 响应中 `content` 的 `text` / `tool_use` 块还原为 `content` 与 `toolCalls`。

**OpenAI Chat**

- `tool` 消息 → `{ role: 'tool', tool_call_id, content }`。
- `assistant` 的 `toolCalls` → `tool_calls[].function`，参数 JSON 字符串化。
- 工具 → `{ type: 'function', function: { name, description, parameters } }`，`tool_choice: 'auto'`。
- 响应取 `choices[0].message`；`tool_calls` 解析参数 JSON（失败则 `{}`）。

**OpenAI Responses**

- `tool` 消息 → `function_call_output`（`call_id`）。
- `assistant` 文本 → `{ role: 'assistant', content }`，其 `toolCalls` → `function_call`。
- 工具 → `{ type: 'function', name, description, parameters }`。
- 响应遍历 `output`：`message` 的 `output_text` 拼为文本，`function_call` 还原为工具调用。

### 7.4 供应商预设

`PROVIDER_PRESETS` 提供开箱即用配置（`id`、`name`、`kind`、`baseUrl`、`models`）：OpenAI、OpenAI (Responses)、Anthropic、DeepSeek、Moonshot AI。每个预设模型都带 `maxCtx`（上下文窗口）。

白名单内置 Provider 的 `models` 与 `maxCtx` 以 `PROVIDER_PRESETS` 为唯一来源：每次加载/更新时都会从预设重新派生，`settings.json` 中该 Provider 的 `models` 会被忽略并覆盖。因此修改 `config.ts` 的预设后，设置界面与模型列表会自动更新。`settings.json` 的 `models` 仅对非预设 Provider 生效（这些 Provider 会被白名单过滤）。

### 7.5 供应商白名单与自定义 Provider

应用仅允许两类 Provider，其余在加载时被过滤、请求时被 `complete()` 拒绝：

1. **白名单内置 Provider**：`kind` 与归一化后的 `baseUrl` 必须匹配某个 `PROVIDER_PRESETS` 项（`isBuiltinProvider`）。
2. **自定义 Provider**：`id === 'custom'`（`CUSTOM_PROVIDER_ID`），由 `settings.json` 的 `customApi` 或以下环境变量生成，`settings.json` 字段优先、环境变量补齐缺失值：

| 环境变量              | 说明                                 |
| --------------------- | ------------------------------------ |
| `CUSTOM_API_KEY`      | API Key                              |
| `CUSTOM_API_ENDPOINT` | Base URL                             |
| `CUSTOM_API_PROTOCOL` | `anthropic` / `openai` / `responses` |
| `CUSTOM_MODEL`        | 模型 ID                              |
| `CUSTOM_MAX_CTX`      | 上下文窗口，缺省 `128000`            |

自定义 Provider 在设置界面只读，且不会写回 `settings.json`（仅保留原始的 `customApi` 字段）。

### 7.6 Token 统计

Token 统计由 `src/shared/tokenizer.ts` 基于 `gpt-tokenizer` 完成，按模型自动选择编码（`resolveTokenizer`）：

| 条件                                     | 编码                                              |
| ---------------------------------------- | ------------------------------------------------- |
| `kind === 'anthropic'`                   | `cl100k_base`（近似，Anthropic 无公开 tokenizer） |
| 模型为 `gpt-3.5*`、`gpt-4`、`gpt-4-0*`   | `cl100k_base`                                     |
| 其它（OpenAI Chat / Responses / 自定义） | `o200k_base`                                      |

`countTokens(kind, model, text)` / `countMessageTokens(kind, model, messages)` 会按上述编码统计；编码异常时回退到 `ceil(length / 4)`。自动压缩阈值以「模型 `maxCtx` × `settings.autoCompactPercent`%」计算。

---

## 8. 配置与会话存储

### 8.1 应用配置 `settings.json`

- 路径：`process.cwd()/settings.json`。
- 首次加载时若不存在，会尝试迁移旧路径 `app.getPath('userData')/rp-config.json`。
- 持久化字段：`providers`（不含注入的自定义 Provider）、`customApi`（若存在）、`settings`、`workspace`、`todos`、`activeSessionId`。
- **`sessions` 不写入 `settings.json`**，会话独立存于工作区。
- 读取失败或文件损坏时回退到 `DEFAULT_CONFIG`。

### 8.2 会话存储

- 路径：`{workspace}/.rp/session/{id}.json`（工作区为空时用进程 cwd）。
- 目录会自动创建，并生成 `.gitignore`（忽略全部文件）。
- 读取时按 `updatedAt` 降序，跳过无法解析的 `*.json`。
- 写入 `sessions` 时会清理目录内不再引用的会话文件。

### 8.3 默认配置

```ts
const DEFAULT_CONFIG: AppConfig = {
  providers: [],
  customApi: null,
  settings: {
    locale: 'zh',
    permission: 'ask',
    enabledTools: [...TOOL_NAMES], // 全部工具
    activeProviderId: null,
    activeModel: null,
    autoCompact: false,
    autoCompactPercent: 80
  },
  todos: [],
  workspace: '',
  sessions: [],
  activeSessionId: null
}
```

### 8.4 系统提示

`buildSystemPrompt(config)` 把工作区、权限等级和可用工具注入系统提示，并约束工具使用策略（非必要不调用、避免重复读取、完成后停止调用等）。

---

## 9. 共享类型

以下类型出自 `src/shared/types.ts`。

### 基础枚举

```ts
type ProviderKind = 'anthropic' | 'openai' | 'responses'
type PermissionLevel = 'read-only' | 'ask' | 'auto' | 'bypass'
type Locale = 'zh' | 'en'
type ToolName =
  | 'read'
  | 'write'
  | 'edit'
  | 'run'
  | 'todoCreate'
  | 'todoList'
  | 'todoEdit'
  | 'webFetch'
  | 'webSearch'
  | 'skill'
  | 'task'
type SearchProvider = 'bing' | 'baidu' | 'duckduckgo'
type TodoStatus = 'pending' | 'in_progress' | 'completed'
type ToolRunStatus = 'running' | 'done' | 'failed'
type SessionStatus = 'idle' | 'running'
type OpenTarget = 'vscode' | 'jetbrains' | 'system'
type FileChangeStatus = 'A' | 'M' | 'D'
type DiffLineType = 'ctx' | 'add' | 'del'
```

### 供应商与设置

```ts
interface ProviderModel {
  name: string
  maxCtx: number
}

interface Provider {
  id: string
  name: string
  kind: ProviderKind
  baseUrl: string
  apiKey: string
  models: ProviderModel[]
}

interface CustomApiConfig {
  apiKey: string
  endpoint: string
  protocol: ProviderKind
  model: string
  maxCtx: number
}

interface Settings {
  locale: Locale
  permission: PermissionLevel
  enabledTools: ToolName[]
  activeProviderId: string | null
  activeModel: string | null
}
```

### 会话与消息

```ts
interface SessionMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  tools: ToolRun[]
  timeline?: MessageTimelineEntry[]
  diffs?: FileDiff[]
}

type MessageTimelineEntry =
  | { kind: 'text'; text: string }
  | { kind: 'reasoning'; text: string }
  | { kind: 'tool'; toolId: string }

interface ToolRun {
  id: string
  name: string
  args: string
  status: ToolRunStatus
  output?: string
  children?: ToolRun[] // sub-agent activity nested under a task tool
}

interface Session {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  status: SessionStatus
  messages: SessionMessage[]
}

interface SessionList {
  sessions: Session[]
  activeSessionId: string | null
}
```

### 对话与工具

```ts
type ChatRole = 'system' | 'user' | 'assistant' | 'tool'

interface ImageAttachment {
  mediaType: string
  data: string
  path?: string
}

interface ChatMessage {
  role: ChatRole
  content: string
  images?: ImageAttachment[]
  toolCalls?: ToolCall[]
  toolCallId?: string
  name?: string
}

interface ToolCall {
  id: string
  name: ToolName
  arguments: Record<string, unknown>
}

interface ToolDefinition {
  name: ToolName
  description: string
  parameters: Record<string, unknown> // JSON Schema
  dangerous: boolean
}

interface SubAgentInfo {
  id: string
  name: string
  description: string
  tools: ToolName[]
}

interface SubAgentDefinition extends SubAgentInfo {
  prompt: string // system prompt used for the sub-agent loop
}
```

### 差异

```ts
interface DiffLine {
  type: DiffLineType
  text: string
  left?: number // 旧文件行号
  right?: number // 新文件行号
}

interface DiffHunk {
  header: string // @@ -oldStart,oldCount +newStart,newCount @@
  lines: DiffLine[]
}

interface FileDiff {
  path: string
  status: FileChangeStatus
  additions: number
  deletions: number
  hunks: DiffHunk[]
}
```

### 其他结果类型

```ts
interface FileReference {
  path: string
  content: string
  truncated: boolean
}

interface CodebaseResult {
  keywords: string[]
  files: FileReference[]
  outline: string[]
}

interface GitBranches {
  current: string
  branches: string[]
}
interface GitSwitchResult {
  ok: boolean
  current?: string
  error?: string
}
interface CompactResult {
  ok: boolean
  summary?: string
  error?: string
}
interface SessionExportResult {
  canceled: boolean
  filePath?: string
}
```

---

## 10. 限制与常量

| 项                     | 值                      | 说明                                      |
| ---------------------- | ----------------------- | ----------------------------------------- |
| Agent 最大轮次         | 12                      | 单次运行的模型/工具循环上限               |
| 工具输出上限           | 20,000 字符             | `read` / `run` / `webFetch` / `webSearch` |
| 网页搜索超时           | 15,000 ms               | `webSearch`                               |
| 网页搜索条数           | 1-10（默认 5）          | `webSearch`                               |
| 命令默认超时           | 60,000 ms               | `run`                                     |
| 命令缓冲上限           | 10 MB                   | `run`                                     |
| 会话压缩输入上限       | 120,000 字符            | `session:compact`                         |
| 工作区文件上限         | 2,000 个 / 深度 12      | `workspace:files`                         |
| 引用读取上限           | 64 KB/文件、256 KB 总量 | `readReferences`                          |
| 代码检索扫描上限       | 1,500 文件 / 8 MB       | `searchCodebase`                          |
| 代码检索返回文件       | 6 个、每个 12 KB        | `searchCodebase`                          |
| 代码检索 outline       | 160 项                  | `searchCodebase`                          |
| Diff 上下文行数        | 3                       | `diff.ts`                                 |
| Diff DP 单元格上限     | 1,000,000               | 超过则退化为整段增删                      |
| Anthropic `max_tokens` | 4,096                   | Anthropic 请求                            |
| Provider 错误正文截断  | 500 字符                | 各供应商错误消息                          |
