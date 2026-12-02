import { useEffect, useMemo, useRef, useState } from 'react'
import { TEAM_PRESETS } from './data/seedData'
import { useStudio } from './components/StudioState'
import { buildRequest, modelValue, memberPlan, request, hostManage } from './host'
import { memberDisplayModel } from './member-model'
import { saveSettings } from './settings'
import type {
  AppSettings,
  ModelConfig,
  NavPage,
  NewTaskDraft,
  TeamMember,
  TeamProject,
  WorkspaceItem,
} from './types/superagent'

import {
  connectMemberDependency,
  disconnectMemberDependency,
  forceResetMemberContext,
  pauseMemberBranch,
} from './utils/workflow'

function createInitialDraft(workspaces: WorkspaceItem[], settings: AppSettings): NewTaskDraft {
  const firstProject = workspaces.find((w) => !w.isRootTaskDir)
  const implementerIds = TEAM_PRESETS[0].members
    .filter((m) => m.responsibility !== 'reviewer')
    .map((m) => m.id)
  return {
    kind: 'team',
    title: '',
    objective: '',
    workspaceMode: firstProject ? 'existing' : 'independent',
    workspaceId: firstProject?.id ?? '',
    executionMode: settings.defaultExecutionMode,
    model: { ...settings.defaultModel },
    permission: settings.defaultPermission,
    maxReworkRounds: settings.maxReworkRounds,
    presetId: TEAM_PRESETS[0].id,
    aiGenerated: false,
    strategySummary: undefined,
    interfaceChecks: [],
    customMembers: TEAM_PRESETS[0].members.map((m) => ({
      ...m,
      dependsOn:
        m.responsibility === 'reviewer' && implementerIds.length > 0 ? implementerIds : ['coordinator'],
    })),
  }
}

