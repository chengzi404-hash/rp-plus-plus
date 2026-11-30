import type { ReactNode } from 'react'
import type { SessionMessage, ToolCall } from '../../../../shared/types'

export type { ToolRun, ToolRunStatus } from '../../../../shared/types'

export type UIMessage = SessionMessage

export interface ApprovalRequest {
  requestId: string
  call: ToolCall
}

export interface ComboboxOption {
  value: string
  label: string
  group?: string
  hint?: string
  icon?: ReactNode
}

export interface ModelOption {
  providerId: string
  providerName: string
  model: string
  maxCtx: number
}

export interface ComposerNotice {
  text: string
  error?: boolean
}
