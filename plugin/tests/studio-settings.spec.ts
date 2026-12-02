import { afterEach, expect, it, vi } from 'vitest'
import { saveSettings, settingsSnapshot } from '../studio/overlay/settings.ts'
import { buildRequest } from '../studio/overlay/host.ts'
import type { NewTaskDraft } from '../studio/shared/workbench.ts'

type Model = { provider: string; model: string; reasoningEffort?: string }
const route = { provider: 'example', model: 'task' }
function host(initial: Model | null) {
  let model = initial
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const name = path.replace('/orchestrator/api/', '')
    const data: Record<string, unknown> = {
      settings: { blocks: { executor: { revision: 4, value: { directory: '', maxWorkers: 2, model } } }, sources: [] },
      prompts: { sections: [], parts: [], current: { config: {} } },
      mcp: { clients: [] }, 'studio/preferences': {},
      models: { default: route, groups: [{ id: route.provider, models: [{ id: route.model, name: 'Task', reasoning: { efforts: ['medium', 'high', 'xhigh'].map(id => ({ id })) } }] }] },
    }
    if (name === 'settings/executor' && init.method === 'PUT') {
      model = JSON.parse(String(init.body)).value.model
      return Response.json({})
    }
    if (!(name in data)) throw Error('Unexpected request ' + name)
    return Response.json(data[name])
  })
  return () => model
}
afterEach(() => vi.unstubAllGlobals())
it.each([undefined, 'xhigh'])('retains the actual %s effort when changing unrelated executor settings or inheriting it in a new task', async effort => {
  const initial = effort ? { ...route, reasoningEffort: effort } : route
  const current = host(initial), snap = await settingsSnapshot()
  expect(snap.settings.hostEffort).toBe(effort ?? null)
  await saveSettings(snap, { ...snap.settings, maxWorkers: 4 })
  expect(current()).toEqual(initial)
  const draft = { kind: 'single', model: snap.settings.defaultModel, title: 'Audit', objective: 'Read', permission: 'read_only' } as NewTaskDraft
  expect(buildRequest(draft, [], 'request', snap.settings.defaultModel, initial).model).toBeUndefined()
})
it('binds the actual DSH route when the inherited effort changes, including the displayed medium fallback', async () => {
  const current = host(null), snap = await settingsSnapshot()
  await saveSettings(snap, { ...snap.settings, hostEffort: 'medium' })
  expect(current()).toEqual({ ...route, reasoningEffort: 'medium' })
  const next = await settingsSnapshot()
  await saveSettings(next, { ...next.settings, defaultModel: { modelId: 'dsh-default', effort: 'medium' } })
  expect(current()).toBe(null)
})
it('refuses an unsupported explicit effort before altering the stored route', async () => {
  const current = host(route), snap = await settingsSnapshot()
  await expect(saveSettings(snap, { ...snap.settings, defaultModel: { ...snap.settings.defaultModel, effort: 'low' } })).rejects.toThrow('不支持')
  expect(current()).toEqual(route)
})
