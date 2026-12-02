import { expect, it } from 'vitest'
import { memberDisplayModel } from '../studio/overlay/member-model.ts'

const lastUsed = { provider: 'account', model: 'flash' }
const next = { provider: 'private', model: 'vendor/custom:latest' }
const inherited = { modelId: 'dsh-default', effort: 'medium' } as const
const catalog = [{ id: 'account', models: [{ id: 'flash', name: 'DeepSeek Flash' }] }]

it('shows the model actually used by a finished member, even if the next selection differs', () => {
  expect(memberDisplayModel({ status: 'completed', model: inherited }, { lastUsed, next }, catalog))
    .toEqual({ name: 'DeepSeek Flash', title: '上次实际使用 · account / flash' })
})

it('uses the live selection for active members and preserves uncatalogued model IDs', () => {
  expect(memberDisplayModel({ status: 'running', model: inherited }, { lastUsed, next }, catalog).name)
    .toBe('vendor/custom:latest')
  expect(memberDisplayModel({ status: 'running', model: inherited }, { lastUsed }, catalog).name)
    .toBe('DeepSeek Flash')
})

it('shows configured or inherited values before a session has model evidence', () => {
  const model = { ...inherited, modelId: JSON.stringify(['account', 'flash']) }
  expect(memberDisplayModel({ status: 'waiting', model }, undefined, catalog).name).toBe('DeepSeek Flash')
  expect(memberDisplayModel({ status: 'waiting', model: inherited }).name).toBe('跟随 DSH')
})
