/** Loopback-only management HTTP routes with same-origin enforcement for the web panel. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createReadStream } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { z } from 'zod'
import { LOCAL_BOARD_COLUMNS, THREAD_FILTERS, TICKET_FILTERS, type Api, type ApiResponse, type RouteParams } from './api.ts'
import { Prefs, studioPreferenceDefaults, studioPrefs } from '../studio-preferences.ts'
import { studioArchive, studioChanges, studioSnapshot, studioSpaces, studioTeam } from './studio.ts'
import { decompose } from './studio-planning.ts'
import { sourceSkills } from './context.ts'
import { PromptConflict, SKILL_NAME, SKILL_PREFIX, TEAM_SECTIONS, builtInBase, builtInParts, defaultPrompts, savePrompts, type Prompts }
  from './prompts.ts'
import { policyVersion, RoleModelSchema } from '../policy.ts'
import { SettingsConflict, type Settings } from './settings.ts'
import { SetupError, type SetupProblem } from '../setup.ts'
import { UserError, type EngineForPeople, type Ticket } from '../core/index.ts'
import type { Deployment, Machine } from '../deployment.ts'
import { workerSessionId, type DshExecutor } from '../executor/dsh.ts'
import type { Health } from '../sources/host.ts'
import type { SourceRegistry } from '../sources/registry.ts'
import type { Sessions } from './sessions.ts'
import type { Store } from './store.ts'
import type { TextCache } from './cache.ts'
import type { LinkTarget, ViewHost } from './views/records.ts'
import type { Variable } from './execution-environment.ts'
import { policyHistory } from './settings-history.ts'
import { overview } from './views/overview.ts'
import { settingsView } from './views/settings.ts'
import { sourcesStatus, type SetupState } from './views/sources.ts'
import { decisionList, search, threadDetail, threadList } from './views/threads.ts'
import { executorLoad, localBoard, ticketDetail, ticketList } from './views/tickets.ts'
import { LocalRequestSchema, LocalTaskError, localMessages, type LocalTasks } from '../sources/local.ts'
import { WorkspaceError, workspaceOf } from '../executor/workspace.ts'
import { McpClientRequest, McpTaskError, type McpTasks } from '../sources/mcp.ts'
import type { WorkbenchView } from './views/workbench.ts'
import { TeamMemberSchema, TeamRequestSchema, TeamPreparationSchema, TeamEditSchema } from '../teams/contracts.ts'
import type { LocalTeams } from '../teams/local.ts'
import { latestDelivery } from '../teams/delivery.ts'
import { FeishuConnectError, FeishuConnectSchema } from './feishu-connect.ts'

export interface HttpHost {
  connectFeishu(request: Api['POST feishu/connect']['body']): Promise<ApiResponse<'POST feishu/connect'>>
  workbench(session?: string, team?: string): WorkbenchView
  readonly local?: LocalTasks | undefined
  readonly mcp?: McpTasks | undefined
  readonly teams?: LocalTeams | undefined
  readonly store: Store
  /** Feishu message links resolved since startup, used by search to match AppLink URLs. */
  readonly sourceLinks: Pick<TextCache, 'entries'>
  readonly sources: SourceRegistry
  readonly prompts: Pick<Prompts, 'current' | 'version' | 'history' | 'preview' | 'save' | 'defaultChanged' | 'defaults'>
  readonly sessions: Pick<Sessions, 'status' | 'notify' | 'delivery' | 'model' | 'selectModel' | 'capabilities'>
  readonly settings: Pick<Settings, 'view' | 'save' | 'pause' | 'sync' | 'refreshLabels'>
  readonly engine: EngineForPeople
  readonly executor: Pick<DshExecutor, 'activeCount'>
  readonly health: Record<string, Health>
  readonly machine: Machine
  readonly masterId: string
  /** Resolves once startup finishes or setup determines what is still missing. */
  readonly ready: Promise<void>
  /** Resolved deployment; throws if read while waiting for setup (`!configured()`). */
  readonly deployment: Deployment
  readonly setupProblem?: SetupProblem | undefined
  readonly feishuProblem?: SetupProblem | undefined
  readonly githubProblem?: SetupProblem | undefined
  configured(): boolean
  links(): LinkTarget
  ticketEnvironment(ticket: Ticket): Variable[]
  checkSetup(): void
  requestPass(): void
  models(): Promise<ApiResponse<'GET models'>>
}
/**
 * Represents a client-facing 400 or 404 error raised during management route parsing or lookup.
 * Route handlers throw it when request bodies are malformed or target records are missing, and registerHttp serializes its status and message in the HTTP response.
 */
