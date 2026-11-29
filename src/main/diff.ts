import type { DiffHunk, DiffLine, FileChangeStatus, FileDiff } from '../shared/types'

const CONTEXT = 3
const MAX_CELLS = 1_000_000

function buildOps(a: string[], b: string[]): DiffLine[] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1
    endB -= 1
  }

  const ops: DiffLine[] = []
  for (let i = 0; i < start; i += 1) {
    ops.push({ type: 'ctx', text: a[i], left: i + 1, right: i + 1 })
  }

  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  const n = midA.length
  const m = midB.length

  if (n * m > MAX_CELLS) {
    for (let i = 0; i < n; i += 1) {
      ops.push({ type: 'del', text: midA[i], left: start + i + 1 })
    }
    for (let j = 0; j < m; j += 1) {
      ops.push({ type: 'add', text: midB[j], right: start + j + 1 })
    }
  } else {
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        dp[i][j] = midA[i] === midB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }

    let i = 0
    let j = 0
    while (i < n && j < m) {
      if (midA[i] === midB[j]) {
        ops.push({ type: 'ctx', text: midA[i], left: start + i + 1, right: start + j + 1 })
        i += 1
        j += 1
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: 'del', text: midA[i], left: start + i + 1 })
        i += 1
      } else {
        ops.push({ type: 'add', text: midB[j], right: start + j + 1 })
        j += 1
      }
    }
    while (i < n) {
      ops.push({ type: 'del', text: midA[i], left: start + i + 1 })
      i += 1
    }
    while (j < m) {
      ops.push({ type: 'add', text: midB[j], right: start + j + 1 })
      j += 1
    }
  }

  for (let k = 0; k < a.length - endA; k += 1) {
    ops.push({ type: 'ctx', text: a[endA + k], left: endA + k + 1, right: endB + k + 1 })
  }

  return ops
}

function firstNumber(ops: DiffLine[], start: number, key: 'left' | 'right', end: number): number {
  for (let i = start; i <= end; i += 1) {
    const value = ops[i][key]
    if (value !== undefined) return value
  }
  let count = 0
  for (let i = 0; i < start; i += 1) {
    if (ops[i][key] !== undefined) count += 1
  }
  return count + 1
}

function toHunks(ops: DiffLine[]): DiffHunk[] {
  const ranges: { start: number; end: number }[] = []
  ops.forEach((op, index) => {
    if (op.type === 'ctx') return
    const start = Math.max(0, index - CONTEXT)
    const end = Math.min(ops.length - 1, index + CONTEXT)
    const last = ranges[ranges.length - 1]
    if (last && start <= last.end + 1) {
      last.end = Math.max(last.end, end)
    } else {
      ranges.push({ start, end })
    }
  })

  return ranges.map(({ start, end }) => {
    const lines = ops.slice(start, end + 1)
    const oldCount = lines.filter((line) => line.left !== undefined).length
    const newCount = lines.filter((line) => line.right !== undefined).length
    const oldStart = firstNumber(ops, start, 'left', end)
    const newStart = firstNumber(ops, start, 'right', end)
    return {
      header: `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`,
      lines
    }
  })
}

export function computeFileDiff(path: string, before: string | null, after: string): FileDiff {
  const a = before === null ? [] : before.split('\n')
  const b = after.split('\n')
  const ops = buildOps(a, b)
  const status: FileChangeStatus = before === null ? 'A' : 'M'
  return {
    path,
    status,
    additions: ops.filter((op) => op.type === 'add').length,
    deletions: ops.filter((op) => op.type === 'del').length,
    hunks: toHunks(ops)
  }
}
