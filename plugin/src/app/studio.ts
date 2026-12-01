import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { ticketStage, latestReport, type Ticket } from '../core/index.ts'
import { workerSessionId } from '../executor/dsh.ts'
import { memberEvents } from '../teams/local.ts'
import { latestDelivery } from '../teams/delivery.ts'
import { record } from '../kv.ts'
import type { RoleModel } from '../policy.ts'
import type { TeamView, TeamMemberView, DeliveryRecord } from '../teams/contracts.ts'
import type { HttpHost } from './http.ts'
import type {
  TeamProject,
  TeamMember,
  ModelConfig,
  DeliverableFile,
  InterfaceCheck,
} from '../../studio/shared/workbench.ts'

export const studioArchive = record<string[]>('studio:archive')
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
export const hostModel = (m?: RoleModel | null): ModelConfig => ({
  modelId: m ? JSON.stringify([m.provider, m.model]) : 'dsh-default',
  effort: m?.reasoningEffort === 'high' || m?.reasoningEffort === 'low' ? m.reasoningEffort : 'medium',
})
const clock = (iso: string) => new Date(iso).toLocaleTimeString('zh-CN', { hour12: false })
const status = {
  planned: 'waiting',
  queued: 'waiting',
  working: 'running',
  waiting: 'waiting',
  attention: 'blocked',
  failed: 'blocked',
  finished: 'completed',
  stopped: 'stopped',
} as const
const permission = (v?: string) =>
  v === 'read-only'
    ? 'read_only'
    : v === 'workspace-write'
      ? 'workspace_write'
      : v === 'danger-full-access'
        ? 'full_auto'
        : 'follow_dsh'

