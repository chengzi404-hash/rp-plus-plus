import { isProviderAllowed } from '../../shared/config'
import type { CompleteArgs, ProviderResult } from '../../shared/types'
import { anthropicComplete } from './anthropic'
import { openaiComplete } from './openai'
import { responsesComplete } from './responses'

export function complete(args: CompleteArgs): Promise<ProviderResult> {
  if (!isProviderAllowed(args.provider)) {
    return Promise.reject(
      new Error(
        `Provider "${args.provider.name}" is not allowed. Use a whitelisted provider or configure CUSTOM_API_ENDPOINT / CUSTOM_API_KEY / CUSTOM_API_PROTOCOL.`
      )
    )
  }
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
