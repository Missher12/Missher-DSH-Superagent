import { useEffect, useRef, useState } from 'react'
import { request } from '../host'
import { EFFORT_OPTIONS } from '../data/seedData'
import type { ModelCatalog, SessionModel, TeamMember } from '../types/superagent'

const selectClass = 'w-full h-9 px-3 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600'
const labelClass = 'text-[11px] font-medium text-slate-500 dark:text-slate-400'

export function SessionModelFields({ member, catalog }: { member: TeamMember; catalog?: ModelCatalog }) {
  const [saved, setSaved] = useState<SessionModel | null>(member.sessionModel ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const saving = useRef(false)
  const { provider, model, reasoningEffort } = member.sessionModel ?? {}
  useEffect(() => {
    setSaved(provider && model ? { provider, model, reasoningEffort } : null)
  }, [provider, model, reasoningEffort])

  const effective = saved ?? catalog?.taskDefault ?? catalog?.default
  const entry = catalog?.groups.find(group => group.id === effective?.provider)?.models.find(m => m.id === effective?.model)
  const choices = entry?.reasoning?.efforts ?? []
  const effort = effective?.reasoningEffort ?? ''
  const value = saved ? JSON.stringify([saved.provider, saved.model]) : ''
  const disabled = busy || !catalog || !member.sessionId

  async function save(next: SessionModel | null) {
    if (saving.current || !member.sessionId) return
    saving.current = true
    setBusy(true)
    setError('')
    try {
      setSaved(await request<SessionModel>('local/sessions/' + encodeURIComponent(member.sessionId) + '/model', 'PUT', next))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <label className="block space-y-1">
      <span className={labelClass}>执行模型</span>
      <select aria-label="节点执行模型" title={saved ? `${saved.provider} / ${entry?.name ?? saved.model}` : '跟随 DSH 默认模型'} className={selectClass} disabled={disabled} value={value} onChange={event => {
        if (!event.target.value) { void save(null); return }
        const [provider, model] = JSON.parse(event.target.value) as [string, string]
        void save({ provider, model })
      }}>
        <option value="">跟随 DSH 默认模型</option>
        {saved && !entry && <option value={value}>{saved.model}</option>}
        {catalog?.groups.map(group => <optgroup key={group.id} label={group.id}>{group.models.map(option => {
          const id = JSON.stringify([group.id, option.id])
          return <option key={id} value={id}>{option.name}</option>
        })}</optgroup>)}
      </select>
    </label>
    <label className="block space-y-1">
      <span className={labelClass}>思考强度</span>
      <select aria-label="节点思考强度" className={selectClass} value={effort}
        disabled={disabled || !effective || !choices.length} onChange={event => {
          if (!effective) return
          const next = event.target.value
          void save({ provider: effective.provider, model: effective.model, ...(next && { reasoningEffort: next }) })
        }}>
        <option value="">由模型决定</option>
        {effort && !choices.some(c => c.id === effort) && <option value={effort}>{effort}</option>}
        {choices.map(c => <option key={c.id} value={c.id}>{EFFORT_OPTIONS.find(o => o.id === c.id)?.label ?? c.name ?? c.id}</option>)}
      </select>
    </label>
    {error && <p role="alert" className="text-xs text-red-600 sm:col-span-2">{error}</p>}
  </section>
}
