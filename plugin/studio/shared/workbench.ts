// DSH adds session, delivery and runtime fields to the original Studio view models.
import type * as Studio from '../../../src/types/superagent.ts'
export type * from '../../../src/types/superagent.ts'

export interface ContextPressure {
  used: number
  limit: number
  percent: number
}

export interface SessionModel { provider: string; model: string; reasoningEffort?: string }
export interface ModelCatalog {
  default?: SessionModel | null
  taskDefault?: SessionModel | null
  groups: { id: string; models: { id: string; name: string; reasoning?: { efforts?: { id: string; name?: string }[] } }[] }[]
}

export interface TeamMember extends Studio.TeamMember {
  configuredModel?: SessionModel
  sessionModel?: SessionModel | null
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
  hostEffort?: string | null
  connectors: SourceConnector[]
}

export const studioPreferenceDefaults = {
  defaultPermission: 'follow_dsh',
  defaultExecutionMode: 'serial_shared',
  maxReworkRounds: 3,
  blockNativeSubagents: true,
  autoRetryTransient: true,
} as const
