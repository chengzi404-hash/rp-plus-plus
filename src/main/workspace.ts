import { execFile } from 'node:child_process'
import type { Dirent } from 'node:fs'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import type { FileReference, GitBranches, GitSwitchResult } from '../shared/types'

const execFileAsync = promisify(execFile)

const IGNORED = new Set([
  '.git',
  'node_modules',
  '.rp',
  'dist',
  'out',
  'build',
  '.next',
  '.cache',
  '.turbo',
  'coverage'
])

const MAX_FILES = 2000
const MAX_DEPTH = 12
const MAX_FILE_BYTES = 64 * 1024
const MAX_TOTAL_BYTES = 256 * 1024

function rootFor(workspace: string): string {
  return workspace.length > 0 ? workspace : process.cwd()
}

export function listWorkspaceFiles(workspace: string): string[] {
  const root = rootFor(workspace)
  if (!existsSync(root)) return []

  const files: string[] = []
  const walk = (dir: string, depth: number): void => {
    if (files.length >= MAX_FILES || depth > MAX_DEPTH) return
    let entries: Dirent[]
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (files.length >= MAX_FILES) return
      if (IGNORED.has(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
      } else if (entry.isFile()) {
        files.push(relative(root, full).split(sep).join('/'))
      }
    }
  }

  walk(root, 0)
  return files.sort((a, b) => a.localeCompare(b))
}

export function readReferences(workspace: string, paths: string[]): FileReference[] {
  const root = resolve(rootFor(workspace))
  const seen = new Set<string>()
  const refs: FileReference[] = []
  let total = 0

  for (const raw of paths) {
    if (typeof raw !== 'string' || raw.length === 0) continue
    const target = resolve(root, raw)
    const rel = relative(root, target)
    if (rel.length === 0 || rel.startsWith('..') || isAbsolute(rel)) continue

    const key = rel.split(sep).join('/')
    if (seen.has(key)) continue
    if (total >= MAX_TOTAL_BYTES) break
    seen.add(key)

    try {
      const stat = statSync(target)
      if (!stat.isFile()) continue
      const buffer = readFileSync(target)
      const limit = Math.min(buffer.length, MAX_FILE_BYTES, MAX_TOTAL_BYTES - total)
      total += limit
      refs.push({
        path: key,
        content: buffer.subarray(0, limit).toString('utf8'),
        truncated: buffer.length > limit
      })
    } catch {
      // ignore unreadable files
    }
  }

  return refs
}

async function runGit(
  workspace: string,
  args: string[]
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync('git', ['-C', workspace, ...args], {
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024
    })
    return { ok: true, stdout, stderr }
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; message?: string }
    return {
      ok: false,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? failure.message ?? 'git failed'
    }
  }
}

export async function listBranches(workspace: string): Promise<GitBranches> {
  const root = rootFor(workspace)
  if (!existsSync(root)) return { current: '', branches: [] }

  const [currentResult, branchesResult] = await Promise.all([
    runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD']),
    runGit(root, ['branch', '--format=%(refname:short)'])
  ])

  if (!currentResult.ok || !branchesResult.ok) return { current: '', branches: [] }

  return {
    current: currentResult.stdout.trim(),
    branches: branchesResult.stdout
      .split(/\r?\n/)
      .map((branch) => branch.trim())
      .filter(Boolean)
  }
}

export async function switchBranch(workspace: string, branch: string): Promise<GitSwitchResult> {
  const root = rootFor(workspace)
  const info = await listBranches(root)
  if (!info.branches.includes(branch)) return { ok: false, error: 'Unknown branch' }

  const result = await runGit(root, ['checkout', branch])
  if (!result.ok) return { ok: false, error: result.stderr.trim() || 'git checkout failed' }
  return { ok: true, current: branch }
}