export function useDshWorkbench() {
  const {
    teams: rawTeams,
    spaces: workspaces,
    settings,
    config,
    refresh,
    refreshConfig,
    error,
    loaded,
    pressures,
    models,
  } = useStudio()
  const teams = useMemo(
    () =>
      rawTeams.map((t) => ({
        ...t,
        members: t.members.map((m) => {
          const pressure = m.sessionId ? pressures[m.sessionId] : undefined
          const selection = m.sessionId ? models?.[m.sessionId] : undefined
          const displayModel = memberDisplayModel(m, selection, config?.catalog.groups)
          return { ...m, displayModel, pressure, contextPercent: pressure?.percent ?? 0 }
        }),
      })),
    [rawTeams, pressures, models, config],
  )
  const [darkMode, setDarkMode] = useState(
    () =>
      localStorage.getItem('superagent.theme') === 'dark' ||
      (!localStorage.getItem('superagent.theme') && matchMedia('(prefers-color-scheme: dark)').matches),
  )
  const [activePage, setActivePage] = useState<NavPage>('workbench')
  const [settingsSection, setSettingsSection] = useState<'general' | 'mcp' | 'prompts'>('general')
  const [workspaceAutoAdd, setWorkspaceAutoAdd] = useState(false)
  const [selectedTeamId, setSelectedTeamId] = useState(
    () => localStorage.getItem('superagent.selected') ?? '',
  )
  const [selectedMemberByTeam, setSelectedMemberByTeam] = useState<Record<string, string>>({})
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false),
    [memberModalOpen, setMemberModalOpen] = useState(false)
  const [activeDrawer, setActiveDrawer] = useState<null | 'room' | 'context' | 'delivery' | 'events'>(null)
  const [workflowEditorOpen, setWorkflowEditorOpen] = useState(false),
    [filePath, setPreviewFilePath] = useState<string | null>(null)
  const [newTaskOpen, openTask] = useState(false),
    [taskDraft, setTaskDraft] = useState<NewTaskDraft>(() => createInitialDraft([], settings))
  const [toast, setToast] = useState<string | null>(null),
    [fileText, setFileText] = useState('')
  const createKey = useRef({ body: '', id: '' }),
    busy = useRef(false),
    editingRevision = useRef<number | undefined>(undefined)
  const activeTeam = teams.find((t) => t.id === selectedTeamId) ?? teams[0]
  const activeMember =
    activeTeam?.members.find((m) => m.id === selectedMemberByTeam[activeTeam.id]) ?? activeTeam?.members[0]
  const selectedSessions = JSON.stringify(activeTeam?.members.map((m) => m.sessionId).filter(Boolean) ?? [])
  useEffect(() => {
    parent.postMessage({ type: 'sa.watch', ids: JSON.parse(selectedSessions) }, location.origin)
  }, [selectedSessions])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    localStorage.setItem('superagent.theme', darkMode ? 'dark' : 'light')
  }, [darkMode])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 5400)
    return () => clearTimeout(timer)
  }, [toast])
  const run = async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn()
      await refresh()
      if (success) setToast(success)
    } catch (e) {
      setToast(e instanceof Error ? e.message : String(e))
    }
  }
  const setNewTaskOpen = (open: boolean) => {
    if (open) {
      setTaskDraft(createInitialDraft(workspaces, settings))
      createKey.current = { body: '', id: '' }
    }
    openTask(open)
  }
  const handleSelectTeam = (id: string) => {
    setSelectedTeamId(id)
    localStorage.setItem('superagent.selected', id)
    setActivePage('workbench')
    setMemberModalOpen(false)
    setMobileSidebarOpen(false)
    setPreviewFilePath(null)
    setActiveDrawer(null)
  }
  const handleSelectMemberNode = (id: string) => {
    if (!activeTeam) return
    setSelectedMemberByTeam((p) => ({ ...p, [activeTeam.id]: id }))
    setMemberModalOpen(true)
  }
  const base = (id: string) =>
    'local/' +
    (teams.find((t) => t.id === id)?.kind === 'single' ? 'tasks/' : 'teams/') +
    encodeURIComponent(id)
  const handleDeleteTeam = (id: string) =>
    void run(() => request('studio/archive', 'POST', { id }), '已从工作台归档，原会话与文件仍可在 DSH 查看')
  const handleCreateTask = (draft: NewTaskDraft) =>
    void run(async () => {
      if (busy.current) return
      busy.current = true
      try {
        const body = JSON.stringify(draft)
        if (createKey.current.body !== body) createKey.current = { body, id: crypto.randomUUID() }
        const result = await request<{ id?: string; ticketId?: string }>(
          draft.kind === 'team' ? 'local/teams/prepare' : 'local/tasks',
          'POST',
          buildRequest(draft, workspaces, createKey.current.id, settings.defaultModel,
            config?.s.blocks.executor.value.model ?? config?.catalog.default),
        )
        const id = result.id ?? result.ticketId
        if (!id) throw new Error('DSH 未返回任务编号')
        await refresh()
        handleSelectTeam(id)
        setMemberModalOpen(true)
        openTask(false)
        setToast(
          draft.kind === 'team' ? '已建立团队，在总执行对话里确认需求并发送「开工」。' : '已提交给 DSH 执行',
        )
      } finally {
        busy.current = false
      }
    })
  const savePlan = async (id: string, members: TeamMember[], maxRounds: number, revision?: number) => {
    const t = teams.find((t) => t.id === id)
    if (t?.kind !== 'team') throw new Error('单人任务不使用团队编排')
    const notes = Object.fromEntries(
      members
        .filter(
          (m) =>
            ['commander', 'planner'].includes(m.responsibility) &&
            m.instructions !== t.members.find((x) => x.id === m.id)?.instructions,
        )
        .map((m) => [m.responsibility, m.instructions]),
    )
    await request(base(id) + '/plan', 'PUT', {
      roleNotes: Object.keys(notes).length ? notes : undefined,
      revision: revision ?? t.revision ?? 0,
      maxRounds,
      members: members.filter((m) => !['commander', 'planner'].includes(m.responsibility)).map(memberPlan),
    })
  }
  const openWorkflow = () => {
    if (activeTeam?.kind !== 'team') {
      setToast('此任务由单个会话执行')
      return
    }
    editingRevision.current = activeTeam.revision
    setWorkflowEditorOpen(true)
  }
  const handleSaveWorkflow = (id: string, members: TeamMember[], max: number) =>
    void run(async () => {
      await savePlan(id, members, max, editingRevision.current)
      setWorkflowEditorOpen(false)
    }, '团队编排已保存')
  const handleQuickAddAfter = (source: TeamMember) =>
    void run(async () => {
      if (!activeTeam || activeTeam.kind !== 'team') throw new Error('请选择团队任务')
      const m = {
        id: 'member-' + crypto.randomUUID().slice(0, 8),
        name: '成员 ' + (activeTeam.members.length - 1),
        responsibility: 'implementer' as const,
        instructions: '按上级分工执行并提交交付与检查结果。',
        dependencies: [source.id],
        parentId: source.id,
      }
      await request(base(activeTeam.id) + '/members', 'POST', memberPlan(m))
    }, '已加入团队，可在编排中修改职责')
  const changeEdge = (from: string, to: string, connect: boolean) =>
    void run(async () => {
      if (!activeTeam) return
      const change = (connect ? connectMemberDependency : disconnectMemberDependency)(
        activeTeam.members,
        from,
        to,
      )
      if (!change.changed) throw new Error('这条依赖无效、已存在或会形成循环')
      await savePlan(activeTeam.id, change.members, activeTeam.maxReworkRounds)
    })
  const handleConnectDependency = (a: string, b: string) => changeEdge(a, b, true),
    handleDisconnectDependency = (a: string, b: string) => changeEdge(a, b, false)
  const handleForceResetMemberContext = (_id: string, member: string) => {
    handleSelectMemberNode(member)
    setToast('打开 DSH 原生会话后，可在「上下文」中整理')
  }
  const handlePauseMemberBranch = (id: string, member: string) =>
    void run(() => request('studio/branch', 'POST', { id, member }), '已更新分支派发状态')
  const handleSendMessage = (id: string, memberId: string, text: string) =>
    void run(() =>
      request(base(id) + '/followup', 'POST', {
        requestId: crypto.randomUUID(),
        text,
        ...(teams.find((t) => t.id === id)?.kind === 'team' ? { memberId } : {}),
      }),
    )
  const handleSupplementContinue = (id: string, text: string) => handleSendMessage(id, '$commander', text)
  const handleContinueFinalReview = (id: string) =>
    handleSendMessage(id, 'coordinator', '请继续最终复核并交付。')
  const handleUpdateMemberModel = (id: string, memberId: string, model: ModelConfig) =>
    void run(async () => {
      const m = teams.find((t) => t.id === id)?.members.find((x) => x.id === memberId)
      if (!m?.sessionId) throw new Error('等待 DSH 创建会话后可切换模型')
      await request('local/sessions/' + m.sessionId + '/model', 'PUT', modelValue(model) ?? null)
    })
  const handleSwitchTeamWorkspace = () =>
    setToast('执行目录在创建时绑定。请从工作区新建任务以保留原交付的位置。')
  const handleToggleTeamWorktree = () => setToast('工作树模式在创建团队时选择。')
  const handleRetrySourceDelivery = (id: string) =>
    void run(() => request(base(id) + '/delivery/retry', 'POST'), '已请求重新回传')
  const control = (id: string, verb: string) =>
    void run(() =>
      request(
        (teams.find((t) => t.id === id)?.kind === 'single' ? 'tickets/' + id : base(id)) + '/' + verb,
        'POST',
      ),
    )
  const handleStopTeam = (id: string) => control(id, 'stop'),
    handleRetryTeam = (id: string) => control(id, 'retry')
  const handleAddWorkspace = (title: string, directory: string) =>
    void run(async () => {
      await request('local/workspaces', 'POST', { title, directory })
      await refreshConfig()
    }, '已添加 DSH 工作区')
  const handleRemoveWorkspace = (id: string) =>
    void run(async () => {
      await request('local/workspaces/' + encodeURIComponent(id), 'DELETE')
      await refreshConfig()
    }, '已移除工作区登记')
  const handleDispatchToWorkspace = (id: string) => {
    setNewTaskOpen(true)
    setTaskDraft((d) => ({ ...d, workspaceMode: 'existing', workspaceId: id }))
  }
  const handleUpdateSettings = (next: AppSettings) =>
    void run(async () => {
      if (!config) return
      try {
        await saveSettings(config, next)
      } finally {
        await refreshConfig()
      }
    }, '设置已保存')
  const file = activeTeam?.deliverables.find((f) => f.path === filePath),
    previewFile = file ? { ...file, content: fileText } : null
  const fileUrl = file?.downloadPath?.replace('/download?', '/file?')
  useEffect(() => {
    let live = true
    setFileText('')
    if (fileUrl)
      void request<{ text?: string; binary: boolean; truncated: boolean }>(fileUrl).then(
        (f) => {
          if (live)
            setFileText(
              f.binary
                ? '二进制文件，请下载查看'
                : (f.text ?? '') + (f.truncated ? '\n… 预览已截断，下载可查看全文' : ''),
            )
        },
        (e) => {
          if (live) setFileText(e.message)
        },
      )
    return () => {
      live = false
    }
  }, [fileUrl])

  const attentionCount = useMemo(
    () => teams.filter((t) => t.phase === 'paused' || Boolean(t.needsAction)).length,
    [teams],
  )
  const settingsReady = Boolean(config)
  return {
    workspaces,
    settings,
    error,
    loaded,
    teams,
    darkMode,
    setDarkMode,
    activePage,
    setActivePage,
    settingsSection,
    setSettingsSection,
    workspaceAutoAdd,
    setWorkspaceAutoAdd,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    memberModalOpen,
    setMemberModalOpen,
    activeDrawer,
    setActiveDrawer,
    workflowEditorOpen,
    setWorkflowEditorOpen,
    setPreviewFilePath,
    newTaskOpen,
    taskDraft,
    setTaskDraft,
    toast,
    activeTeam,
    activeMember,
    setNewTaskOpen,
    handleSelectTeam,
    handleSelectMemberNode,
    handleDeleteTeam,
    handleCreateTask,
    openWorkflow,
    handleSaveWorkflow,
    handleQuickAddAfter,
    handleConnectDependency,
    handleDisconnectDependency,
    handleForceResetMemberContext,
    handlePauseMemberBranch,
    handleSendMessage,
    handleSupplementContinue,
    handleContinueFinalReview,
    handleUpdateMemberModel,
    handleSwitchTeamWorkspace,
    handleToggleTeamWorktree,
    handleRetrySourceDelivery,
    handleStopTeam,
    handleRetryTeam,
    handleAddWorkspace,
    handleRemoveWorkspace,
    handleDispatchToWorkspace,
    handleUpdateSettings,
    previewFile,
    attentionCount,
    settingsReady
  }
}