class RouteError extends Error { constructor(readonly status: 400 | 404, message: string) { super(message) } }
async function readBody(req: IncomingMessage, maxBytes = 128 * 1024): Promise<unknown> {
  let size = 0; const chunks: Buffer[] = []
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk); size += bytes.length
    if (size > maxBytes) throw new RouteError(400, `Request exceeds ${maxBytes} bytes`)
    chunks.push(bytes)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown }
  catch { throw new RouteError(400, 'The request body is not JSON') }
}
function json(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(value))
}
export function sameOrigin(req: Pick<IncomingMessage, 'headers'>, port: number): boolean {
  const host = req.headers.host
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return false
  return req.headers['x-orchestrator-request'] === '1' && (req.headers.origin === undefined || req.headers.origin === `http://${host}`)
}
/** Maps errors to HTTP status codes and structured payloads that the panel localizes in the interface language. */
function failure(error: unknown): [number, Record<string, unknown>] {
  if (error instanceof FeishuConnectError) return [error.status, { error: error.message }]
  if (error instanceof McpTaskError) return [error.status, { error: error.message }]
  if (error instanceof LocalTaskError || error instanceof WorkspaceError) return [400, { error: error.message }]
  if (error instanceof z.ZodError) {
    const issues = error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message }))
    return [400, { error: `Invalid settings: ${issues.map(issue => issue.path).join(', ')}`, issues }]
  }
  if (error instanceof SetupError) return [400, { error: error.message, setup: error.problem }]
  if (error instanceof RouteError) return [error.status, { error: error.message }]
  if (error instanceof UserError) return [error.missing ? 404 : 400, { error: error.message, code: error.code, values: error.values }]
  if (error instanceof SettingsConflict || error instanceof PromptConflict) return [409, { error: error.message }]
  return [500, { error: error instanceof Error ? error.message : String(error) }]
}

function machineView({ stateDir, promptMaxChars, admissionContextMaxPages, admissionContextTimeoutMs }: Machine) {
  return { stateDir, promptMaxChars: promptMaxChars.get(), admissionContextMaxPages: admissionContextMaxPages.get(),
    admissionContextTimeoutMs: admissionContextTimeoutMs.get() }
}
function setupView(runtime: HttpHost) {
  const resolved = runtime.configured() ? runtime.deployment : undefined
  return {
    machine: machineView(runtime.machine), problem: runtime.setupProblem ?? null, feishuProblem: runtime.feishuProblem ?? null,
    ...(runtime.githubProblem ? { githubProblem: runtime.githubProblem } : {}),
    mode: runtime.machine.mode ?? 'github',
    accounts: resolved?.github ? { repository: resolved.repository, agent: resolved.github.login, feishu: resolved.feishu ? { appId: resolved.feishu.appId, brand: resolved.feishu.brand, botId: resolved.feishu.botId, name: resolved.feishu.name } : null } : null,
  }
}
/** Build the `/orchestrator/api/state` response consumed by the management panel and `scripts/dsh-superagent status` (`docs/006-deployment.md`). */
export function stateView(runtime: HttpHost) {
  const settings = runtime.store.settings()
  return { setup: setupView(runtime), load: { ...executorLoad(runtime.store, runtime.executor.activeCount()),
    maxWorkers: settings.executor.maxWorkers },
    masterId: runtime.masterId, paused: settings.paused, health: runtime.health }
}
const views = (runtime: HttpHost): ViewHost => ({ store: runtime.store, sources: runtime.sources, links: runtime.links(),
  sessionId: ticket => {
    const target = runtime.teams?.target(ticket.id), team = target && runtime.teams!.get(target.team)
    return team?.sourceTicketId === ticket.id ? team.commander?.sessionId ?? team.members.find(member => member.role === 'coordinator')?.sessionId ?? '' : undefined
  } })
