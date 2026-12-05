import { describe, expect, it } from 'vitest'
import {
  CUSTOM_PROVIDER_ID,
  DEFAULT_MODEL_MAX_CTX,
  findPreset,
  findSubAgent,
  formatMaxCtx,
  isBuiltinProvider,
  isProviderAllowed,
  normalizeProviderModels,
  SUBAGENT_DEFINITIONS,
  SUBAGENT_TOOLS,
  TOOL_DEFINITIONS
} from './config'

describe('findPreset', () => {
  it('matches a preset after normalizing trailing slashes and case', () => {
    expect(findPreset('openai', 'https://API.OPENAI.COM/v1/')?.id).toBe('openai')
  })

  it('returns undefined when the kind does not match the preset', () => {
    expect(findPreset('anthropic', 'https://api.openai.com/v1')).toBeUndefined()
  })

  it('returns undefined for unknown base urls', () => {
    expect(findPreset('openai', 'https://example.com/v1')).toBeUndefined()
  })
})

describe('isBuiltinProvider / isProviderAllowed', () => {
  it('treats whitelisted presets as builtin', () => {
    expect(isBuiltinProvider({ kind: 'anthropic', baseUrl: 'https://api.anthropic.com' })).toBe(
      true
    )
  })

  it('rejects unknown providers', () => {
    expect(isBuiltinProvider({ kind: 'openai', baseUrl: 'https://example.com/v1' })).toBe(false)
  })

  it('always allows the custom provider id', () => {
    expect(
      isProviderAllowed({ id: CUSTOM_PROVIDER_ID, kind: 'openai', baseUrl: 'https://example.com' })
    ).toBe(true)
  })

  it('allows builtin providers and rejects unknown ids', () => {
    expect(
      isProviderAllowed({ id: 'p-1', kind: 'openai', baseUrl: 'https://api.openai.com/v1' })
    ).toBe(true)
    expect(
      isProviderAllowed({ id: 'p-2', kind: 'openai', baseUrl: 'https://example.com/v1' })
    ).toBe(false)
  })
})

describe('normalizeProviderModels', () => {
  it('returns an empty list for non-array input', () => {
    expect(normalizeProviderModels('openai', 'https://api.openai.com/v1', null)).toEqual([])
  })

  it('trims names and drops duplicates and empties', () => {
    const models = normalizeProviderModels('openai', 'https://example.com/v1', [
      '  alpha ',
      'alpha',
      '',
      'beta'
    ])
    expect(models.map((model) => model.name)).toEqual(['alpha', 'beta'])
  })

  it('rounds positive maxCtx and ignores invalid values', () => {
    const models = normalizeProviderModels('openai', 'https://example.com/v1', [
      { name: 'a', maxCtx: 1024.7 },
      { name: 'b', maxCtx: -5 }
    ])
    expect(models).toEqual([
      { name: 'a', maxCtx: 1025 },
      { name: 'b', maxCtx: DEFAULT_MODEL_MAX_CTX }
    ])
  })

  it('derives maxCtx from the preset when the model matches', () => {
    const models = normalizeProviderModels('openai', 'https://api.openai.com/v1', ['gpt-6.2-astra'])
    expect(models[0].maxCtx).toBe(922000)
  })
})

describe('formatMaxCtx', () => {
  it('formats millions and thousands compactly', () => {
    expect(formatMaxCtx(1000000)).toBe('1M')
    expect(formatMaxCtx(922000)).toBe('922K')
    expect(formatMaxCtx(128000)).toBe('128K')
    expect(formatMaxCtx(1500)).toBe('1.5K')
    expect(formatMaxCtx(999)).toBe('999')
  })

  it('returns an empty string for invalid input', () => {
    expect(formatMaxCtx(0)).toBe('')
    expect(formatMaxCtx(-1)).toBe('')
    expect(formatMaxCtx(Number.NaN)).toBe('')
  })
})

describe('findSubAgent', () => {
  it('resolves a sub-agent id case-insensitively and trims input', () => {
    expect(findSubAgent('explore')?.id).toBe('explore')
    expect(findSubAgent('  GENERAL ')?.id).toBe('general')
  })

  it('returns undefined for unknown ids', () => {
    expect(findSubAgent('nope')).toBeUndefined()
  })

  it('never exposes task as a sub-agent tool, preventing recursion', () => {
    for (const agent of SUBAGENT_DEFINITIONS) {
      expect(agent.tools).not.toContain('task')
    }
  })

  it('only lists tools that exist in TOOL_DEFINITIONS', () => {
    const known = new Set(TOOL_DEFINITIONS.map((tool) => tool.name))
    for (const name of SUBAGENT_TOOLS) {
      expect(known.has(name)).toBe(true)
    }
  })
})
