import { describe, expect, it } from 'vitest'
import { countMessageTokens, countTokens, resolveTokenizer } from './tokenizer'

describe('resolveTokenizer', () => {
  it('uses cl100k_base for Anthropic models', () => {
    expect(resolveTokenizer('anthropic', 'claude-sonnet-5-5')).toBe('cl100k_base')
  })

  it('uses cl100k_base for legacy OpenAI models', () => {
    expect(resolveTokenizer('openai', 'gpt-4')).toBe('cl100k_base')
    expect(resolveTokenizer('openai', 'gpt-3.5-turbo')).toBe('cl100k_base')
    expect(resolveTokenizer('openai', 'GPT-4-0613')).toBe('cl100k_base')
  })

  it('uses o200k_base for modern models and the responses protocol', () => {
    expect(resolveTokenizer('openai', 'gpt-6.2-astra')).toBe('o200k_base')
    expect(resolveTokenizer('responses', 'gpt-4o')).toBe('o200k_base')
  })
})

describe('countTokens', () => {
  it('returns zero for empty text', async () => {
    expect(await countTokens('openai', 'gpt-6.2-astra', '')).toBe(0)
  })

  it('counts a non-empty string', async () => {
    const count = await countTokens('openai', 'gpt-6.2-astra', 'hello world')
    expect(count).toBeGreaterThan(0)
  })
})

describe('countMessageTokens', () => {
  it('returns zero for no messages', async () => {
    expect(await countMessageTokens('openai', 'gpt-6.2-astra', [])).toBe(0)
  })

  it('adds per-message overhead, so more messages cost more', async () => {
    const one = await countMessageTokens('openai', 'gpt-6.2-astra', [{ content: 'hi' }])
    const two = await countMessageTokens('openai', 'gpt-6.2-astra', [
      { content: 'hi' },
      { content: 'hi' }
    ])
    expect(two).toBeGreaterThan(one)
  })
})