function project(team: TeamView, source: string | undefined): TeamProject {
  const reviews = team.workflow?.reviews ?? []
  const rows: TeamMemberView[] = [
    {
      id: '$commander',
      name: '总执行',
      instructions: team.instructions,
      role: 'coordinator',
      state: 'planned',
      dependencies: [],
      summary: '',
      tools: [],
      events: [],
      retry: false,
      ...team.commander,
      sessionId: team.commanderSessionId,
    },
    ...team.members,
  ]
  const name = (id: string) => rows.find((m) => m.id === id)?.name ?? id
  const members: TeamMember[] = rows.map((m) => ({
    id: m.id,
    configuredModel: m.plan?.model,
    originalModel: hostModel(m.model ?? team.model),
    branchPaused: team.pausedBranches?.includes(m.id),
    name: m.name,
    sessionId: m.sessionId,
    ticketId: m.ticketId,
    instructions:
      m.id === '$commander'
        ? (team.roleNotes?.commander ?? m.instructions)
        : m.id === 'coordinator'
          ? (team.roleNotes?.planner ?? m.instructions)
          : m.instructions,
    parentId: m.id === '$commander' ? null : (m.parentId ?? '$commander'),
    responsibility:
      m.id === '$commander'
        ? 'commander'
        : m.id === 'coordinator'
          ? 'planner'
          : (m.responsibility ?? 'implementer'),
    dependencies:
      m.id === '$commander'
        ? []
        : m.id === 'coordinator'
          ? ['$commander']
          : m.dependencies.length
            ? m.dependencies
            : [m.parentId ?? 'coordinator'],
    status: m.running ? 'running' : status[m.state],
    model: hostModel(m.model ?? team.model),
    worktreeBranch: m.branch,
    lastTool: m.tools[0]?.name,
    deliveredFilesCount: m.delivery?.files.length ?? 0,
    reworkCount: reviews.filter((r) => r.decision === 'revise' && r.targets.includes(m.id)).length,
    contextPercent: 0,
    updatedAt: clock(m.events[0]?.at ?? team.updatedAt),
    messages: m.events.map((e) => ({
      id: e.id,
      role: 'system',
      senderLabel: m.name,
      timestamp: clock(e.at),
      content: e.summary,
    })),
  }))
  const events: TeamProject['events'] = [...(team.timeline ?? [])].reverse().map((e) => ({
    id: e.id,
    timestamp: clock(e.at),
    category: e.kind === 'review' ? 'review' : e.kind === 'controls' ? 'policy' : 'dispatch',
    title: e.kind === 'review' ? '独立审查' : e.kind === 'blocked' ? '需要处理' : '执行记录',
    detail: e.detail,
  }))
  const files = new Map<string, DeliverableFile>(),
    checks: InterfaceCheck[] = []
  const addDelivery = (id: string, label: string, record: DeliveryRecord) => {
    for (const f of record.files)
      if (f.exists)
        files.set(f.path, {
          path: f.path,
          memberId: id,
          memberName: label,
          changeType: 'report',
          linesAdded: 0,
          linesRemoved: 0,
          updatedAt: clock(record.at),
          language: f.path.split('.').pop() ?? '',
          content: '',
          downloadPath: 'local/teams/' + team.id + '/download?path=' + encodeURIComponent(f.path),
        })
    for (const [n, c] of record.checks.entries())
      checks.push({
        id: record.assignmentId + '-' + n,
        name: c.command,
        command: c.command,
        status: c.outcome === 'not-run' ? 'pending' : c.outcome,
        memberName: label,
        runAt: clock(record.at),
        output: c.details,
      })
  }
  for (const d of team.deliveries) addDelivery(d.memberId, d.name, d.record)
  if (team.finalDelivery) addDelivery('$commander', '总执行', team.finalDelivery.record)
  for (const c of team.interfaceChecks ?? [])
    if (!checks.some((x) => x.command === c.command))
      checks.push({
        id: c.id,
        name: c.name,
        command: c.command,
        status: c.failed?.length ? 'failed' : c.passed.length ? 'passed' : 'pending',
        memberName: c.reviewers.map(name).join('、'),
        runAt: '',
        output: '',
      })
  const phase =
    team.state === 'stopped'
      ? 'stopped'
      : team.state === 'failed' || team.state === 'attention'
        ? 'paused'
        : team.phase === 'creating'
          ? 'planning'
          : (team.phase ?? 'working')
  return {
    id: team.id,
    kind: 'team',
    code: team.id.slice(0, 8),
    name: team.title,
    objective: team.instructions,
    phase,
    revision: team.planRevision,
    executionMode: team.git ? 'git_parallel' : 'serial_shared',
    workspaceName: basename(team.directory ?? ''),
    directory: team.directory ?? '',
    permission: permission(team.permissionPreset),
    maxReworkRounds: team.maxRounds ?? 3,
    currentReworkRound: Math.max(0, (team.workflow?.round ?? 1) - 1),
    pauseReason: team.error ?? team.workflow?.halted,
    needsAction: phase === 'draft' ? 'confirm' : phase === 'paused' ? 'supplement' : undefined,
    createdAt: team.createdAt,
    updatedAt: clock(team.updatedAt),
    defaultModel: hostModel(team.model),
    members,
    reworkArcs: reviews
      .filter((r) => r.decision === 'revise')
      .flatMap((r) =>
        r.targets.map((toId) => ({
          id: r.assignmentId + toId,
          fromId: r.reviewerId,
          toId,
          count: 1,
          reason: r.reason,
          active: team.workflow?.pendingReview?.assignmentId === r.assignmentId,
        })),
      ),
    deliverables: [...files.values()],
    interfaceChecks: checks,
    unverifiedNotes: team.completion?.unverified ?? [],
    events,
    roomMessages: [
      ...team.handoffs.map((h) => ({
        id: h.id,
        fromName: name(h.from),
        toName: name(h.to),
        kind: 'handoff' as const,
        timestamp: h.at,
        content: '交接分工与交付记录',
      })),
      ...reviews.map((r) => ({
        id: r.assignmentId,
        fromName: name(r.reviewerId),
        toName: r.targets.map(name).join('、'),
        kind: r.decision === 'pass' ? ('review_pass' as const) : ('review_return' as const),
        timestamp: r.at,
        content: r.reason,
      })),
      ...rows.flatMap((m) =>
        m.events.map((e) => ({
          id: m.id + e.id,
          fromName: m.name,
          kind: 'update' as const,
          timestamp: e.at,
          content: e.summary,
        })),
      ),
    ]
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .map((e) => ({ ...e, timestamp: clock(e.timestamp) })),
    finalSummary: team.finalDelivery?.summary,
    sourceDelivery: team.sourceDelivery
      ? {
          ...team.sourceDelivery,
          source: source === 'feishu' || source === 'github' || source === 'mcp' ? source : 'local',
          targetLabel: source ?? '来源工单',
        }
      : undefined,
  }
}
function single(runtime: Pick<HttpHost, 'store'>, t: Ticket): TeamProject {
  const s = ticketStage(t),
    id = t.id,
    data = latestDelivery(runtime.store, t)
  const finished = t.ended?.outcome === 'completed' || t.ended?.outcome === 'merged'
  const events = memberEvents(t)
  const result = project(
    {
      id,
      title: t.title,
      name: t.title,
      instructions: runtime.store.triggers.get(t.origin.triggerId)?.text ?? t.title,
      state: t.ended ? (finished ? 'completed' : 'stopped') : s.stage === 'person' ? 'attention' : 'working',
      phase: t.ended ? 'completed' : 'working',
      directory: t.execution?.directory,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      completedMembers: 0,
      memberCount: 1,
      summary: latestReport(t)?.summary ?? '',
      members: [],
      commanderSessionId: t.assignments.some((a) => a.startedAt) ? workerSessionId(id) : undefined,
      commander: {
        ticketId: id,
        events,
        state: t.ended
          ? finished
            ? 'finished'
            : 'stopped'
          : s.stage === 'person'
            ? 'attention'
            : 'action' in s && s.action === 'queued'
              ? 'queued'
              : 'working',
        tools: [],
      },
      timeline: events
        .toReversed()
        .map((e) => ({ id: e.id, at: e.at, kind: 'phase', detail: e.summary || '执行会话已启动' })),
      handoffs: [],
      deliveries: data ? [{ memberId: '$commander', name: '执行', record: data }] : [],
    },
    undefined,
  )
  result.kind = 'single'
  result.members[0]!.name = '执行'
  result.members[0]!.responsibility = 'implementer'
  for (const message of result.roomMessages) message.fromName = '执行'
  for (const message of result.members[0]!.messages) message.senderLabel = '执行'
  for (const f of result.deliverables) f.downloadPath = f.downloadPath!.replace('/teams/', '/tasks/')
  result.finalSummary = t.ended ? latestReport(t)?.summary : undefined
  return result
}
export function studioSnapshot(runtime: Pick<HttpHost, 'store' | 'teams'>) {
  const tickets = runtime.store.tickets.list(),
    byId = new Map(tickets.map((t) => [t.id, t]))
  const hidden = runtime.teams?.ticketIds() ?? new Set<string>()
  const teams = (runtime.teams?.studioViews() ?? []).map((t) => {
    if (t.sourceTicketId) hidden.add(t.sourceTicketId)
    const ticket = t.sourceTicketId && byId.get(t.sourceTicketId)
    return project(t, ticket ? runtime.store.triggers.get(ticket.origin.triggerId)?.source : undefined)
  })
  const archived = new Set(runtime.store.get(studioArchive) ?? [])
  return [...teams, ...tickets.filter((t) => !hidden.has(t.id)).map((t) => single(runtime, t))]
    .filter((t) => !archived.has(t.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
export function studioChanges(runtime: Pick<HttpHost, 'store' | 'teams'>, input: unknown) {
  const known = z.record(z.string().max(200), z.string().max(64)).parse(input)
  const rows: TeamProject[] = [],
    versions: Record<string, string> = {}
  for (const item of studioSnapshot(runtime)) {
    const version = createHash('sha256').update(JSON.stringify(item)).digest('base64url')
    versions[item.id] = version
    if (known[item.id] !== version) rows.push(item)
  }
  return { rows, versions, hostMemoryMb: Math.round(process.memoryUsage.rss() / 1048576) }
}
export function studioSpaces(runtime: HttpHost) {
  return (runtime.local?.workspaces() ?? []).map((w) => ({
    ...w,
    isRootTaskDir: w.protected,
    isGitRepo: existsSync(join(w.directory, '.git')),
    lastUsedAt: '',
  }))
}
