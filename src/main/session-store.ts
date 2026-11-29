import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Session } from '../shared/types'

const GITIGNORE = '# Ignore All files\n*\n'

export function sessionRoot(workspace: string): string {
  return join(workspace.length > 0 ? workspace : process.cwd(), '.rp', 'session')
}

function ensureRoot(workspace: string): string {
  const root = sessionRoot(workspace)
  mkdirSync(root, { recursive: true })
  const ignoreFile = join(root, '.gitignore')
  if (!existsSync(ignoreFile)) writeFileSync(ignoreFile, GITIGNORE, 'utf8')
  return root
}

function fileNameFor(id: string): string {
  const safe = id.replace(/[^A-Za-z0-9._-]/g, '_')
  return `${safe || 'session'}.json`
}

export function readSessions(workspace: string): Session[] {
  const root = sessionRoot(workspace)
  if (!existsSync(root)) return []
  let names: string[]
  try {
    names = readdirSync(root)
  } catch {
    return []
  }

  const sessions: Session[] = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    try {
      const parsed = JSON.parse(readFileSync(join(root, name), 'utf8')) as Session
      if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.messages)) {
        sessions.push(parsed)
      }
    } catch {
      // ignore unreadable session files
    }
  }
  return sessions.sort((a, b) => b.updatedAt - a.updatedAt)
}

export function writeSessions(workspace: string, sessions: Session[]): void {
  const root = ensureRoot(workspace)
  const keep = new Set<string>()
  for (const session of sessions) {
    const name = fileNameFor(session.id)
    keep.add(name)
    writeFileSync(join(root, name), JSON.stringify(session), 'utf8')
  }
  try {
    for (const name of readdirSync(root)) {
      if (!name.endsWith('.json') || keep.has(name)) continue
      rmSync(join(root, name), { force: true })
    }
  } catch {
    // ignore cleanup errors
  }
}

export function clearSessions(workspace: string): void {
  rmSync(sessionRoot(workspace), { recursive: true, force: true })
  ensureRoot(workspace)
}
