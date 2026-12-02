import type { AppSettings, PromptTemplate, SourceConnector } from './types/superagent.ts'
import { studioPreferenceDefaults } from '../../studio/shared/workbench.ts'
import { hostManage, modelValue, request, type HostModel } from './host.ts'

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
  ...studioPreferenceDefaults,
  taskRootDir: '',
  mcpConnections: [],
  connectors: [],
  prompts: [],
}
function displayEffort(effort?: string) {
  return effort === 'low' || effort === 'high' ? effort : 'medium'
}
export async function settingsSnapshot() {
  const [s, p, m, pref, c] = await Promise.all([
    request<SourceData>('settings'),
    request<PromptData>('prompts'),
    request<McpData>('mcp'),
    request<Partial<Preferences>>('studio/preferences'),
    request<{ default?: HostModel | null; groups: { id: string; models: { id: string; name: string; reasoning?: { efforts?: { id: string }[] } }[] }[] }>('models'),
  ])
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
    defaultExecutionMode: executor.teamWorkspace === 'worktree' ? 'git_parallel'
      : executor.teamWorkspace === 'shared' ? 'serial_shared' : pref.defaultExecutionMode ?? defaults.defaultExecutionMode,
    hostEffort: (executor.model ?? c.default)?.reasoningEffort ?? null,
    maxWorkers: executor.maxWorkers,
    taskRootDir: executor.directory,
    defaultModel: {
      modelId: executor.model ? JSON.stringify([executor.model.provider, executor.model.model]) : 'dsh-default',
      effort: displayEffort((executor.model ?? c.default)?.reasoningEffort),
    },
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
  return { settings, s, p, m, catalog: c }
}
export async function saveSettings(
  snapshot: Awaited<ReturnType<typeof settingsSnapshot>>,
  next: AppSettings,
) {
  const old = snapshot.settings,
    same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const preferenceKeys = ['defaultPermission', 'maxReworkRounds', 'blockNativeSubagents', 'autoRetryTransient'] as const
  const changesToPreferences = Object.fromEntries(
    preferenceKeys.filter(key => old[key] !== next[key]).map(key => [key, next[key]]),
  )
  if (Object.keys(changesToPreferences).length)
    await request('studio/preferences', 'PATCH', changesToPreferences)

  const modelChanged = !same(old.defaultModel, next.defaultModel) || old.hostEffort !== next.hostEffort
  const modeChanged = old.defaultExecutionMode !== next.defaultExecutionMode
  if (modelChanged || modeChanged || old.maxWorkers !== next.maxWorkers || old.taskRootDir !== next.taskRootDir) {
    const executor = snapshot.s.blocks.executor
    let model = executor.value.model
    if (modelChanged) {
      model = modelValue(next.defaultModel) ?? null
      // Like the native reasoning selector, an explicit effort on the inherited route selects that model.
      if (old.defaultModel.modelId === 'dsh-default' && next.defaultModel.modelId === 'dsh-default') {
        const inherited = snapshot.catalog.default
        if (!inherited) throw new Error('请先选择可用的默认任务模型，再设置思考强度。')
        model = { ...inherited, reasoningEffort: next.defaultModel.effort }
      }
      if (model) {
        const selected = model
        const available = snapshot.catalog.groups.find(g => g.id === selected.provider)?.models.find(m => m.id === selected.model)
        const supported = available?.reasoning?.efforts?.some(option => option.id === selected.reasoningEffort)
        if (available && !supported) {
          if (old.defaultModel.modelId === next.defaultModel.modelId)
            throw new Error('当前模型不支持这个思考强度，请在 DSH 模型设置中查看可用选项。')
          model = { provider: model.provider, model: model.model }
        }
      }
    }
    await request('settings/executor', 'PUT', {
      revision: executor.revision,
      value: { ...executor.value, maxWorkers: next.maxWorkers, directory: next.taskRootDir, model,
        ...(modeChanged ? { teamWorkspace: next.defaultExecutionMode === 'git_parallel' ? 'worktree' : 'shared' } : {}) },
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
    if (b.name !== c.name || !same(b.allowedWorkspaceIds, c.allowedWorkspaceIds))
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
