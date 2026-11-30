import type { ProviderKind } from './types'

export type TokenizerEncoding = 'cl100k_base' | 'o200k_base'

type TokenCounter = (text: string, options?: { allowedSpecial: 'all' }) => number

const ENCODE_OPTIONS = { allowedSpecial: 'all' as const }

const counters = new Map<TokenizerEncoding, Promise<TokenCounter>>()

export function resolveTokenizer(kind: ProviderKind, model: string): TokenizerEncoding {
  const name = model.trim().toLowerCase()
  if (kind === 'anthropic') return 'cl100k_base'
  if (name.startsWith('gpt-3.5') || name === 'gpt-4' || name.startsWith('gpt-4-0')) {
    return 'cl100k_base'
  }
  return 'o200k_base'
}

function loadCounter(encoding: TokenizerEncoding): Promise<TokenCounter> {
  const cached = counters.get(encoding)
  if (cached) return cached
  const loading =
    encoding === 'cl100k_base'
      ? import('gpt-tokenizer/encoding/cl100k_base').then((module) => module.countTokens)
      : import('gpt-tokenizer/encoding/o200k_base').then((module) => module.countTokens)
  counters.set(encoding, loading)
  return loading
}

export async function countTokens(
  kind: ProviderKind,
  model: string,
  text: string
): Promise<number> {
  if (!text) return 0
  try {
    const counter = await loadCounter(resolveTokenizer(kind, model))
    return counter(text, ENCODE_OPTIONS)
  } catch {
    return Math.ceil(text.length / 4)
  }
}

export async function countMessageTokens(
  kind: ProviderKind,
  model: string,
  messages: { content: string }[]
): Promise<number> {
  if (messages.length === 0) return 0
  try {
    const counter = await loadCounter(resolveTokenizer(kind, model))
    let total = 0
    for (const message of messages) {
      total += counter(message.content, ENCODE_OPTIONS) + 4
    }
    return total
  } catch {
    let chars = 0
    for (const message of messages) chars += message.content.length
    return Math.ceil(chars / 4) + messages.length * 4
  }
}
