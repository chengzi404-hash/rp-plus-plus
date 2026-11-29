import type { CompleteArgs, ProviderResult } from '../../shared/types'
import { anthropicComplete } from './anthropic'
import { openaiComplete } from './openai'
import { responsesComplete } from './responses'

export function complete(args: CompleteArgs): Promise<ProviderResult> {
  switch (args.provider.kind) {
    case 'anthropic':
      return anthropicComplete(args)
    case 'openai':
      return openaiComplete(args)
    case 'responses':
      return responsesComplete(args)
    default:
      return Promise.reject(new Error(`Unsupported provider kind: ${args.provider.kind}`))
  }
}
