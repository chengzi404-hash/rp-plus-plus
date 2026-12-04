import { execFile } from 'node:child_process'
import type { Dirent } from 'node:fs'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import type { CodebaseResult, FileReference, GitBranches, GitSwitchResult } from '../shared/types'
import {
  DOCUMENT_EXTENSIONS,
  IMAGE_MIME_TYPES,
  MAX_DOCUMENT_BYTES,
  extractDocumentText
} from './documents'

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
const MAX_SCAN_FILES = 1500
const MAX_SCAN_BYTES = 8 * 1024 * 1024
const MAX_CONTEXT_FILE_BYTES = 12 * 1024
const MAX_CONTEXT_FILES = 6
const MAX_OUTLINE_FILES = 160

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'this',
  'that',
  'from',
  'into',
  'code',
  'codebase',
  'file',
  'files',
  'please',
  'how',
  'what',
  'why',
  'can',
  'could',
  'would',
  'should',
  'you',
  'your',
  'use',
  'using',
  'add',
  'adding',
  'implement',
  'fix',
  'update',
  'change',
  'make',
  'need',
  'want',
  'about',
  'not',
  'are',
  'was',
  'were',
  'has',
  'have',
  'had',
  'but',
  'all',
  'any',
  'our',
  'its',
  'it',
  'is',
  'to',
  'of',
  'in',
  'on',
  'at',
  'by',
  'as',
  'be',
  'or',
  'if',
  'do',
  'does',
  'did',
  'we',
  'they',
  'them',
  'then',
  'than',
  'so',
  'just',
  'also'
])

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

export async function readReferences(workspace: string, paths: string[]): Promise<FileReference[]> {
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

      if (IMAGE_MIME_TYPES[extname(key).toLowerCase()]) {
        refs.push({
          path: key,
          content: '[Image file. Use the readImage tool to view it.]',
          truncated: false
        })
        continue
      }

      if (DOCUMENT_EXTENSIONS.has(extname(key).toLowerCase())) {
        if (stat.size > MAX_DOCUMENT_BYTES) {
          refs.push({
            path: key,
            content: '[This file is too large to parse.]',
            truncated: false
          })
          continue
        }

        const extracted = (await extractDocumentText(target)).trim()
        if (extracted.length === 0) {
          refs.push({
            path: key,
            content: '[No extractable text found. The document may be scanned or empty.]',
            truncated: false
          })
          continue
        }

        const limit = Math.min(extracted.length, MAX_FILE_BYTES, MAX_TOTAL_BYTES - total)
        total += limit
        refs.push({
          path: key,
          content: extracted.slice(0, limit),
          truncated: extracted.length > limit
        })
        continue
      }

      const buffer = readFileSync(target)
      const limit = Math.min(buffer.length, MAX_FILE_BYTES, MAX_TOTAL_BYTES - total)
      total += limit
      refs.push({
        path: key,
        content: buffer.subarray(0, limit).toString('utf8'),
        truncated: buffer.length > limit
      })
    } catch (error) {
      const detail = (error instanceof Error ? error.message : String(error)).slice(0, 500)
      refs.push({
        path: key,
        content: `[Could not extract text from this file: ${detail}]`,
        truncated: false
      })
    }
  }

  return refs
}

function keywordsFor(query: string): string[] {
  const cleaned = query.replace(/@codebase/g, ' ')
  const tokens = cleaned.toLowerCase().split(/[^a-z0-9_\u4e00-\u9fff]+/)
  const keywords: string[] = []
  for (const token of tokens) {
    if (token.length < 2 || STOP_WORDS.has(token) || keywords.includes(token)) continue
    keywords.push(token)
    if (keywords.length >= 8) break
  }
  return keywords
}

export function searchCodebase(workspace: string, query: string): CodebaseResult {
  const root = rootFor(workspace)
  const all = listWorkspaceFiles(workspace)
  const outline = all.slice(0, MAX_OUTLINE_FILES)
  const keywords = keywordsFor(query)
  if (!existsSync(root) || keywords.length === 0) {
    return { keywords, files: [], outline }
  }

  const matches: { path: string; score: number; content: string; truncated: boolean }[] = []
  let scanned = 0
  let scannedBytes = 0

  for (const rel of all) {
    if (scanned >= MAX_SCAN_FILES || scannedBytes >= MAX_SCAN_BYTES) break
    if (DOCUMENT_EXTENSIONS.has(extname(rel).toLowerCase())) continue
    const target = join(root, rel)
    let buffer: Buffer
    try {
      const stat = statSync(target)
      if (!stat.isFile() || stat.size > 256 * 1024) continue
      buffer = readFileSync(target)
    } catch {
      continue
    }

    scanned += 1
    scannedBytes += buffer.length
    if (buffer.subarray(0, 1024).includes(0)) continue

    const text = buffer.toString('utf8')
    const lower = text.toLowerCase()
    const lowerPath = rel.toLowerCase()
    let score = 0

    for (const keyword of keywords) {
      if (lowerPath.includes(keyword)) score += 8
      let index = lower.indexOf(keyword)
      let hits = 0
      while (index !== -1 && hits < 20) {
        score += 1
        hits += 1
        index = lower.indexOf(keyword, index + keyword.length)
      }
      if (hits > 0) score += 2
    }

    if (score > 0) {
      const limit = Math.min(text.length, MAX_CONTEXT_FILE_BYTES)
      matches.push({
        path: rel,
        score,
        content: text.slice(0, limit),
        truncated: text.length > limit
      })
    }
  }

  matches.sort((a, b) => b.score - a.score)
  return {
    keywords,
    files: matches.slice(0, MAX_CONTEXT_FILES).map(({ path, content, truncated }) => ({
      path,
      content,
      truncated
    })),
    outline
  }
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
