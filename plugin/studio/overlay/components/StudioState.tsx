import { useCallback, useEffect, useRef, useState } from 'react'
import type { TeamProject, WorkspaceItem } from '../types/superagent'
import { MODEL_OPTIONS } from '../data/seedData'
import { request } from '../host'
import { settingsSnapshot, defaults } from '../settings'

import type { SessionModelSelection } from '../member-model'

type Pressure = { used: number; limit: number; percent: number }
export function useStudio() {
  const [teams, setTeams] = useState<TeamProject[]>([]),
    [spaces, setSpaces] = useState<WorkspaceItem[]>([])
  const [config, setConfig] = useState<Awaited<ReturnType<typeof settingsSnapshot>>>()
  const [error, setError] = useState(''),
    [loaded, setLoaded] = useState(false)
  const [pressures, setPressures] = useState<Record<string, Pressure>>({})
  const [models, setModels] = useState<Record<string, SessionModelSelection>>()
  const versions = useRef<Record<string, string>>({}),
    rows = useRef(new Map<string, TeamProject>())
  const epoch = useRef(0)
  const refresh = useCallback(async () => {
    const seq = ++epoch.current,
      start = performance.now()
    const data = await request<{
      rows: TeamProject[]
      versions: Record<string, string>
      hostMemoryMb: number
    }>('studio/changes', 'POST', versions.current)
    if (seq !== epoch.current) return
    for (const t of data.rows) rows.current.set(t.id, t)
    for (const id of rows.current.keys()) if (!data.versions[id]) rows.current.delete(id)
    versions.current = data.versions
    const stamp = Date.now(),
      syncMs = Math.round(performance.now() - start)
    setTeams(
      Object.keys(data.versions).map((id) => ({
        ...rows.current.get(id)!,
        hostMemoryMb: data.hostMemoryMb,
        sampledAt: stamp,
        syncMs,
      })),
    )
    setLoaded(true)
    setError('')
  }, [])
  const acceptTeam = useCallback((team: TeamProject) => {
    // A poll started before creation can still carry the older list of IDs.
    ++epoch.current
    rows.current.set(team.id, team)
    setTeams(current => [team, ...current.filter(row => row.id !== team.id)])
  }, [])
  const configEpoch = useRef(0)
  const refreshConfig = useCallback(async () => {
    const seq = ++configEpoch.current
    const [next, list] = await Promise.all([
      settingsSnapshot(),
      request<WorkspaceItem[]>('studio/workspaces'),
    ])
    if (seq !== configEpoch.current) return
    MODEL_OPTIONS.splice(1, Infinity, ...next.catalog.groups.flatMap(group =>
      group.models.map(model => ({ id: JSON.stringify([group.id, model.id]), label: group.id + ' / ' + model.name })),
    ))
    setConfig(next)
    setSpaces(list)
  }, [])
  useEffect(() => {
    let alive = true,
      timer: ReturnType<typeof setTimeout>,
      lastConfig = 0
    const tick = async () => {
      try {
        if (!document.hidden) {
          await refresh()
          if (!lastConfig || Date.now() - lastConfig > 60000) {
            await refreshConfig()
            lastConfig = Date.now()
          }
        }
      } catch (e) {
        if (alive) setError(String(e instanceof Error ? e.message : e))
      }
      if (alive) timer = setTimeout(tick, 3500)
    }
    void tick()
    const receive = (e: MessageEvent) => {
      if (e.origin === location.origin && e.source === parent && e.data?.type === 'sa.pressures') {
        setPressures(e.data.pressures)
        setModels(e.data.models)
      }
    }
    window.addEventListener('message', receive)
    return () => {
      alive = false
      clearTimeout(timer)
      window.removeEventListener('message', receive)
    }
  }, [refresh, refreshConfig])
  return {
    teams,
    acceptTeam,
    spaces,
    config,
    settings: config?.settings ?? defaults,
    refresh,
    refreshConfig,
    error,
    loaded,
    pressures,
    models,
  }
}
