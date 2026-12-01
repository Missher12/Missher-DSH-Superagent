import type {
  AppSettings,
  ModelConfig,
  NewTaskDraft,
  TeamMember,
  WorkspaceItem,
  PromptTemplate,
  SourceConnector,
} from './types/superagent'
import { MODEL_OPTIONS } from './data/seedData'

export async function request<T>(path: string, method = 'GET', value?: unknown): Promise<T> {
  const result = await fetch('/orchestrator/api/' + path, {
    method,
    headers: {
      'x-orchestrator-request': '1',
      ...(value !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: value === undefined ? undefined : JSON.stringify(value),
  })
  const data = await result.json().catch(() => ({ error: 'DSH 未返回有效数据' }))
  if (!result.ok)
    throw new Error(
      data.issues?.map((i: { message: string }) => i.message).join('；') ||
        data.error ||
        String(result.status),
    )
  return data
}
type HostModel = { provider: string; model: string; reasoningEffort?: string }
export const modelValue = (model: ModelConfig): HostModel | undefined => {
  if (model.modelId === 'dsh-default') return undefined
  const [provider, id] = JSON.parse(model.modelId)
  return { provider, model: id, reasoningEffort: model.effort }
}
const permissionValue = {
  follow_dsh: undefined,
  read_only: 'read-only',
  workspace_write: 'workspace-write',
  full_auto: 'danger-full-access',
}
export const hostManage = () => parent.postMessage({ type: 'sa.manage' }, location.origin)
export function memberPlan(
  m: Pick<TeamMember, 'id' | 'name' | 'responsibility' | 'instructions' | 'parentId' | 'dependencies'> & {
    model?: ModelConfig
    originalModel?: ModelConfig
    configuredModel?: HostModel
  },
) {
  return {
    id: m.id,
    name: m.name,
    responsibility: m.responsibility,
    instructions: m.instructions,
    parentId: m.parentId ?? 'coordinator',
    dependencies: m.dependencies.filter((x) => x !== 'coordinator' && x !== '$commander'),
    model:
      m.originalModel && JSON.stringify(m.model) === JSON.stringify(m.originalModel)
        ? m.configuredModel
        : m.model && modelValue(m.model),
  }
}
export function buildRequest(d: NewTaskDraft, spaces: WorkspaceItem[], requestId: string) {
  const directory =
    d.workspaceMode === 'existing' ? spaces.find((w) => w.id === d.workspaceId)?.directory : undefined
  if (d.workspaceMode === 'existing' && !directory) throw new Error('请选择有效的项目工作区')
  const base = {
    requestId,
    title: d.title.trim() || d.objective.trim().slice(0, 80),
    model: modelValue(d.model),
    directory,
    permissionPreset: permissionValue[d.permission],
  }
  if (d.kind === 'single') return { ...base, instructions: d.objective }
  return {
    ...base,
    initialObjective: d.objective,
    confirmStart: true,
    coordinatorName: '策划',
    members: d.customMembers.map((m) =>
      memberPlan({ ...m, parentId: 'coordinator', dependencies: m.dependsOn ?? [] }),
    ),
    workflow: {
      maxRounds: d.maxReworkRounds,
      workspace: d.executionMode === 'git_parallel' ? 'worktree' : 'shared',
    },
    interfaceChecks: d.interfaceChecks?.map((c, i) => ({ ...c, id: 'check-' + i })),
  }
}
type ConnectorView = {
  problem?: { detail?: string; values?: { output?: string } }
  id: string
  state: string
  revision: number
  value: { enabled: boolean; execution?: 'team' | 'single'; config: Record<string, unknown> }
}
type ExecutorView = {
  revision: number
  value: { model: HostModel | null; maxWorkers: number; directory: string; [key: string]: unknown }
}
type PromptConfig = {
  communication: string
  scope: string
  delivery: string
  overrides?: Record<string, { text: string; base: string }>
  [key: string]: unknown
}
type PromptData = {
  sections: ('communication' | 'scope' | 'delivery')[]
  parts: { key: string; text: string; base: string; roles: string[] }[]
  current: { revision: number; config: PromptConfig; savedAt: string }
  defaults: PromptConfig
  revisions: { revision: number; previousRevision: number | null; savedAt: string; changed: string[] }[]
  next_offset: number | null
}
export async function promptHistory(id: string): Promise<PromptTemplate['history']> {
  const history: PromptTemplate['history'] = []
  let offset: number | null = 0
  do {
    const page: PromptData = await request<PromptData>('prompts?offset=' + offset)
    const changes = page.revisions.filter(
      (r) => r.previousRevision !== null && (r.changed.includes(id) || r.changed.includes('legacy')),
    )
    for (const r of changes) {
      const previous = await request<PromptData>('prompts?revision=' + r.previousRevision)
      const { config, revision, savedAt } = previous.current
      const text =
        config.overrides?.[id]?.text ?? config[id] ?? previous.parts.find((p) => p.key === id)?.text
      if (typeof text === 'string')
        history.push({
          version: 'v' + revision,
          updatedAt: savedAt,
          note: revision === 0 ? '内置版本' : '已保存版本',
          content: text,
        })
    }
    offset = page.next_offset
  } while (offset !== null)
  return history
}
type SourceData = { blocks: { executor: ExecutorView }; sources: ConnectorView[] }
type McpData = {
  url: string
  enabled: boolean
  clients: { id: string; name: string; enabled: boolean; projects: { id: string }[] }[]
}
type Preferences = Pick<
  AppSettings,
  | 'defaultPermission'
  | 'defaultExecutionMode'
  | 'maxReworkRounds'
  | 'blockNativeSubagents'
  | 'autoRetryTransient'
>
export const defaults: AppSettings = {
  defaultModel: { modelId: 'dsh-default', effort: 'medium' },
  maxWorkers: 3,
  defaultExecutionMode: 'serial_shared',
  taskRootDir: '',
  defaultPermission: 'follow_dsh',
  maxReworkRounds: 3,
  blockNativeSubagents: true,
  autoRetryTransient: true,
  mcpConnections: [],
  connectors: [],
  prompts: [],
}
export async function settingsSnapshot() {
  const [s, p, m, pref, c] = await Promise.all([
    request<SourceData>('settings'),
    request<PromptData>('prompts'),
    request<McpData>('mcp'),
    request<Partial<Preferences>>('studio/preferences'),
    request<{ groups: { id: string; models: { id: string; name: string }[] }[] }>('models'),
  ])
  MODEL_OPTIONS.splice(
    1,
    Infinity,
    ...c.groups.flatMap((g) =>
      g.models.map((v) => ({ id: JSON.stringify([g.id, v.id]), label: g.id + ' / ' + v.name })),
    ),
  )
  const executor = s.blocks.executor.value,
    saved = p.current.config
  const labels: Record<string, string> = {
    communication: '沟通规则',
    scope: '工作范围',
    delivery: '交付要求',
  }
  const template = (
    id: string,
    name: string,
    content: string,
    base: string,
    description = '',
  ): PromptTemplate => ({
    id,
    roleName: name,
    description,
    version: 'v' + p.current.revision,
    updatedAt: p.current.savedAt,
    content,
    defaultContent: base,
    history: [],
  })
  const settings: AppSettings = {
    ...defaults,
    ...pref,
    maxWorkers: executor.maxWorkers,
    taskRootDir: executor.directory,
    defaultModel: executor.model
      ? {
          modelId: JSON.stringify([executor.model.provider, executor.model.model]),
          effort:
            executor.model.reasoningEffort === 'high'
              ? 'high'
              : executor.model.reasoningEffort === 'low'
                ? 'low'
                : 'medium',
        }
      : defaults.defaultModel,
    mcpConnections: m.clients.map((c) => ({
      id: c.id,
      name: c.name,
      transport: 'http',
      enabled: c.enabled,
      endpoint: m.url,
      allowedWorkspaceIds: c.projects.map((p) => p.id),
    })),
    connectors: s.sources
      .filter((c) => ['github', 'feishu'].includes(c.id))
      .map((c) => ({
        id: c.id as SourceConnector['id'],
        name: c.id === 'github' ? 'GitHub' : '飞书',
        problem: c.problem?.values?.output ?? c.problem?.detail,
        enabled: c.value.enabled,
        collaborationMode: c.value.execution ?? 'single',
        autoAccept: false,
        bindingTarget: String(c.value.config.repository ?? c.value.config.appId ?? ''),
        state: !c.value.enabled ? 'paused' : c.state === 'ready' ? 'connected' : 'unconfigured',
      })),
    prompts: [
      ...p.sections.map((id) => template(id, labels[id] ?? id, saved[id], p.defaults[id])),
      ...p.parts.map((part) =>
        template(
          part.key,
          part.key,
          saved.overrides?.[part.key]?.text ?? part.text,
          part.text,
          part.roles.join(' · '),
        ),
      ),
    ],
  }
  return { settings, s, p, m }
}
export async function saveSettings(
  snapshot: Awaited<ReturnType<typeof settingsSnapshot>>,
  next: AppSettings,
) {
  const old = snapshot.settings,
    same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const pref = (v: AppSettings) => ({
    defaultPermission: v.defaultPermission,
    defaultExecutionMode: v.defaultExecutionMode,
    maxReworkRounds: v.maxReworkRounds,
    blockNativeSubagents: v.blockNativeSubagents,
    autoRetryTransient: v.autoRetryTransient,
  })
  if (!same(pref(old), pref(next))) await request('studio/preferences', 'PUT', pref(next))
  if (
    !same(
      [old.defaultModel, old.maxWorkers, old.taskRootDir],
      [next.defaultModel, next.maxWorkers, next.taskRootDir],
    )
  ) {
    const e = snapshot.s.blocks.executor
    await request('settings/executor', 'PUT', {
      revision: e.revision,
      value: {
        ...e.value,
        maxWorkers: next.maxWorkers,
        directory: next.taskRootDir,
        model: modelValue(next.defaultModel) ?? null,
      },
    })
  }
  for (const c of next.connectors) {
    const before = old.connectors.find((x) => x.id === c.id),
      original = snapshot.s.sources.find((x) => x.id === c.id)
    if (!original || same(before, c)) continue
    if (c.autoAccept !== before?.autoAccept) {
      hostManage()
      throw new Error('请在宿主来源策略中选择自动接单范围')
    }
    await request('settings/source:' + c.id, 'PUT', {
      revision: original.revision,
      value: {
        ...original.value,
        enabled: c.enabled,
        execution: c.collaborationMode,
        config: { ...original.value.config, [c.id === 'github' ? 'repository' : 'appId']: c.bindingTarget },
      },
    })
  }
  for (const c of next.mcpConnections) {
    const b = old.mcpConnections.find((x) => x.id === c.id)
    if (!b) continue
    if (b.enabled !== c.enabled)
      await request('mcp/clients/' + c.id + '/enabled', 'POST', { enabled: c.enabled })
    if (!same(b.allowedWorkspaceIds, c.allowedWorkspaceIds))
      await request('mcp/clients/' + c.id, 'PUT', { name: c.name, workspaceIds: c.allowedWorkspaceIds })
  }
  const changes = next.prompts.filter((x) => x.content !== old.prompts.find((y) => y.id === x.id)?.content)
  if (changes.length) {
    const config = structuredClone(snapshot.p.current.config)
    for (const t of changes) {
      const part = snapshot.p.parts.find((x) => x.key === t.id)
      if (part) {
        config.overrides ??= {}
        if (t.content === part.text) delete config.overrides[t.id]
        else config.overrides[t.id] = { base: part.base, text: t.content }
      } else config[t.id] = t.content
    }
    await request('prompts', 'PUT', { config, baseRevision: snapshot.p.current.revision })
  }
}