const setupState = (runtime: HttpHost): SetupState => ({ deployment: runtime.configured() ? runtime.deployment : undefined,
  problem: runtime.setupProblem, feishuProblem: runtime.feishuProblem, githubProblem: runtime.githubProblem })
export type StateView = ReturnType<typeof stateView>
/** Builds a ticket's detail view; `environment` is empty while waiting for setup because it requires the resolved deployment. */
function ticketPage(runtime: HttpHost, id: string) {
  const detail = ticketDetail(views(runtime), id), ticket = runtime.store.tickets.get(id)
  if (!detail || !ticket) throw new RouteError(404, 'Ticket not found')
  const target = runtime.teams?.target(id), team = target && runtime.teams!.get(target.team)
  const planner = team?.sourceTicketId === id ? team.members.find(member => member.role === 'coordinator') : undefined
  return { ...detail, ...(team?.sourceTicketId === id ? { assignments: detail.assignments.map(run => ({ ...run, ref: undefined })) } : {}), local: !!workspaceOf(runtime.store, ticket),
    deliveryReport: planner?.delivery ?? latestDelivery(runtime.store, ticket),
    messages: localMessages(runtime, id), environment: runtime.configured() ? runtime.ticketEnvironment(ticket) : [] }
}
export type TicketPageView = ReturnType<typeof ticketPage>
function promptsView(runtime: HttpHost, revision: number | undefined, offset: number) {
  const current = runtime.prompts.current()
  const shown = revision === undefined || revision === current.revision ? current : runtime.prompts.version(revision)
  // Each built-in part with the key of its text, which an override records as its base, and for the overrides shown whose
  // built-in text changed since, the text they were edited from when known.
  const parts = Object.entries(builtInParts()).map(([key, part]) => ({ key, ...part, base: builtInBase(part.text) }))
  return { masterId: runtime.masterId, current: shown, defaults: runtime.prompts.defaults(), sections: TEAM_SECTIONS, skillName: SKILL_NAME.source,
    builtin: Object.keys(sourceSkills), skillPrefix: SKILL_PREFIX, parts, defaultChanged: runtime.prompts.defaultChanged(shown.config),
    ...runtime.sessions.status(), ...runtime.prompts.history(offset) }
}
export type PromptsView = ReturnType<typeof promptsView>

interface Input<K extends keyof Api> {
  params: RouteParams<K>; query: Record<string, string>; body: (maxBytes?: number) => Promise<unknown>
}
type Routes = { [K in keyof Api]: (input: Input<K>) => ApiResponse<K> | Promise<ApiResponse<K>> }
const offset = z.coerce.number().int().nonnegative().catch(0)
const limit = (fallback: number, max: number) => z.coerce.number().int().positive().catch(fallback).transform(value => Math.min(max, value))
const TicketsQuery = z.object({ state: z.enum(TICKET_FILTERS).catch('open'), offset, limit: limit(20, 1000) })
const LocalBoardQuery = z.object({ column: z.enum(LOCAL_BOARD_COLUMNS), q: z.string().trim().max(200).default(''), offset,
  limit: limit(20, 1000) })
const ThreadsQuery = z.object({ filter: z.enum(THREAD_FILTERS).catch('subscribed'), offset, limit: limit(20, 1000) })
const ThreadQuery = z.object({ limit: limit(50, 100), before: z.string().optional(), around: z.string().optional() })
const DecisionsQuery = z.object({ kind: z.string().default(''), window: z.literal('24h').optional().catch(undefined), offset,
  limit: limit(30, 200) })
const count = z.coerce.number().int().nonnegative()
const PromptsQuery = z.object({ revision: count.optional(), offset: count.default(0) })
const SourceBlock = z.templateLiteral(['source:', z.string().regex(/^[a-z][a-z0-9-]*$/)])
const SettingsBlockSchema = z.union([z.enum(['policy', 'eval', 'executor']), SourceBlock])
const SaveRequest = z.object({ value: z.unknown(), revision: z.number().int().nonnegative() })

