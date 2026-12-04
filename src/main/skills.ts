import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
  type Dirent
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { parse as parseYaml } from 'yaml'
import type { Skill, SkillInfo, SkillMethod } from '../shared/types'

const MAX_DEPTH = 6
const MAX_SUPPORTING_FILES = 10
const SKIP = new Set(['node_modules'])
const MANIFEST_FILE = 'manifest.json'
const METHODS: SkillMethod[] = ['marketplace', 'migration', 'manual']

interface Frontmatter {
  meta: Record<string, unknown>
  body: string
}

interface ParsedSkill {
  skill: Omit<Skill, 'method'>
  directorySkill: boolean
}

export interface StoredManifest {
  id: string
  name: string
  description: string
  method: SkillMethod
  source: string
  updatedAt: number
}

interface RootManifest {
  version: number
  skills: Record<string, StoredManifest>
}

interface ManagedEntry {
  skill: Skill
  manifest: StoredManifest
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
      } else if (entry.isFile() && entry.name !== 'SKILL.md' && entry.name !== MANIFEST_FILE) {
        files.push(relative(baseDir, full).split(sep).join('/'))
      }
    }
  }
  walk(baseDir, 0)
  return files
}

function parseSkillFile(filePath: string, id: string, directorySkill: boolean): ParsedSkill | null {
  let raw: string
  try {
    raw = readFileSync(filePath, 'utf8')
  } catch {
    return null
  }
  const { meta, body } = splitFrontmatter(raw)
  const baseDir = dirname(filePath)
  return {
    directorySkill,
    skill: {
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
}

function discoverSource(sourceRoot: string): ParsedSkill[] {
  if (!existsSync(sourceRoot)) return []
  const found: ParsedSkill[] = []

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
          const parsed = parseSkillFile(entryFile, entry.name, true)
          if (parsed) found.push(parsed)
        } else {
          scan(full, depth + 1)
        }
      } else if (entry.isFile() && depth === 0 && extname(entry.name).toLowerCase() === '.md') {
        const parsed = parseSkillFile(full, basename(entry.name, extname(entry.name)), false)
        if (parsed) found.push(parsed)
      }
    }
  }

  scan(sourceRoot, 0)
  return found
}

function externalSources(workspace: string): string[] {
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

function storeRoot(workspace: string): string {
  const root = workspace.length > 0 ? workspace : process.cwd()
  return join(root, '.rp', 'skills')
}

function readManifest(dir: string): StoredManifest | null {
  try {
    const parsed = JSON.parse(
      readFileSync(join(dir, MANIFEST_FILE), 'utf8')
    ) as Partial<StoredManifest>
    if (!parsed || typeof parsed !== 'object') return null
    if (typeof parsed.method !== 'string' || !METHODS.includes(parsed.method as SkillMethod)) {
      return null
    }
    return {
      id: typeof parsed.id === 'string' ? parsed.id : '',
      name: typeof parsed.name === 'string' ? parsed.name : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      method: parsed.method as SkillMethod,
      source: typeof parsed.source === 'string' ? parsed.source : '',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0
    }
  } catch {
    return null
  }
}

function writeJson(file: string, value: unknown): void {
  const next = JSON.stringify(value, null, 2)
  try {
    if (readFileSync(file, 'utf8') === next) return
  } catch {
    // file does not exist yet
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, next, 'utf8')
}

function manifestFor(
  skill: Omit<Skill, 'method'>,
  method: SkillMethod,
  source: string
): StoredManifest {
  return {
    id: skill.id,
    name: skill.name,
    description: skill.description,
    method,
    source,
    updatedAt: Date.now()
  }
}

function writeSkillManifest(dir: string, manifest: StoredManifest): void {
  writeJson(join(dir, MANIFEST_FILE), manifest)
}

function loadManaged(root: string): ManagedEntry[] {
  if (!existsSync(root)) return []

  // Normalize root-level markdown files into directory form so every managed
  // skill owns a manifest.json next to its SKILL.md.
  let entries: Dirent[]
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch {
    return []
  }
  for (const entry of entries) {
    if (!entry.isFile() || extname(entry.name).toLowerCase() !== '.md') continue
    if (entry.name === MANIFEST_FILE) continue
    const id = basename(entry.name, extname(entry.name))
    const dir = join(root, id)
    try {
      mkdirSync(dir, { recursive: true })
      const dest = join(dir, 'SKILL.md')
      if (!existsSync(dest)) cpSync(join(root, entry.name), dest)
      unlinkSync(join(root, entry.name))
    } catch {
      // leave the file in place if normalization fails
    }
  }

  let dirs: Dirent[]
  try {
    dirs = readdirSync(root, { withFileTypes: true })
  } catch {
    return []
  }

  const managed: ManagedEntry[] = []
  for (const entry of dirs) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP.has(entry.name)) continue
    const dir = join(root, entry.name)
    const skillFile = join(dir, 'SKILL.md')
    if (!existsSync(skillFile)) continue
    const parsed = parseSkillFile(skillFile, entry.name, true)
    if (!parsed) continue

    const existing = readManifest(dir)
    const method = existing?.method ?? 'manual'
    const manifest: StoredManifest = existing ?? manifestFor(parsed.skill, 'manual', '')
    if (!existing) writeSkillManifest(dir, manifest)
    managed.push({ skill: { ...parsed.skill, method }, manifest })
  }
  return managed
}

function migrateSkill(root: string, parsed: ParsedSkill, source: string): ManagedEntry | null {
  const targetDir = join(root, parsed.skill.id)
  try {
    mkdirSync(root, { recursive: true })
    if (parsed.directorySkill) {
      const sourceDir = dirname(parsed.skill.path)
      if (existsSync(targetDir)) return null
      cpSync(sourceDir, targetDir, { recursive: true })
    } else {
      mkdirSync(targetDir, { recursive: true })
      const dest = join(targetDir, 'SKILL.md')
      if (!existsSync(dest)) writeFileSync(dest, readFileSync(parsed.skill.path, 'utf8'), 'utf8')
    }
    const manifest = manifestFor(parsed.skill, 'migration', source)
    writeSkillManifest(targetDir, manifest)
    const parsedTarget = parseSkillFile(join(targetDir, 'SKILL.md'), parsed.skill.id, true)
    if (!parsedTarget) return null
    return { skill: { ...parsedTarget.skill, method: 'migration' }, manifest }
  } catch {
    return null
  }
}

export function listSkills(workspace: string): Skill[] {
  const root = storeRoot(workspace)
  const managed = loadManaged(root)
  const result = new Map<string, Skill>()
  const rootManifest: RootManifest = { version: 1, skills: {} }

  for (const entry of managed) {
    result.set(entry.skill.id, entry.skill)
    rootManifest.skills[entry.skill.id] = entry.manifest
  }

  const external = new Map<string, { parsed: ParsedSkill; source: string }>()
  for (const source of externalSources(workspace)) {
    for (const parsed of discoverSource(source)) {
      external.set(parsed.skill.id, { parsed, source })
    }
  }

  for (const [id, { parsed, source }] of external) {
    if (result.has(id)) continue
    const migrated = migrateSkill(root, parsed, source)
    if (migrated) {
      result.set(id, migrated.skill)
      rootManifest.skills[id] = migrated.manifest
    } else {
      result.set(id, { ...parsed.skill, method: 'migration' })
    }
  }

  if (existsSync(root) || result.size > 0) {
    writeJson(join(root, MANIFEST_FILE), rootManifest)
  }

  return [...result.values()].sort((a, b) => a.id.localeCompare(b.id))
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
    baseDir: skill.baseDir,
    method: skill.method
  }
}
