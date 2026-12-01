// DSH adds session, delivery and runtime fields to the original Studio view models.
import type * as Studio from '../../../src/types/superagent.ts'
export type * from '../../../src/types/superagent.ts'

export interface ContextPressure {
  used: number
  limit: number
  percent: number
}

export interface TeamMember extends Studio.TeamMember {
  configuredModel?: { provider: string; model: string; reasoningEffort?: string }
  originalModel?: Studio.ModelConfig
  branchPaused?: boolean
  pressure?: ContextPressure
  sessionId?: string
  ticketId?: string
}

export interface DeliverableFile extends Studio.DeliverableFile {
  downloadPath?: string
}

export interface TeamProject extends Studio.TeamProject {
  members: TeamMember[]
  deliverables: DeliverableFile[]
  revision?: number
  sampledAt?: number
  syncMs?: number
  hostMemoryMb?: number
}

export interface SourceConnector extends Studio.SourceConnector {
  problem?: string
}

export interface AppSettings extends Studio.AppSettings {
  connectors: SourceConnector[]
}
