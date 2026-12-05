import { exec } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, isAbsolute, resolve } from 'node:path'
import { promisify } from 'node:util'
import type {
  FileDiff,
  ImageAttachment,
  SearchProvider,
  ToolCall,
  Todo,
  TodoStatus
} from '../shared/types'
import { getConfig, updateConfig } from './config-store'
import { computeFileDiff } from './diff'
import { IMAGE_MIME_TYPES } from './documents'
import { webSearch } from './search'
import { getSkill } from './skills'

const execAsync = promisify(exec)
const MAX_OUTPUT = 20000
const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export interface ToolResult {
  ok: boolean
  output: string
  diff?: FileDiff
  image?: ImageAttachment
}

function str(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key]
  return typeof value === 'string' ? value : undefined
}

function num(args: Record<string, unknown>, key: string): number | undefined {
  const value = args[key]
  return typeof value === 'number' ? value : undefined
}

function clamp(text: string): string {
  if (text.length <= MAX_OUTPUT) return text
  return `${text.slice(0, MAX_OUTPUT)}\n… (${text.length - MAX_OUTPUT} characters truncated)`
}

function decodeOutput(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    try {
      return new TextDecoder('gbk').decode(buffer)
    } catch {
      return buffer.toString('utf8')
    }
  }
}

function toText(value: string | Buffer | undefined): string {
  if (!value) return ''
  return typeof value === 'string' ? value : decodeOutput(value)
}

function baseDir(): string {
  const workspace = getConfig().workspace
  return workspace.length > 0 ? workspace : process.cwd()
}

function resolvePath(path: string): string {
  return isAbsolute(path) ? path : resolve(baseDir(), path)
}

function fail(message: string): ToolResult {
  return { ok: false, output: message }
}

async function readTool(args: Record<string, unknown>): Promise<ToolResult> {
  const path = str(args, 'path')
  if (!path) return fail('Missing required argument: path')
  const target = resolvePath(path)
  const mediaType = IMAGE_MIME_TYPES[extname(target).toLowerCase()]
  if (mediaType) {
    const buffer = await readFile(target)
    if (buffer.length > MAX_IMAGE_BYTES) {
      return fail(`Image is too large (${buffer.length} bytes). Limit is ${MAX_IMAGE_BYTES} bytes.`)
    }
    return {
      ok: true,
      output: `Loaded image ${path} (${mediaType}, ${buffer.length} bytes).`,
      image: { mediaType, data: buffer.toString('base64'), path }
    }
  }
  const raw = await readFile(target, 'utf8')
  const offset = Math.max(1, num(args, 'offset') ?? 1)
  const limit = num(args, 'limit')
  let text = raw
  if (offset > 1 || limit !== undefined) {
    const lines = raw.split('\n')
    const end = limit !== undefined ? offset - 1 + limit : lines.length
    text = lines.slice(offset - 1, end).join('\n')
  }
  return { ok: true, output: clamp(text) }
}

async function writeTool(args: Record<string, unknown>): Promise<ToolResult> {
  const path = str(args, 'path')
  const content = str(args, 'content')
  if (!path) return fail('Missing required argument: path')
  if (content === undefined) return fail('Missing required argument: content')
  const target = resolvePath(path)
  let before: string | null
  try {
    before = await readFile(target, 'utf8')
  } catch {
    before = null
  }
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, content, 'utf8')
  const diff = computeFileDiff(path, before, content)
  return {
    ok: true,
    output: `Wrote ${content.length} characters to ${path}`,
    ...(diff.additions + diff.deletions > 0 ? { diff } : {})
  }
}

async function editTool(args: Record<string, unknown>): Promise<ToolResult> {
  const path = str(args, 'path')
  const oldText = str(args, 'oldText')
  const newText = str(args, 'newText')
  if (!path) return fail('Missing required argument: path')
  if (oldText === undefined) return fail('Missing required argument: oldText')
  if (newText === undefined) return fail('Missing required argument: newText')
  const target = resolvePath(path)
  const source = await readFile(target, 'utf8')
  if (!source.includes(oldText)) return fail(`oldText not found in ${path}`)
  const replaced =
    args.replaceAll === true
      ? source.split(oldText).join(newText)
      : source.replace(oldText, newText)
  await writeFile(target, replaced, 'utf8')
  const diff = computeFileDiff(path, source, replaced)
  return {
    ok: true,
    output: `Edited ${path}`,
    ...(diff.additions + diff.deletions > 0 ? { diff } : {})
  }
}

