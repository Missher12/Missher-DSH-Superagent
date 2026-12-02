import { modelValue, type HostModel } from './host.ts'
import type { TeamMember } from './types/superagent.ts'

export type SessionModelSelection = { lastUsed?: HostModel | null; next?: HostModel | null }

export function memberDisplayModel(
  member: Pick<TeamMember, 'model' | 'status'>,
  selection?: SessionModelSelection,
  groups?: { id: string; models: { id: string; name: string }[] }[],
) {
  const finished = member.status === 'completed' || member.status === 'stopped'
  const current = finished ? selection?.lastUsed ?? selection?.next : selection?.next ?? selection?.lastUsed
  const route = current ?? modelValue(member.model)
  if (!route) return { name: '跟随 DSH', title: '跟随 DSH，尚无具体模型记录' }

  const provider = groups?.find(group => group.id === route.provider)
  const name = provider?.models.find(model => model.id === route.model)?.name || route.model
  const source = !current ? '节点配置' : current === selection?.lastUsed ? '上次实际使用' : '会话所选'
  return { name, title: source + ' · ' + route.provider + ' / ' + route.model }
}
