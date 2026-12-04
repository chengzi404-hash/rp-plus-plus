import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Session } from '../shared/types'
import { clearSessions, readSessions, sessionRoot, writeSessions } from './session-store'

function makeSession(id: string, updatedAt: number): Session {
  return {
    id,
    title: id,
    createdAt: updatedAt,
    updatedAt,
    status: 'idle',
    messages: []
  }
}

describe('session-store', () => {
  let workspace: string

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), 'rp-session-'))
  })

  afterEach(() => {
    rmSync(workspace, { recursive: true, force: true })
  })

  it('returns an empty list when no sessions exist', () => {
    expect(readSessions(workspace)).toEqual([])
  })

  it('round-trips sessions sorted by updatedAt descending', () => {
    const sessions = [makeSession('a', 1), makeSession('b', 3), makeSession('c', 2)]
    writeSessions(workspace, sessions)

    const read = readSessions(workspace)
    expect(read.map((session) => session.id)).toEqual(['b', 'c', 'a'])
  })

  it('creates a .gitignore that ignores everything', () => {
    writeSessions(workspace, [makeSession('a', 1)])
    const ignore = readFileSync(join(sessionRoot(workspace), '.gitignore'), 'utf8')
    expect(ignore).toContain('*')
  })

  it('sanitizes unsafe ids when writing files', () => {
    writeSessions(workspace, [makeSession('a/b c', 1)])
    const read = readSessions(workspace)
    expect(read).toHaveLength(1)
    expect(read[0].id).toBe('a/b c')
  })

  it('removes session files that are no longer in the list', () => {
    writeSessions(workspace, [makeSession('a', 1), makeSession('b', 2)])
    writeSessions(workspace, [makeSession('a', 1)])
    expect(readSessions(workspace).map((session) => session.id)).toEqual(['a'])
  })

  it('clears all sessions but keeps the session root', () => {
    writeSessions(workspace, [makeSession('a', 1)])
    clearSessions(workspace)
    expect(readSessions(workspace)).toEqual([])
  })
})
