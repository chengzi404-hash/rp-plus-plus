# rp-plus-plus

<div style="text-align: center;">
    <!--Badges-->
    <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white&style=for-the-badge" alt="TypeScript">
    <img src="https://img.shields.io/badge/Electron-black?logo=electron&logoColor=white&style=for-the-badge" alt="Electron">
    <img src="https://img.shields.io/badge/React.js-61DAFB?logo=react&logoColor=black&style=for-the-badge" alt="React.js">
    <img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white&style=for-the-badge" alt="Vite">
    </br>
</div>

<div style="text-align: center;">
    <!--Description-->
    </br>
    <i>
    一个基于 Electron + React + TypeScript 的桌面 AI 编程助手。在本地工作区内与多模型对话，通过工具调用读写文件、执行命令、管理待办并抓取网页。
    </i>
</div>

## 功能特性

- **多模型供应商**：内置 OpenAI Chat、OpenAI Responses、Anthropic、DeepSeek、Moonshot 预设，也支持自定义 Base URL 与模型列表。
- **工具调用**：模型可在工作区内调用 `read`、`write`、`edit`、`run`、`todoCreate`、`todoList`、`todoEdit`、`webFetch` 等工具，单次任务最多 12 轮工具循环。
- **权限控制**：支持 `read-only`、`ask`、`auto`、`bypass` 四档权限。危险操作（如写文件、执行命令）在 `ask` 模式下会在界面内弹出审批条，可选择允许或拒绝。
- **会话管理**：多任务侧边栏，支持新建、切换、删除任务，历史与会话自动持久化。
- **工作区**：选择本地目录作为工作区，文件与命令工具默认在该目录下执行。
- **Markdown 渲染**：支持 GFM 与 KaTeX 数学公式渲染。
- **中英双语**：界面文案可在中文与英文之间切换。

## 技术栈

- [Electron](https://www.electronjs.org/) + [electron-vite](https://electron-vite.org/) 构建桌面应用
- [React 19](https://react.dev/) + TypeScript
- [react-markdown](https://github.com/remarkjs/react-markdown) / remark-gfm / remark-math / rehype-katex 渲染消息
- [electron-builder](https://www.electron.build/) 打包分发
- ESLint + Prettier 代码规范

## 项目结构

```
src/
├── main/                 # 主进程
│   ├── index.ts          # 应用入口与窗口创建
│   ├── ipc.ts            # IPC 接口（配置、对话、审批、工作区）
│   ├── agent.ts          # 对话循环、工具审批门控
│   ├── tools.ts          # 工具实现（读写文件、执行命令、待办、抓取）
│   ├── config-store.ts   # 配置读写（userData/rp-config.json）
│   └── providers/        # 各模型供应商请求实现
├── preload/              # 预加载脚本，暴露安全 API 桥接
├── renderer/             # 渲染进程（React UI）
│   └── src/components/rp # 工作台、侧边栏、输入框、审批条等组件
└── shared/               # 主进程与渲染进程共享的类型和配置
```

## 开发环境

推荐使用 [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)。

需要 Node.js 18+

## 快速开始

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

### 类型检查与代码检查

```bash
npm run typecheck
npm run lint
npm run format
```

### 打包构建

```bash
# Windows
npm run build:win

# macOS
npm run build:mac

# Linux
npm run build:linux

# Any platform
npm run build

# Build EXE file
npm run prod
```

## 使用说明

1. 打开应用后进入 **设置**，添加供应商并填写 API Key，选择要使用的模型。
2. 在顶栏或侧边栏选择工作区目录。
3. 在输入框中输入任务，可选择当前权限等级：
   - `read-only`：只读，拒绝所有危险操作。
   - `ask`：危险操作弹出审批，由你决定是否允许。
   - `auto`：自动允许普通操作。
   - `bypass`：跳过所有审批。
4. 工具执行过程与结果会实时显示在对话中，可随时停止正在运行的任务。

## 配置存储

应用配置保存在 Electron 的 `userData` 目录下的 `rp-config.json`，包括供应商、API Key、待办与工作区路径。

会话历史被保存在工作区目录下的 `.rp/session/` 目录中，以 json 文件存储。
