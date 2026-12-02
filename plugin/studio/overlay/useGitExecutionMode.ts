import { useEffect, useState } from 'react'
import { permissionValue, request } from './host'
import type { NewTaskDraft } from './types/superagent'

type Availability = { available: boolean; reason?: string }
type Probe = { path: string; result?: Availability; error?: string }

export function useGitExecutionMode(open: boolean, draft: NewTaskDraft) {
  const permission = permissionValue[draft.permission]
  const existing = draft.workspaceMode === 'existing'
  const path = open && existing && draft.kind === 'team' && draft.workspaceId
    ? 'local/workspaces/' + encodeURIComponent(draft.workspaceId) + '/git-mode'
      + (permission ? '?permissionPreset=' + encodeURIComponent(permission) : '')
    : ''
  const [probe, setProbe] = useState<Probe>()
  useEffect(() => {
    let active = true
    setProbe(undefined)
    if (path) request<Availability>(path).then(
      result => { if (active) setProbe({ path, result }) },
      () => { if (active) setProbe({ path, error: '暂时无法检查 Git 工作区。可选择同目录串行，或重新打开窗口重试。' }) },
    )
    return () => { active = false }
  }, [path])
  const current = probe?.path === path ? probe : undefined
  const mode = !existing || current?.result?.available === false ? 'serial_shared' : draft.executionMode
  return {
    mode,
    gitAvailable: current?.result?.available === true,
    waitingForGit: !!path && mode === 'git_parallel' && !current?.result,
    reason: current?.error ?? current?.result?.reason,
  }
}
