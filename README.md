# Rp++

<div style="text-align: center;">
    <!--Badges-->
    <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white&style=for-the-badge" alt="TypeScript">
    <img src="https://img.shields.io/badge/Electron-black?logo=electron&logoColor=white&style=for-the-badge" alt="Electron">
    <img src="https://img.shields.io/badge/React.js-61DAFB?logo=react&logoColor=black&style=for-the-badge" alt="React.js">
    <img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white&style=for-the-badge" alt="Vite">
    </br>
    <a href="https://github.com/chengzi404-hash/rp-plus-plus/actions/workflows/ci.yml"><img src="https://github.com/chengzi404-hash/rp-plus-plus/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
    <a href="https://github.com/chengzi404-hash/rp-plus-plus/releases"><img src="https://img.shields.io/github/v/release/chengzi404-hash/rp-plus-plus?style=flat-square" alt="Release"></a>
    </br>
</div>

<div style="text-align: center;">
    <!--Description-->
    </br>
    <i>
    一个基于 Electron + React + TypeScript 的本地桌面 AI 编程助手。在选定的工作区中与多模型对话，通过工具调用读写文件、执行命令、管理待办，并支持文件引用、代码库检索与本地文档解析。
    </i>
</div>

<div style="text-align: center;">
    </br>
    <img src="docs/promo/rp-hero.png" alt="Rp++ 界面预览" width="100%">
</div>

## 功能特性

- **受限供应商**：仅允许使用白名单内置 Provider（OpenAI Chat、OpenAI Responses、Anthropic、DeepSeek、Moonshot），并可通过环境变量或 `settings.json` 配置一个自定义 Provider 作为兜底；Provider 定义在界面中只读，不可随意新增或修改。
- **模型上下文**：每个模型都带有 `maxCtx`（上下文窗口），自动压缩阈值会按当前模型的 `maxCtx` 收窄。
- **流式输出**：供应商以 SSE 流式返回，实时增量显示正文；推理模型的「深度思考」内容与工具调用一样按时间顺序穿插在正文之间，并以动画提示「正在思考」与「正在调用工具」。
- **Agent 工具**：`read`、`write`、`edit`、`run`、`todoCreate`、`todoList`、`todoEdit`、`webFetch`、`webSearch`、`skill`、`task`。`read` 读取 png/jpg/jpeg/webp/gif 时会直接把图片作为多模态内容加入上下文，无需单独工具。`webSearch` 支持必应（默认）、百度与 DuckDuckGo 三个搜索源。
- **子代理（Sub-agents）**：主代理可通过 `task` 工具把自包含的子任务委派给子代理（内置 `explore` 只读研究员与 `general` 通用执行者）。子代理在隔离上下文中运行自己的工具循环，仅把最终报告返回主代理，中间过程不占用主代理上下文；子代理内部的工具调用同样受当前权限等级门控，其活动以嵌套条目显示在 `task` 行下。
- **技能（Skills）**：兼容 OpenCode 技能格式，自动从工作区与用户主目录下的 `.opencode/skills`、`.claude/skills`、`.agents/skills` 发现技能。系统提示只保留每个技能的 ID、名称与触发描述，Agent 在任务匹配时通过 `skill` 工具动态加载完整指令。
- **权限控制**：`只读`、`询问`、`自动`、`绕过` 四档权限。危险操作在 `询问` 模式下通过输入框上方的审批条确认，而非系统弹窗。
- **工作区与会话**：选择本地目录作为工作区；会话按工作区隔离保存，可新建、切换、删除，并支持 JSON 导入/导出。
- **文件引用**：输入 `@` 可搜索工作区文件，或通过引用按钮选择文件；发送时自动附带文件内容。
- **代码库检索**：`@codebase` 会按关键词检索工作区并注入相关文件与文件列表。
- **本地文档解析**：引用 PDF、Word、PowerPoint、Excel 时自动提取文本，无需上传到外部服务。
- **斜杠命令**：`/compact` 压缩会话上下文，`/clear` 清空当前会话消息，`/new` 新建会话。
- **自动压缩**：在设置中启用后，发送前若按当前模型 tokenizer 统计的 Token 超过模型上下文窗口的设定百分比，会先自动压缩历史再发送。
- **Git 与打开方式**：输入区可切换 Git 分支；菜单支持用 VS Code、JetBrains 或系统默认方式打开工作区。
- **界面**：Markdown + GFM + KaTeX 渲染、diff 汇总、Font Awesome 图标、中英双语、无边框自定义标题栏。

