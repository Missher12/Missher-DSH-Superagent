import type {
  ModelConfig,
  NewTaskDraft,
  TeamMember,
  WorkspaceItem,
} from './types/superagent.ts'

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
export type HostModel = { provider: string; model: string; reasoningEffort?: string }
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
export function buildRequest(d: NewTaskDraft, spaces: WorkspaceItem[], requestId: string, inherited?: ModelConfig, effective?: HostModel | null) {
  const directory =
    d.workspaceMode === 'existing' ? spaces.find((w) => w.id === d.workspaceId)?.directory : undefined
  if (d.workspaceMode === 'existing' && !directory) throw new Error('请选择有效的项目工作区')
  let model = modelValue(d.model)
  if (inherited?.modelId === d.model.modelId) {
    if (inherited.effort === d.model.effort) model = undefined
    else if (!model) {
      if (!effective) throw new Error('请先选择可用的任务模型，再设置思考强度。')
      model = { ...effective, reasoningEffort: d.model.effort }
    }
  }
  const base = {
    requestId,
    title: d.title.trim() || d.objective.trim().slice(0, 80),
    model,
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
