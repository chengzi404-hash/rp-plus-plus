import { existsSync, readFileSync, readdirSync, type Dirent } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { parse as parseYaml } from 'yaml'
import type { Skill, SkillInfo } from '../shared/types'

const MAX_DEPTH = 6
const MAX_SUPPORTING_FILES = 10
const SKIP = new Set(['node_modules'])

interface Frontmatter {
  meta: Record<string, unknown>
  body: string
}

function splitFrontmatter(raw: string): Frontmatter {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw)
  if (!match) return { meta: {}, body: raw }
  let meta: Record<string, unknown> = {}
  try {
    const parsed = parseYaml(match[1])
    if (parsed && typeof parsed === 'object') meta = parsed as Record<string, unknown>
  } catch {
    meta = {}
  }
  return { meta, body: raw.slice(match[0].length) }
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function isHidden(meta: Record<string, unknown>): boolean {
  const metadata =
    meta.metadata && typeof meta.metadata === 'object'
      ? (meta.metadata as Record<string, unknown>)
      : {}
  if (metadata['opencode/autoinvoke'] === false) return true
  if (meta['disable-model-invocation'] === true) return true
  return false
}

function collectSupportingFiles(baseDir: string): string[] {
  const files: string[] = []
  const walk = (dir: string, depth: number): void => {
    if (files.length >= MAX_SUPPORTING_FILES || depth > MAX_DEPTH) return
    let entries: Dirent[]
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (files.length >= MAX_SUPPORTING_FILES) return
      if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
      } else if (entry.isFile() && entry.name !== 'SKILL.md') {
        files.push(relative(baseDir, full).split(sep).join('/'))
      }
    }
  }
  walk(baseDir, 0)
  return files
}

function parseSkillFile(filePath: string, id: string, directorySkill: boolean): Skill | null {
  let raw: string
  try {
    raw = readFileSync(filePath, 'utf8')
  } catch {
    return null
  }
  const { meta, body } = splitFrontmatter(raw)
  const baseDir = dirname(filePath)
  return {
    id,
    name: str(meta.name) || id,
    description: str(meta.description),
    path: filePath,
    baseDir,
    body: body.trim(),
    hidden: isHidden(meta),
    files: directorySkill ? collectSupportingFiles(baseDir) : []
  }
}

function discoverSource(sourceRoot: string): Skill[] {
  if (!existsSync(sourceRoot)) return []
  const found: Skill[] = []

  const scan = (dir: string, depth: number): void => {
    if (depth > MAX_DEPTH) return
    let entries: Dirent[]
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        const entryFile = join(full, 'SKILL.md')
        if (existsSync(entryFile)) {
          const skill = parseSkillFile(entryFile, entry.name, true)
          if (skill) found.push(skill)
        } else {
          scan(full, depth + 1)
        }
      } else if (entry.isFile() && depth === 0 && extname(entry.name).toLowerCase() === '.md') {
        const skill = parseSkillFile(full, basename(entry.name, extname(entry.name)), false)
        if (skill) found.push(skill)
      }
    }
  }

  scan(sourceRoot, 0)
  return found
}

function sourceRoots(workspace: string): string[] {
  const home = homedir()
  const root = workspace.length > 0 ? workspace : process.cwd()
  return [
    join(home, '.claude', 'skills'),
    join(home, '.agents', 'skills'),
    join(home, '.config', 'opencode', 'skills'),
    join(root, '.claude', 'skills'),
    join(root, '.agents', 'skills'),
    join(root, '.opencode', 'skills')
  ]
}

export function listSkills(workspace: string): Skill[] {
  const byId = new Map<string, Skill>()
  for (const source of sourceRoots(workspace)) {
    for (const skill of discoverSource(source)) {
      byId.set(skill.id, skill)
    }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id))
}

export function advertiseSkills(skills: Skill[]): SkillInfo[] {
  return skills.filter((skill) => !skill.hidden && skill.description.length > 0).map(toInfo)
}

export function getSkill(workspace: string, id: string): Skill | undefined {
  const skills = listSkills(workspace)
  const exact = skills.find((skill) => skill.id === id)
  if (exact) return exact
  const needle = id.toLowerCase()
  return skills.find((skill) => skill.id.toLowerCase() === needle)
}

export function toInfo(skill: Skill): SkillInfo {
  return {
    id: skill.id,
    name: skill.name,
    description: skill.description,
    path: skill.path,
    baseDir: skill.baseDir
  }
}