function routes(runtime: HttpHost): Routes {
  const { store } = runtime
  const mcp = () => { if (!runtime.mcp) throw new RouteError(404, 'MCP task intake is not enabled'); return runtime.mcp }
  const teams = () => { if (!runtime.teams) throw new RouteError(404, '团队任务尚未启用'); return runtime.teams }
  const ticket = (id: string) => { if (!store.tickets.get(id)) throw new RouteError(404, 'Ticket not found'); return id }
  const promptBody = (input: { body: (maxBytes?: number) => Promise<unknown> }) => input.body(4 * runtime.machine.promptMaxChars.get() + 4096)
  const prepareTeam = async (body: (maxBytes?: number) => Promise<unknown>) =>
    teams().prepare(TeamPreparationSchema.parse(await body(256 * 1024)))
  return {
    'GET local/workbench': ({ query }) => { if (!runtime.local) throw new RouteError(404, 'Local mode is not enabled'); return runtime.workbench(query.session, query.team) },
    'POST local/teams': async ({ body }) => teams().create(TeamRequestSchema.parse(await body(256 * 1024))),
    'POST local/teams/prepare': ({ body }) => prepareTeam(body),
    'POST studio/prepare': async ({ body }) => studioTeam(await prepareTeam(body)),
    'PUT local/teams/:id/plan': async ({ params, body }) => teams().updatePlan(params.id, TeamEditSchema.parse(await body(256 * 1024))),
    'POST local/teams/:id/members': async ({ params, body }) => teams().addMember(params.id, TeamMemberSchema.parse(await body(64 * 1024))),
    'GET local/tasks/:id/workbench': ({ params }) => {
      if (!runtime.local) throw new RouteError(404, 'Local mode is not enabled')
      if (!runtime.store.tickets.get(params.id)) throw new RouteError(404, '找不到这个任务')
      return teams().target(params.id) ?? { session: workerSessionId(params.id) }
    },
    'GET local/tasks/:id/file': ({ params, query }) => {
      if (!runtime.local) throw new RouteError(404, 'Local mode is not enabled')
      return runtime.local.file(params.id, query.path ?? '')
    },
    'GET local/teams/:id': ({ params, query }) => teams().get(params.id, query.history === 'all'),
    'PUT local/teams/:id/acceptance': async ({ params, body }) => teams().controls(params.id, await body(64 * 1024) as Api['PUT local/teams/:id/acceptance']['body']),
    'GET local/teams/:id/file': ({ params, query }) => teams().file(params.id, query.path ?? ''),
    'POST local/teams/:id/stop': ({ params }) => teams().stopTeam(params.id),
    'POST local/teams/:id/retry': ({ params }) => teams().retry(params.id),
    'POST local/teams/:id/delivery/retry': ({ params }) => teams().retryDelivery(params.id),
    'POST local/teams/:id/followup': async ({ params, body }) => {
      const request = z.object({ memberId: z.string().min(1), requestId: z.string().min(1).max(200), text: z.string().trim().min(1).max(64000) }).strict().parse(await body(256 * 1024))
      return teams().followup(params.id, request.memberId, request.requestId, request.text)
    },
    'GET local/sessions/:id/model': ({ params }) => { if (!runtime.local) throw new RouteError(404, 'Local mode is not enabled'); return runtime.sessions.model(params.id) },
    'PUT local/sessions/:id/model': async ({ params, body }) => { if (!runtime.local) throw new RouteError(404, 'Local mode is not enabled'); return runtime.sessions.selectModel(params.id, RoleModelSchema.nullable().parse(await body())) },
    'GET mcp': () => mcp().view(),
    'POST mcp/clients': async ({ body }) => mcp().createClient(McpClientRequest.parse(await body())),
    'PUT mcp/clients/:id': async ({ params, body }) => mcp().updateClient(params.id, McpClientRequest.parse(await body())),
    'POST mcp/clients/:id/token': ({ params }) => mcp().rotateToken(params.id),
    'POST mcp/clients/:id/test': async ({ params, body }) => {
      const request = z.object({ token: z.string().min(1).max(200), transport: z.enum(['stdio', 'http']) }).strict().parse(await body())
      return mcp().checkConnection(params.id, request.token, request.transport)
    },
    'POST mcp/clients/:id/enabled': async ({ params, body }) => mcp().setEnabled(params.id, z.object({ enabled: z.boolean() }).strict().parse(await body()).enabled),
    'DELETE mcp/clients/:id': ({ params }) => mcp().removeClient(params.id),
    'GET local/board': ({ query }) => {
      if (!runtime.local) throw new RouteError(404, 'Local task intake is not enabled')
      const { column, q, offset, limit } = LocalBoardQuery.parse(query)
      return localBoard(views(runtime), column, offset, limit, q, runtime.teams?.list().map(team => runtime.teams!.get(team.id)))
    },
    'GET local/workspaces': () => {
      if (!runtime.local) throw new RouteError(404, 'Local task intake is not enabled')
      return runtime.local.workspaces()
    },
    'GET local/workspaces/:id/git-mode': ({ params, query }) => teams().gitAvailability(params.id,
      z.object({ permissionPreset: z.string().max(200).optional() }).parse(query).permissionPreset),
    'GET local/capabilities': () => runtime.sessions.capabilities(),
    'GET local/permissions': () => {
      if (!runtime.local) throw new RouteError(404, 'Local task intake is not enabled')
      return runtime.local.permissions()
    },
    'POST local/workspaces': async ({ body }) => {
      if (!runtime.local) throw new RouteError(404, 'Local task intake is not enabled')
      const request = z.object({ directory: z.string().trim().min(1).max(4096), title: z.string().trim().min(1).max(80).optional() }).strict().parse(await body(32 * 1024))
      return runtime.local.addWorkspace(request.directory, request.title)
    },
    'DELETE local/workspaces/:id': ({ params }) => {
      if (!runtime.local) throw new RouteError(404, 'Local task intake is not enabled')
      return runtime.local.removeWorkspace(params.id)
    },
    'POST local/tasks': async ({ body }) => {
      if (!runtime.local) throw new RouteError(404, 'Local task intake is not enabled')
      return runtime.local.create(LocalRequestSchema.parse(await body(256 * 1024)))
    },
    'POST local/tasks/:id/followup': async ({ params, body }) => {
      if (!runtime.local) throw new RouteError(404, 'Local task intake is not enabled')
      const request = z.object({ requestId: z.string().min(1), text: z.string().min(1) }).strict().parse(await body(256 * 1024))
      return runtime.local.followup(params.id, request.requestId, request.text)
    },
    'GET state': () => stateView(runtime),
    'GET overview': () => overview(views(runtime), runtime.health, policyVersion(store.settings()),
      executorLoad(store, runtime.executor.activeCount()), runtime.setupProblem ?? runtime.githubProblem ?? runtime.feishuProblem),
    'GET search': ({ query }) => search(views(runtime), query.q ?? '', runtime.sourceLinks),
    'GET sources': () => sourcesStatus(views(runtime), runtime.health, setupState(runtime)),
    'GET settings': () => settingsView(store, runtime.sources, runtime.health, setupState(runtime), runtime.machine.stateDir),
    'POST feishu/connect': async ({ body }) => {
      const request = FeishuConnectSchema.parse(await body())
      const result = await runtime.connectFeishu(request)
      if (request.appSecret && !result.restarting) { runtime.checkSetup(); return { ...result, restarting: true } }
      return result
    },
    'POST sources/:id/labels': ({ params }) => runtime.settings.refreshLabels(params.id),
    'GET threads': ({ query }) => {
      const { filter, offset, limit } = ThreadsQuery.parse(query)
      return threadList(views(runtime), filter, offset, limit)
    },
    'GET threads/:key': ({ params, query }) => {
      const { limit, before, around } = ThreadQuery.parse(query)
      const detail = threadDetail(views(runtime), params.key, before, limit, around)
      if (!detail) throw new RouteError(404, 'Thread not found')
      return detail
    },
    'POST threads/:key/unsubscribe': async ({ params }) => {
      const removed = runtime.engine.unsubscribe(params.key)
      return { removed, thread: params.key, context_delivery: await runtime.sessions.delivery(`subscription:${params.key}`) }
    },
    'POST triggers/:id/requeue': ({ params }) => {
      const queued = runtime.engine.reevaluate(params.id)
      runtime.requestPass()
      return { queued }
    },
    'GET decisions': ({ query }) => {
      const { kind, window, offset, limit } = DecisionsQuery.parse(query)
      const since = window ? new Date(Date.now() - 86_400_000).toISOString() : ''
      return decisionList(views(runtime), kind.split(',').filter(Boolean), offset, limit, since)
    },
    'POST decisions/:id/dismiss': ({ params }) => { runtime.engine.dismiss(params.id); return { dismissed: true } },
    'GET tickets': ({ query }) => {
      const { state, offset, limit } = TicketsQuery.parse(query)
      return ticketList(views(runtime), state, offset, limit)
    },
    'GET tickets/:id': ({ params }) => ticketPage(runtime, params.id),
    'POST tickets/:id/retry': ({ params }) => { const id = ticket(params.id); runtime.engine.retryTicket(id); return { retried: true } },
    'POST tickets/:id/stop': ({ params }) => { const id = ticket(params.id); runtime.engine.stopTicket(id); return { stopped: true } },
    'POST executor/pause': async ({ body }) => runtime.settings.pause(z.object({ paused: z.boolean() }).parse(await body()).paused, 'panel'),
    'PUT settings/:block': async ({ params, body }) => {
      const block = SettingsBlockSchema.parse(params.block)
      const known = !block.startsWith('source:') || runtime.sources.instances().some(instance => `source:${instance.id}` === block)
      if (!known) throw new RouteError(404, 'Source not found')
      const request = SaveRequest.parse(await body())
      return runtime.settings.save(block, request.value, request.revision, 'panel')
    },
    'GET policy/history': () => policyHistory(store, runtime.sources, policyVersion(store.settings())),
    'POST policy-sync/:id': async ({ params }) => ({ policy: await runtime.settings.sync(params.id) }),
    'POST setup/check': () => { runtime.checkSetup(); return { restarting: true } },
    'GET models': () => runtime.models(),
    'GET prompts': ({ query }) => { const { revision, offset } = PromptsQuery.parse(query); return promptsView(runtime, revision, offset) },
    'PUT prompts': async input => {
      const request = z.object({ config: z.unknown(), baseRevision: z.number().int().nonnegative() }).parse(await promptBody(input))
      return savePrompts(runtime, request.config, request.baseRevision, 'panel')
    },
    'POST prompts/preview': async input => runtime.prompts.preview(await promptBody(input)),
  }
}
function decoded(segment: string): string {
  try { return decodeURIComponent(segment) } catch { throw new RouteError(400, 'A path segment has a malformed escape') }
}
function match(table: Routes, method: string, segments: string[]) {
  for (const [route, run] of Object.entries(table)) {
    const [verb, path] = route.split(' ') as [string, string]
    const pattern = path.split('/')
    const fits = pattern.length === segments.length && pattern.every((part, index) => part.startsWith(':') || part === segments[index])
    if (verb !== method || !fits) continue
    const params: Record<string, string> = {}
    pattern.forEach((part, index) => { if (part.startsWith(':')) params[part.slice(1)] = decoded(segments[index]!) })
    return { run: run as (input: Input<keyof Api>) => unknown, params }
  }
  return undefined
}
export function registerHttp(ctx: Context, runtime: HttpHost): () => void {
  if (ctx.webServer.host !== '127.0.0.1') throw new Error('Orchestrator management requires a loopback Web server')
  const table = routes(runtime)
  const disposers = [
    ctx.webServer.register({ kind: 'prefix', path: '/orchestrator', handler: async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (url.pathname.startsWith('/orchestrator/studio/')) {
        const asset = url.pathname.slice('/orchestrator/studio/'.length) || 'index.html'
        const mime: Record<string, string> = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' }
        if (!['GET', 'HEAD'].includes(req.method ?? '') || !(asset === 'index.html' || /^assets\/[\w.-]+\.(js|css|svg|png|woff2)$/.test(asset))) { res.writeHead(404); res.end(); return }
        try {
          const root = dirname(createRequire(import.meta.url).resolve('@missher/dsh-superagent/package.json'))
          const bytes = await readFile(join(root, 'lib', 'studio', asset))
          res.writeHead(200, { 'content-type': mime[asset.split('.').pop()!]!, 'cache-control': asset === 'index.html' ? 'no-store' : 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "frame-ancestors 'self'" })
          res.end(req.method === 'HEAD' ? undefined : bytes)
        } catch { res.writeHead(404); res.end() }
        return
      }
      if (!url.pathname.startsWith('/orchestrator/api/')) { res.writeHead(404); res.end(); return }
      if (!sameOrigin(req, ctx.webServer.port ?? -1)) { json(res, 403, { error: 'Same-origin management request required' }); return }
      try {
        await runtime.ready
        if (req.method === 'POST' && url.pathname === '/orchestrator/api/studio/archive') {
          const {id}=z.object({id:z.string().min(1).max(200)}).parse(await readBody(req))
          const row=studioSnapshot(runtime).find(t=>t.id===id)
          if(row && !['stopped','completed'].includes(row.phase)) throw new LocalTaskError('请先结束任务，再从工作台归档')
          runtime.store.set(studioArchive,[...new Set([...(runtime.store.get(studioArchive)??[]),id])]);json(res,200,{ok:true});return
        }
        if (req.method === 'POST' && url.pathname === '/orchestrator/api/studio/branch') {
          const {id,member}=z.object({id:z.string(),member:z.string()}).parse(await readBody(req))
          if(!runtime.teams)throw new LocalTaskError('团队服务不可用')
          json(res,200,await runtime.teams.toggleBranch(id,member));return
        }
        if (req.method==='POST' && url.pathname==='/orchestrator/api/studio/changes') {json(res,200,studioChanges(runtime,await readBody(req,524288)));return}
        if (req.method === 'GET' && url.pathname === '/orchestrator/api/studio/snapshot') { json(res,200,studioSnapshot(runtime)); return }
        if (req.method === 'GET' && url.pathname === '/orchestrator/api/studio/workspaces') { json(res,200,studioSpaces(runtime)); return }
        if (url.pathname === '/orchestrator/api/studio/preferences') {
          if (req.method === 'PUT') runtime.store.set(studioPrefs, Prefs.parse(await readBody(req)))
          if (req.method === 'PATCH') {
            const changed = z.record(z.string(), z.unknown()).parse(await readBody(req))
            const merged = { ...studioPreferenceDefaults, ...runtime.store.get(studioPrefs), ...changed }
            runtime.store.set(studioPrefs, Prefs.parse(merged))
          }
          if (['GET', 'PUT', 'PATCH'].includes(req.method ?? '')) {
            json(res, 200, runtime.store.get(studioPrefs) ?? {})
            return
          }
        }
        if (req.method === 'POST' && url.pathname === '/orchestrator/api/studio/decompose') {
          const controller = new AbortController()
          res.once('close', () => controller.abort())
          json(res,200,await decompose(ctx,runtime,await readBody(req),AbortSignal.any([controller.signal,AbortSignal.timeout(120000)]))); return
        }
        const configuration = /^\/orchestrator\/api\/mcp\/clients\/([a-f0-9-]+)\/configuration$/.exec(url.pathname)
        if (configuration && req.method==='POST') {
          if (!runtime.mcp) throw new RouteError(404,'MCP 未启用')
          const data=z.object({token:z.string().min(1).max(200),transport:z.enum(['http','stdio'])}).parse(await readBody(req))
          json(res,200,runtime.mcp.clientConfiguration(configuration[1]!,data.token,data.transport));return
        }
        const download = /^\/orchestrator\/api\/local\/(teams|tasks)\/([^/]+)\/download$/.exec(url.pathname)
        if (req.method === 'GET' && download) {
          const id = decodeURIComponent(download[2]!), path = url.searchParams.get('path') ?? ''
          const file = download[1] === 'teams' ? runtime.teams?.artifact(id, path) : runtime.local?.file(id, path)
          if (!file) throw new RouteError(404, '找不到交付文件')
          res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
            'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(basename(file.path))}` })
          await pipeline(createReadStream(file.path), res); return
        }
        const route = match(table, req.method ?? 'GET', url.pathname.slice('/orchestrator/api/'.length).split('/'))
        if (!route) throw new RouteError(404, 'Unknown operation')
        const query = Object.fromEntries(url.searchParams)
        json(res, 200, await route.run({ params: route.params as never, query, body: maxBytes => readBody(req, maxBytes) }))
      } catch (error) { if (res.headersSent) res.destroy(error instanceof Error ? error : undefined); else json(res, ...failure(error)) }
    } })]
  return () => { for (const dispose of disposers) dispose() }
}
