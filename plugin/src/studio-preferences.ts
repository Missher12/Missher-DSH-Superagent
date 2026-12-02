import { z } from 'zod'
import { record } from './kv.ts'
export { studioPreferenceDefaults } from '../studio/shared/workbench.ts'

export const studioPrefs = record<StudioPrefs>('studio:preferences')
export const Prefs = z
  .object({
    defaultPermission: z.enum(['follow_dsh', 'read_only', 'workspace_write', 'full_auto']),
    defaultExecutionMode: z.enum(['serial_shared', 'git_parallel']),
    maxReworkRounds: z.number().int().min(1).max(8),
    blockNativeSubagents: z.literal(true).default(true),
    autoRetryTransient: z.boolean().default(true),
  })
  .strict()
type StudioPrefs = z.infer<typeof Prefs>
