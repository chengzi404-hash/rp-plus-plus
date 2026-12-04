import { describe, expect, it } from 'vitest'
import type { Skill } from '../shared/types'
import { advertiseSkills, toInfo } from './skills'

function makeSkill(overrides: Partial<Skill> = {}): Skill {
  return {
    id: 'demo',
    name: 'Demo',
    description: 'A demo skill',
    path: '/tmp/demo/SKILL.md',
    baseDir: '/tmp/demo',
    method: 'manual',
    body: 'body',
    hidden: false,
    files: [],
    ...overrides
  }
}

describe('advertiseSkills', () => {
  it('keeps visible skills that have a description', () => {
    const skills = [makeSkill({ id: 'a' }), makeSkill({ id: 'b' })]
    expect(advertiseSkills(skills).map((info) => info.id)).toEqual(['a', 'b'])
  })

  it('filters out hidden skills and skills without a description', () => {
    const skills = [
      makeSkill({ id: 'visible' }),
      makeSkill({ id: 'hidden', hidden: true }),
      makeSkill({ id: 'nodesc', description: '' })
    ]
    expect(advertiseSkills(skills).map((info) => info.id)).toEqual(['visible'])
  })

  it('returns only the info fields, never the body or files', () => {
    const [info] = advertiseSkills([makeSkill({ id: 'x', method: 'migration' })])
    expect(info).toEqual({
      id: 'x',
      name: 'Demo',
      description: 'A demo skill',
      path: '/tmp/demo/SKILL.md',
      baseDir: '/tmp/demo',
      method: 'migration'
    })
  })
})

describe('toInfo', () => {
  it('maps a skill to its advertised shape', () => {
    const info = toInfo(makeSkill({ id: 'z', name: 'Zed' }))
    expect(info.id).toBe('z')
    expect(info.name).toBe('Zed')
    expect(info).not.toHaveProperty('body')
    expect(info).not.toHaveProperty('hidden')
  })
})
