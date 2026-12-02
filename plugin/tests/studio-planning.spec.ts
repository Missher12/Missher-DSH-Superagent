import { expect, it, vi } from 'vitest'
import { startRuntime } from './fixtures/host.ts'
import { decompose } from '../src/app/studio-planning.ts'
import { sanitizeDecomposedPlan } from '../studio/shared/plan.ts'

it('retains twelve DSH member slots and accepts the model role alias', () => {
  const members = Array.from({ length: 13 }, (_, index) => ({
    id: `m${index}`,
    name: `成员 ${index}`,
    role: index === 11 ? 'reviewer' : 'implementer',
    instructions: '处理分配的任务',
  }))
  const plan = sanitizeDecomposedPlan({ members }, '测试任务')
  expect(plan.members.map(member => member.id)).toEqual(members.slice(0, 12).map(member => member.id))
  expect(plan.members[11]).toMatchObject({ responsibility: 'reviewer', dependsOn: members.slice(0, 11).map(m => m.id) })
})

it('recognizes a translated reviewer title only when no explicit reviewer exists', () => {
  const members = [
    { id: 'work', name: '实施', instructions: '实现' },
    { id: 'check', name: '独立审查', instructions: '验证' },
  ]
  const inferred = sanitizeDecomposedPlan({ members }, '')
  expect(inferred.members[1]).toMatchObject({ responsibility: 'reviewer', dependsOn: ['work'] })
  const explicit = sanitizeDecomposedPlan({
    members: [...members, { id: 'gate', name: '负责人', role: 'reviewer', instructions: '验收' }],
  }, '')
  expect(explicit.members.filter(m => m.responsibility === 'reviewer').map(m => m.id)).toEqual(['gate'])
})


it('asks the model to repair a cyclic review plan before returning a usable preview', async () => {
  const host = await startRuntime(undefined, { mode: 'local' })
  const work = { id: 'work', name: '实施', instructions: '写文件', responsibility: 'implementer', dependsOn: ['review'] }
  const review = { id: 'review', name: '审核', instructions: '读文件', responsibility: 'reviewer', dependsOn: [] }
  const answers = [[review, work], [{ ...work, dependsOn: [] }, review]]
  const stream = vi.fn(async function* () {
    yield { type: 'text-delta', text: JSON.stringify({ members: answers.shift() }) }
  })
  try {
    Object.assign(host.ctx.llm, { stream })
    const catalog = { default: { provider: 'test', model: 'draft' }, routableProviders: ['test'], groups: [], failures: [] }
    const { plan } = await decompose(host.ctx, { models: async () => catalog }, {
      title: '', objective: '生成清单', model: { provider: 'test', model: 'draft' },
    }, new AbortController().signal)
    expect(stream).toHaveBeenCalledTimes(2)
    expect(plan.recommendedMode).toBe('serial_shared')
    expect(plan.members[1]?.dependsOn).toEqual(['work'])
    expect(host.runtime.store.tickets.list()).toHaveLength(0)
  } finally {
    await host.stop()
  }
})