async function runTool(args: Record<string, unknown>): Promise<ToolResult> {
  const command = str(args, 'command')
  if (!command) return fail('Missing required argument: command')
  const cwd = str(args, 'cwd') ? resolvePath(str(args, 'cwd') as string) : baseDir()
  const timeout = num(args, 'timeoutMs') ?? 60000
  try {
    const result = (await execAsync(command, {
      cwd,
      timeout,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
      encoding: 'buffer'
    })) as unknown as { stdout: Buffer; stderr: Buffer }
    const combined = [toText(result.stdout), toText(result.stderr)]
      .filter(Boolean)
      .join('\n')
      .trim()
    return { ok: true, output: clamp(combined || '(no output)') }
  } catch (error) {
    const err = error as { stdout?: string | Buffer; stderr?: string | Buffer; message?: string }
    const combined = [toText(err.stdout), toText(err.stderr), err.message]
      .filter(Boolean)
      .join('\n')
      .trim()
    return { ok: false, output: clamp(combined || 'Command failed') }
  }
}

async function todoCreateTool(args: Record<string, unknown>): Promise<ToolResult> {
  const content = str(args, 'content')
  if (!content) return fail('Missing required argument: content')
  const todo: Todo = { id: randomUUID(), content, status: 'pending' }
  updateConfig({ todos: [...getConfig().todos, todo] })
  return { ok: true, output: JSON.stringify(todo) }
}

async function todoListTool(): Promise<ToolResult> {
  return { ok: true, output: JSON.stringify(getConfig().todos, null, 2) }
}

async function todoEditTool(args: Record<string, unknown>): Promise<ToolResult> {
  const id = str(args, 'id')
  if (!id) return fail('Missing required argument: id')
  const content = str(args, 'content')
  const status = str(args, 'status') as TodoStatus | undefined
  const todos = getConfig().todos
  const index = todos.findIndex((todo) => todo.id === id)
  if (index === -1) return fail(`Todo not found: ${id}`)
  const updated: Todo = {
    ...todos[index],
    content: content ?? todos[index].content,
    status: status ?? todos[index].status
  }
  updateConfig({ todos: todos.map((todo, position) => (position === index ? updated : todo)) })
  return { ok: true, output: JSON.stringify(updated) }
}

async function webFetchTool(args: Record<string, unknown>): Promise<ToolResult> {
  const url = str(args, 'url')
  if (!url) return fail('Missing required argument: url')
  const response = await fetch(url)
  const text = await response.text()
  return { ok: response.ok, output: clamp(text) }
}

const SEARCH_PROVIDERS: SearchProvider[] = ['bing', 'baidu', 'duckduckgo']

function parseProvider(value: string | undefined): SearchProvider {
  return SEARCH_PROVIDERS.includes(value as SearchProvider) ? (value as SearchProvider) : 'bing'
}

async function webSearchTool(args: Record<string, unknown>): Promise<ToolResult> {
  const query = str(args, 'query')
  if (!query) return fail('Missing required argument: query')
  const provider = parseProvider(str(args, 'provider'))
  try {
    const results = await webSearch(query, provider, num(args, 'limit'))
    if (results.length === 0) {
      return fail(`No results found for "${query}" via ${provider}.`)
    }
    const output = results
      .map(
        (result, index) =>
          `${index + 1}. ${result.title}\n   ${result.url}${
            result.snippet ? `\n   ${result.snippet}` : ''
          }`
      )
      .join('\n\n')
    return { ok: true, output: clamp(output) }
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
}

async function skillTool(args: Record<string, unknown>): Promise<ToolResult> {
  const id = str(args, 'id') ?? str(args, 'name')
  if (!id) return fail('Missing required argument: id')
  const skill = getSkill(getConfig().workspace, id)
  if (!skill) return fail(`Skill not found: ${id}`)
  const parts = [skill.body, `\n\nBase directory: ${skill.baseDir}`]
  if (skill.files.length > 0) {
    parts.push(`Supporting files:\n${skill.files.map((file) => `- ${file}`).join('\n')}`)
  }
  return { ok: true, output: clamp(parts.join('')) }
}

export async function executeTool(call: ToolCall): Promise<ToolResult> {
  try {
    switch (call.name) {
      case 'read':
        return await readTool(call.arguments)
      case 'write':
        return await writeTool(call.arguments)
      case 'edit':
        return await editTool(call.arguments)
      case 'run':
        return await runTool(call.arguments)
      case 'todoCreate':
        return await todoCreateTool(call.arguments)
      case 'todoList':
        return await todoListTool()
      case 'todoEdit':
        return await todoEditTool(call.arguments)
      case 'webFetch':
        return await webFetchTool(call.arguments)
      case 'webSearch':
        return await webSearchTool(call.arguments)
      case 'skill':
        return await skillTool(call.arguments)
      default:
        return fail(`Unknown tool: ${call.name}`)
    }
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
}
