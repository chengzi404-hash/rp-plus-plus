import { describe, expect, it } from 'vitest'
import { computeFileDiff } from './diff'

describe('computeFileDiff', () => {
  it('marks a null baseline as a new file with only additions', () => {
    const diff = computeFileDiff('a.txt', null, 'one\ntwo')
    expect(diff.status).toBe('A')
    expect(diff.additions).toBe(2)
    expect(diff.deletions).toBe(0)
  })

  it('counts a single changed line as one addition and one deletion', () => {
    const diff = computeFileDiff('a.txt', 'a\nb\nc', 'a\nB\nc')
    expect(diff.status).toBe('M')
    expect(diff.additions).toBe(1)
    expect(diff.deletions).toBe(1)
    expect(diff.hunks.length).toBe(1)
    expect(diff.hunks[0].header).toMatch(/^@@ -\d+,\d+ \+\d+,\d+ @@$/)
  })

  it('emits context lines around a change', () => {
    const diff = computeFileDiff('a.txt', '1\n2\n3\n4\n5\n6\n7\n8\n9', '1\n2\n3\n4\nX\n6\n7\n8\n9')
    const texts = diff.hunks[0].lines.map((line) => `${line.type}:${line.text}`)
    expect(texts).toContain('del:5')
    expect(texts).toContain('add:X')
    expect(texts).toContain('ctx:4')
    expect(texts).toContain('ctx:6')
  })

  it('leaves content unchanged when before and after are identical', () => {
    const diff = computeFileDiff('a.txt', 'same\ntext', 'same\ntext')
    expect(diff.additions).toBe(0)
    expect(diff.deletions).toBe(0)
    expect(diff.hunks).toEqual([])
  })
})
