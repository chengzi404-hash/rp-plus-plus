import type { SessionMessage } from '../../../../shared/types'

export type { ToolRun, ToolRunStatus } from '../../../../shared/types'

export type UIMessage = SessionMessage

export interface ModelOption {
  providerId: string
  providerName: string
  model: string
}