## 技术栈

- [Electron](https://www.electronjs.org/) 44 + [electron-vite](https://electron-vite.org/) 6
- [React 19](https://react.dev/) + TypeScript + Vite 8
- [react-markdown](https://github.com/remarkjs/react-markdown) / remark-gfm / remark-math / rehype-katex
- [YAML](https://eemeli.org/yaml/) 管理界面翻译（`zh.yaml` / `en.yaml`）
- 文档解析：[unpdf](https://github.com/unjs/unpdf)（PDF）、[mammoth](https://github.com/mwilliamson/mammoth.js)（DOCX）、[word-extractor](https://www.npmjs.com/package/word-extractor)（DOC）、[xlsx](https://www.npmjs.com/package/xlsx)（Excel）、[fflate](https://github.com/101arrowz/fflate)（PPTX）
- [electron-builder](https://www.electron.build/) 打包分发，ESLint + Prettier 代码规范

## 项目结构

```
src/
├── main/                     # 主进程
│   ├── index.ts              # 应用入口、无边框窗口
│   ├── ipc.ts                # IPC：配置、会话、对话、工作区、Git、窗口控制
│   ├── agent.ts              # Agent 对话循环、子代理委派与工具循环
│   ├── gating.ts             # 工具权限门控与审批
│   ├── tools.ts              # 工具实现
│   ├── search.ts             # 网页搜索（必应 / 百度 / DuckDuckGo）
│   ├── prompt.ts             # 系统提示词（含技能触发描述）
│   ├── skills.ts             # OpenCode 兼容技能发现与加载
│   ├── workspace.ts          # 工作区文件、引用读取、Git 分支、@codebase 检索
│   ├── documents.ts          # PDF / Word / PPTX / Excel 文本提取
│   ├── diff.ts               # 行级 diff
│   ├── config-store.ts       # settings.json 读写与旧配置迁移
│   ├── session-store.ts      # 工作区 .rp/session 读写
│   └── providers/            # Anthropic / OpenAI Chat / OpenAI Responses 适配
├── preload/                  # contextBridge 安全 API
├── renderer/src/
│   ├── components/rp/        # 工作台、标题栏、侧栏、输入框、设置、diff 等
│   ├── i18n/                 # zh.yaml / en.yaml
│   └── assets/               # rp.css + logic/ 下按功能拆分的样式
└── shared/                   # 类型、工具定义与默认配置
```

## 开发环境

- Node.js **22+**（推荐 24 LTS）
- npm
- 推荐 VSCode + ESLint + Prettier 插件

## 快速开始

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 类型检查 / ESLint / 格式化
npm run typecheck
npm run lint
npm run format
```

### 打包

```bash
npm run build        # 类型检查 + 构建到 out/
npm run build:win    # Windows NSIS 安装包
npm run build:mac    # macOS（dmg + zip）
npm run build:linux  # Linux（AppImage + deb）

# 生产构建（类型检查 + 构建 + 打包）
npm run prod         # 等同于 prod:win
npm run prod:win     # Windows NSIS 安装包
npm run prod:mac     # macOS（dmg + zip）
npm run prod:linux   # Linux（AppImage + deb）
```

> 跨平台说明：安装包需在对应系统上构建。Windows 只能产出 NSIS，macOS 的 `dmg` 只能在 macOS 上打包，Linux 的 `AppImage` / `deb` 建议在 Linux 上构建。

## 使用说明

1. 在设置中从内置预设添加 Provider 并填写 API Key（协议、Base URL、模型与 `maxCtx` 固定不可改）；也可通过 `settings.json` 或自定义 Provider 的环境变量 / `customApi` 字段配置。然后在输入框下方选择模型。
2. 在顶栏或侧边栏选择工作区目录；文件与命令工具默认在该目录执行。
3. 在输入框中描述任务，可按需切换：
   - **权限**：只读 / 询问 / 自动 / 绕过。
   - **分支**：从下拉列表切换 Git 分支。
   - **模型**：选择已配置的模型。
4. 输入 `@` 引用文件，输入 `@codebase` 检索整个代码库；也可以点击引用按钮选择文件。
5. 输入 `/` 查看命令：`/compact`、`/clear`、`/new`。
6. 通过顶栏「导出会话」保存当前会话，或在 `···` 菜单中导入会话、选择打开方式。

### 自动压缩

设置中的「自动压缩」默认关闭。启用后可设置触发百分比（占模型上下文窗口，默认 `80%`）：

- 每次发送前，自动按当前模型对应的 tokenizer 统计 Token（OpenAI / Responses 使用 `o200k_base`，Anthropic 使用 `cl100k_base` 近似），并计入固定开销。
- 当 Token 数达到「当前模型 `maxCtx` × 百分比」且会话至少有一轮对话时，会先调用当前模型生成摘要，用摘要替换历史，再发送新消息。
- 手动 `/compact` 始终可用。

## 技能（Skills）

技能兼容 [OpenCode 技能格式](https://opencode.ai/docs/skills/)。应用会从以下目录发现技能，并自动迁移到工作区的 `.rp/skills/` 统一管理：

- 项目：`<workspace>/.opencode/skills`、`<workspace>/.claude/skills`、`<workspace>/.agents/skills`
- 全局：`~/.config/opencode/skills`、`~/.claude/skills`、`~/.agents/skills`

加载优先级：`.rp/skills` 最高，其后依次为 `.opencode/skills`、`.claude/skills`、`.agents/skills` 以及用户主目录下的同名目录（同 ID 后者被前者覆盖）。

每个技能可以是根级 `skills/review.md`，或目录形式 `skills/git-release/SKILL.md`；技能 ID 由路径决定（目录名或文件名）。自动发现的技能迁移到 `.rp/skills/<id>/` 后，其 `method` 记为 `migration`；直接放入 `.rp/skills/`（没有 manifest）的技能会被标记为 `manual`；`marketplace` 为预留值。目录结构：

```
<workspace>/.rp/skills/
├── manifest.json            # 所有已安装技能的索引
└── git-release/
    ├── manifest.json        # 该技能的下载方式（method）
    └── SKILL.md
```

frontmatter 支持：

```markdown
---
name: Git Release
description: 准备发布说明、版本号与 GitHub Release
---

## 工作流

1. 阅读 `references/release-policy.md`。
2. ……
```

系统提示只包含每个技能的 ID、`name` 与 `description`，模型在任务匹配时调用 `skill` 工具（参数 `id`）动态加载正文；加载后会附带技能目录与最多 10 个支持文件路径。设置 `metadata.opencode/autoinvoke: false` 或 `disable-model-invocation: true` 可让技能不出现在系统提示中（仍可按 ID 显式加载）。

## 引用与文档解析

- `@路径` 或引用按钮会读取工作区文件，并把内容注入本轮消息。引用工作区外（非项目内）的文件时，会先复制到 `.rp/files/<会话ID>/` 再按相对路径引用。
- 文本文件按 UTF-8 读取；单文件上限 64KB、单轮总上限 256KB，超出会标记截断。
- 文档会先本地提取为文本：

| 格式                       | 解析方式                             |
| -------------------------- | ------------------------------------ |
| `.pdf`                     | `unpdf`（PDF.js，本地）              |
| `.docx` / `.docm`          | `mammoth`                            |
| `.doc`                     | `word-extractor`                     |
| `.pptx` / `.pptm`          | `fflate` 解包并提取幻灯片文本        |
| `.xlsx` / `.xls` / `.xlsm` | `xlsx`（每个工作表转为 CSV 文本）    |
| `.ppt`                     | 旧版格式不支持，会提示转换为 `.pptx` |

限制：

- 扫描版 PDF 没有文本层，无法提取文字（未集成 OCR）。
- 加密或损坏的文档会返回解析错误说明。
- 单个文档最大 50MB；提取文本同样受 64KB/文件与 256KB/轮限制。
- `@codebase` 只检索文本文件，会跳过上述二进制文档。

## 配置存储

### `settings.json`

应用配置保存在**启动目录下的 `settings.json`**（通常即项目根目录），包括：

- Providers 与 API Key
- 自定义 Provider 配置（`customApi`）
- 权限、语言、已启用工具、模型选择
- 自动压缩开关与阈值
- 当前工作区、待办、当前会话 ID

> `settings.json` 含 API Key，仓库已默认将其加入 `.gitignore`。

### Provider 白名单与自定义 Provider

应用只允许使用两类 Provider：

1. **白名单内置 Provider**：`kind` 与 `baseUrl` 必须匹配内置预设（见 `src/shared/config.ts` 的 `PROVIDER_PRESETS`）。可在设置中从预设下拉添加并填写 API Key；名称、协议、Base URL、模型与 `maxCtx` 只读，其中模型与 `maxCtx` 每次都从 `PROVIDER_PRESETS` 自动派生，修改 `config.ts` 后界面与模型列表会随之更新。
2. **自定义 Provider**：当内置 Provider 不可用时，可通过以下任一方式配置，二者同时存在时 `settings.json` 优先、环境变量补齐缺失字段：

   - 环境变量：

     ```bash
     CUSTOM_API_KEY=sk-...
     CUSTOM_API_ENDPOINT=https://api.example.com/v1
     CUSTOM_API_PROTOCOL=openai   # anthropic | openai | responses
     CUSTOM_MODEL=example-model
     CUSTOM_MAX_CTX=128000
     ```

   - `settings.json` 中的 `customApi` 字段：

     ```json
     {
       "customApi": {
         "apiKey": "sk-...",
         "endpoint": "https://api.example.com/v1",
         "protocol": "openai",
         "model": "example-model",
         "maxCtx": 128000
       }
     }
     ```

未匹配白名单且未配置自定义 Provider 时，请求会被拒绝并提示配置 `CUSTOM_API_*`。

### 会话

会话保存在工作区内的：

```
<workspace>/.rp/session/<sessionId>.json
```

首次写入时会自动创建 `.rp/session/.gitignore`，内容为：

```
# Ignore All files
*
```

未选择工作区时会回退到应用启动目录。

### 旧版本迁移

旧版配置位于 Electron `userData` 下的 `rp-config.json`。新版本首次启动时：

- 若项目根目录尚无 `settings.json`，会读取旧文件并迁移到 `settings.json`；
- 旧文件中的会话会迁移到当前工作区的 `.rp/session/`；
- `settings.json` 只保存配置，不再写入会话。

迁移完成后，`userData/rp-config.json` 可以安全删除；本仓库开发环境的旧配置文件已清理。

## 脚本

| 命令                                  | 说明                      |
| ------------------------------------- | ------------------------- |
| `npm run dev`                         | 开发模式（热更新）        |
| `npm run start`                       | 预览已构建产物            |
| `npm run typecheck`                   | 主进程 + 渲染进程类型检查 |
| `npm run test`                        | 运行 Vitest 单元测试      |
| `npm run test:watch`                  | 监听模式运行测试          |
| `npm run test:coverage`               | 运行测试并生成覆盖率报告  |
| `npm run lint`                        | ESLint                    |
| `npm run format`                      | Prettier                  |
| `npm run build`                       | 类型检查并构建到 `out/`   |
| `npm run build:win` / `mac` / `linux` | 打包对应平台              |
| `npm run prod`                        | 生产构建（默认 Windows）  |
| `npm run prod:win` / `mac` / `linux`  | 生产构建并打包对应平台    |

## CI / CD

仓库已配置 GitHub Actions：

- **CI**（`.github/workflows/ci.yml`）：在推送到 `master` / `dev` 以及所有 PR 上运行 Prettier、ESLint、类型检查、Vitest 与 `electron-vite build`，任一失败即标记为红。依赖安装使用 `npm ci --ignore-scripts` 跳过 Electron 二进制下载，仅校验代码。
- **Release**（`.github/workflows/release.yml`）：在推送 `v*` 标签时，使用 `windows-latest` / `macos-latest` / `ubuntu-latest` 矩阵在各平台原生打包，并上传到同一个 GitHub Release：
  - Windows：NSIS 安装包（`setup.exe`）
  - macOS：`dmg` + `zip`（x64 与 arm64）
  - Linux：`AppImage` + `deb`（x64）

  也支持手动触发（`workflow_dispatch`），此时只构建并上传 Actions 产物，不创建 Release。CI 未配置代码签名证书，产物为未签名版本。

- **Dependabot**（`.github/dependabot.yml`）：每月检查 npm 依赖与 GitHub Actions 的更新。

发布新版本：

```bash
# 1. 更新 package.json 中的 version
# 2. 提交后打标签并推送
git tag v1.0.0
git push origin v1.0.0
```

标签推送后 Release 工作流会自动跨平台构建并发布到 GitHub Release。
