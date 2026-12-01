import { useEffect, useMemo, useState } from 'react';
import {
  INITIAL_SETTINGS,
  INITIAL_TEAMS,
  INITIAL_WORKSPACES,
  TEAM_PRESETS,
} from './data/seedData';
import type {
  AppSettings,
  ModelConfig,
  NavPage,
  NewTaskDraft,
  TeamMember,
  TeamProject,
  WorkspaceItem,
} from './types/superagent';
import { TopBar } from './components/TopBar';
import { SettingsMenuButton } from './components/SettingsMenuButton';
import { ProjectProgressSidebar } from './components/ProjectProgressSidebar';
import { TeamCollaborationStage } from './components/TeamCollaborationStage';
import { NodeDetailSessionModal } from './components/NodeDetailSessionModal';
import { WorkflowEditorModal } from './components/WorkflowEditorModal';
import { FilePreviewModal } from './components/FilePreviewModal';
import { NewTaskModal } from './components/NewTaskModal';
import { TaskBoardView } from './components/TaskBoardView';
import { WorkspacesView } from './components/WorkspacesView';
import { SettingsView } from './components/SettingsView';
import { HelpView } from './components/HelpView';
import {
  connectMemberDependency,
  disconnectMemberDependency,
  forceResetMemberContext,
  pauseMemberBranch,
} from './utils/workflow';

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function nowHHMMSS(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function createInitialDraft(workspaces: WorkspaceItem[], settings: AppSettings): NewTaskDraft {
  const firstProject = workspaces.find((w) => !w.isRootTaskDir);
  const implementerIds = TEAM_PRESETS[0].members
    .filter((m) => m.responsibility !== 'reviewer')
    .map((m) => m.id);
  return {
    kind: 'team',
    title: '',
    objective: '',
    workspaceMode: 'existing',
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
        m.responsibility === 'reviewer' && implementerIds.length > 0
          ? implementerIds
          : ['coordinator'],
    })),
  };
}

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [activePage, setActivePage] = useState<NavPage>('workbench');
  const [settingsSection, setSettingsSection] = useState<'general' | 'mcp' | 'prompts'>('general');
  const [workspaceAutoAdd, setWorkspaceAutoAdd] = useState(false);
  const [teams, setTeams] = useState<TeamProject[]>(INITIAL_TEAMS);
  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>(INITIAL_WORKSPACES);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);

  const [selectedTeamId, setSelectedTeamId] = useState<string>(INITIAL_TEAMS[0].id);
  const [selectedMemberByTeam, setSelectedMemberByTeam] = useState<Record<string, string>>({
    [INITIAL_TEAMS[0].id]: 'reviewer-qa',
    [INITIAL_TEAMS[1].id]: '$commander',
    [INITIAL_TEAMS[2].id]: 'single-worker',
  });

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<
    null | 'room' | 'context' | 'delivery' | 'events'
  >(null);

  const [workflowEditorOpen, setWorkflowEditorOpen] = useState(false);
  const [previewFilePath, setPreviewFilePath] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [taskDraft, setTaskDraft] = useState<NewTaskDraft>(() =>
    createInitialDraft(INITIAL_WORKSPACES, INITIAL_SETTINGS),
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 2800);
  };

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? teams[0],
    [teams, selectedTeamId],
  );

  const activeMemberId =
    selectedMemberByTeam[activeTeam.id] ?? activeTeam.members[0]?.id ?? '$commander';

  const activeMember = useMemo(
    () =>
      activeTeam.members.find((m) => m.id === activeMemberId) ??
      activeTeam.members[0],
    [activeTeam, activeMemberId],
  );

  const previewFile = useMemo(
    () =>
      previewFilePath
        ? activeTeam.deliverables.find((f) => f.path === previewFilePath) ?? null
        : null,
    [activeTeam, previewFilePath],
  );

  const handleSelectTeam = (teamId: string) => {
    setSelectedTeamId(teamId);
    setActivePage('workbench');
    setMobileSidebarOpen(false);
    setMemberModalOpen(false);
  };

  const handleDeleteTeam = (teamId: string) => {
    if (teams.length <= 1) {
      showToast('至少保留 1 个协作任务');
      return;
    }
    const target = teams.find((t) => t.id === teamId);
    if (!target) return;
    const remaining = teams.filter((t) => t.id !== teamId);
    setTeams(remaining);
    if (selectedTeamId === teamId && remaining[0]) {
      setSelectedTeamId(remaining[0].id);
      setMemberModalOpen(false);
    }
    showToast(`已删除任务「${target.name}」`);
  };

  const handleSelectMemberNode = (memberId: string) => {
    setSelectedMemberByTeam((prev) => ({
      ...prev,
      [activeTeam.id]: memberId,
    }));
    setMemberModalOpen(true);
  };

  const handleQuickAddAfter = (source: TeamMember) => {
    const extraCount = activeTeam.members.filter(
      (m) => m.responsibility !== 'commander' && m.responsibility !== 'planner',
    ).length;
    if (extraCount >= 12) {
      showToast('除总执行与策划外，最多配置 12 名成员');
      return;
    }

    const newMember: TeamMember = {
      id: `member-${Date.now().toString(36).slice(-5)}-${Math.random().toString(36).slice(2, 5)}`,
      name: `成员 ${extraCount + 1}`,
      responsibility: 'implementer',
      instructions: '完成策划分配的工作，提交交付和检查结果。',
      parentId: source.responsibility === 'commander' ? 'coordinator' : source.id,
      dependencies: [source.id],
      status: 'idle',
      model: { ...activeTeam.defaultModel },
      deliveredFilesCount: 0,
      reworkCount: 0,
      contextPercent: 0,
      updatedAt: '待派发',
      messages: [],
    };

    setTeams((prev) =>
      prev.map((t) =>
        t.id === activeTeam.id
          ? {
              ...t,
              members: [...t.members, newMember],
              updatedAt: nowHHMM(),
              events: [
                {
                  id: `ev-add-${Date.now()}`,
                  timestamp: nowHHMMSS(),
                  category: 'handoff',
                  title: `在「${source.name}」后追加成员「${newMember.name}」`,
                  detail: '可在画布右上角点击「编排」进一步编辑职责与前置依赖。',
                },
                ...t.events,
              ],
            }
          : t,
      ),
    );
    setSelectedMemberByTeam((prev) => ({
      ...prev,
      [activeTeam.id]: newMember.id,
    }));
    showToast(`已在「${source.name}」后添加「${newMember.name}」`);
  };

  const handleForceResetMemberContext = (teamId: string, memberId: string) => {
    const time = nowHHMM();
    const fullTime = nowHHMMSS();
    let targetName = '';
    setTeams((prev) =>
      prev.map((t) => {
        if (t.id !== teamId) return t;
        const result = forceResetMemberContext(t.members, memberId, time);
        if (!result.changed) return t;
        targetName = result.targetName;
        return {
          ...t,
          updatedAt: time,
          members: result.members,
          events: [
            {
              id: `ev-ctx-reset-${Date.now()}`,
              timestamp: fullTime,
              category: 'recovery',
              title: `强制重置「${result.targetName}」上下文`,
              detail: '已清空该执行节点当前上下文窗口（0%），下一步请求将按最新契约重新加载。',
            },
            ...t.events,
          ],
        };
      }),
    );
    const resolvedName =
      targetName ||
      teams.find((t) => t.id === teamId)?.members.find((m) => m.id === memberId)?.name ||
      '当前节点';
    showToast(`已强制重置「${resolvedName}」上下文（0%）`);
  };

  const handlePauseMemberBranch = (teamId: string, memberId: string) => {
    const time = nowHHMM();
    const fullTime = nowHHMMSS();
    const targetTeam = teams.find((t) => t.id === teamId);
    const preview = targetTeam
      ? pauseMemberBranch(targetTeam.members, memberId, time)
      : null;
    if (!preview || !preview.changed) return;

    setTeams((prev) =>
      prev.map((t) => {
        if (t.id !== teamId) return t;
        const result = pauseMemberBranch(t.members, memberId, time);
        if (!result.changed) return t;
        const hasOtherWorking = result.members.some(
          (m) => m.status === 'running' || m.status === 'reviewing',
        );
        return {
          ...t,
          phase: hasOtherWorking ? t.phase : 'paused',
          updatedAt: time,
          members: result.members,
          events: [
            {
              id: `ev-branch-pause-${Date.now()}`,
              timestamp: fullTime,
              category: 'recovery',
              title: `暂停「${result.targetName}」当前分支`,
              detail:
                result.affectedIds.length > 1
                  ? `已暂停该节点及其下游共 ${result.affectedIds.length} 个关联节点，历史交付与日志完整保留。`
                  : '已暂停该执行节点，历史交付与日志完整保留。',
            },
            ...t.events,
          ],
        };
      }),
    );
    showToast(
      preview.affectedIds.length > 1
        ? `已暂停「${preview.targetName}」当前分支（共暂停 ${preview.affectedIds.length} 个节点）`
        : `已暂停「${preview.targetName}」当前分支`,
    );
  };

  const handleConnectDependency = (fromId: string, toId: string) => {
    const result = connectMemberDependency(activeTeam.members, fromId, toId);
    if (!result.changed) {
      if (result.reason === 'cycle') {
        showToast('该连线会形成依赖环路，已阻止');
      } else if (result.reason === 'duplicate') {
        showToast('这两个节点之间已存在依赖连线');
      }
      return;
    }

    const fromName = activeTeam.members.find((m) => m.id === fromId)?.name ?? fromId;
    const toName = activeTeam.members.find((m) => m.id === toId)?.name ?? toId;
    const fullTime = nowHHMMSS();

    setTeams((prev) =>
      prev.map((t) =>
        t.id === activeTeam.id
          ? {
              ...t,
              members: result.members,
              updatedAt: nowHHMM(),
              events: [
                {
                  id: `ev-wire-${Date.now()}`,
                  timestamp: fullTime,
                  category: 'handoff',
                  title: `建立依赖连线：${fromName} → ${toName}`,
                  detail: `「${toName}」已新增接入「${fromName}」作为前置交付依赖。`,
                },
                ...t.events,
              ],
            }
          : t,
      ),
    );
    showToast(`已建立依赖连线：${fromName} → ${toName}`);
  };

  const handleDisconnectDependency = (fromId: string, toId: string) => {
    const result = disconnectMemberDependency(activeTeam.members, fromId, toId);
    if (!result.changed) return;

    const fromName = activeTeam.members.find((m) => m.id === fromId)?.name ?? fromId;
    const toName = activeTeam.members.find((m) => m.id === toId)?.name ?? toId;
    const fullTime = nowHHMMSS();

    setTeams((prev) =>
      prev.map((t) =>
        t.id === activeTeam.id
          ? {
              ...t,
              members: result.members,
              updatedAt: nowHHMM(),
              events: [
                {
                  id: `ev-unwire-${Date.now()}`,
                  timestamp: fullTime,
                  category: 'handoff',
                  title: `断开依赖连线：${fromName} → ${toName}`,
                  detail: `已从「${toName}」的前置依赖中移除「${fromName}」。`,
                },
                ...t.events,
              ],
            }
          : t,
      ),
    );
    showToast(`已断开依赖连线：${fromName} → ${toName}`);
  };

  const handleSendMessage = (teamId: string, memberId: string, text: string) => {
    const time = nowHHMM();
    const fullTime = nowHHMMSS();
    setTeams((prev) =>
      prev.map((team) => {
        if (team.id !== teamId) return team;
        const target = team.members.find((m) => m.id === memberId);
        const nextMembers = team.members.map((m) => {
          if (m.id !== memberId) return m;
          return {
            ...m,
            status: m.status === 'completed' || m.status === 'idle' ? ('running' as const) : m.status,
            contextPercent: Math.min(95, Math.max(16, m.contextPercent + 8)),
            updatedAt: time,
            messages: [
              ...m.messages,
              {
                id: `msg-u-${Date.now()}`,
                role: 'user' as const,
                senderLabel: '你',
                timestamp: time,
                content: text,
              },
              {
                id: `msg-a-${Date.now() + 1}`,
                role: 'assistant' as const,
                senderLabel: m.name,
                timestamp: time,
                content: `已收到指令并持久化写入本轮会话上下文，将按「${text.slice(0, 48)}${text.length > 48 ? '…' : ''}」推进执行并同步交付记录。`,
              },
            ],
          };
        });

        return {
          ...team,
          phase: team.phase === 'draft' ? 'working' : team.phase,
          updatedAt: time,
          members: nextMembers,
          events: [
            {
              id: `ev-${Date.now()}`,
              timestamp: fullTime,
              category: 'handoff',
              title: `向「${target?.name ?? memberId}」投递指令`,
              detail: text,
            },
            ...team.events,
          ],
        };
      }),
    );
    showToast('指令已送达目标成员会话');
  };

  const handleSupplementContinue = (teamId: string, text: string) => {
    const time = nowHHMM();
    const fullTime = nowHHMMSS();
    setTeams((prev) =>
      prev.map((team) => {
        if (team.id !== teamId) return team;
        const nextMembers = team.members.map((m) => {
          if (m.responsibility === 'commander') {
            return {
              ...m,
              status: 'running' as const,
              updatedAt: time,
              messages: [
                ...m.messages,
                {
                  id: `sup-u-${Date.now()}`,
                  role: 'user' as const,
                  senderLabel: '补充并继续',
                  timestamp: time,
                  content: text,
                },
                {
                  id: `sup-a-${Date.now() + 1}`,
                  role: 'assistant' as const,
                  senderLabel: m.name,
                  timestamp: time,
                  content:
                    '已沿用原团队会话与权限开启新一轮执行，已将补充决策同步至策划与受影响实施成员。',
                },
              ],
            };
          }
          if (m.status === 'blocked' || m.status === 'rework') {
            return { ...m, status: 'running' as const, updatedAt: time };
          }
          return m;
        });

        return {
          ...team,
          phase: 'working',
          pauseReason: undefined,
          needsAction: undefined,
          maxReworkRounds: team.maxReworkRounds + 1,
          updatedAt: time,
          members: nextMembers,
          roomMessages: [
            ...team.roomMessages,
            {
              id: `rm-sup-${Date.now()}`,
              fromName: '你（人工补充）',
              toName: '团队协调',
              kind: 'supplement',
              timestamp: time,
              content: text,
            },
          ],
          events: [
            {
              id: `ev-sup-${Date.now()}`,
              timestamp: fullTime,
              category: 'recovery',
              title: '人工补充后恢复执行',
              detail: `沿用原会话和权限继续一轮：${text}`,
            },
            ...team.events,
          ],
        };
      }),
    );
    showToast('已恢复团队执行，并沿用原会话与权限');
  };

  const handleContinueFinalReview = (teamId: string) => {
    const time = nowHHMM();
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              phase: 'integrating',
              pauseReason: undefined,
              needsAction: undefined,
              updatedAt: time,
            }
          : t,
      ),
    );
    showToast('已沿原协调会话继续最终复核');
  };

  const handleUpdateMemberModel = (
    teamId: string,
    memberId: string,
    model: ModelConfig,
  ) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              members: t.members.map((m) =>
                m.id === memberId ? { ...m, model } : m,
              ),
            }
          : t,
      ),
    );
    showToast('已更新该成员模型配置（下一步请求生效）');
  };

  const handleSwitchTeamWorkspace = (teamId: string, workspaceId: string) => {
    const ws = workspaces.find((w) => w.id === workspaceId);
    if (!ws) return;
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? { ...t, workspaceName: ws.title, directory: ws.directory }
          : t,
      ),
    );
    showToast(`已切换工作区至 ${ws.title}`);
  };

  const handleToggleTeamWorktree = (teamId: string, enabled: boolean) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? { ...t, executionMode: enabled ? 'git_parallel' : 'serial_shared' }
          : t,
      ),
    );
    showToast(enabled ? '已启用 Git 独立工作树并行' : '已切换为同目录串行');
  };

  const handleSaveWorkflow = (
    teamId: string,
    updatedMembers: TeamMember[],
    maxReworkRounds: number,
  ) => {
    const fullTime = nowHHMMSS();
    setTeams((prev) =>
      prev.map((team) => {
        if (team.id !== teamId) return team;
        return {
          ...team,
          maxReworkRounds,
          members: updatedMembers,
          updatedAt: nowHHMM(),
          events: [
            {
              id: `ev-wf-${Date.now()}`,
              timestamp: fullTime,
              category: 'handoff',
              title: '已更新团队执行编排',
              detail: `当前共 ${updatedMembers.length} 位成员（含总执行与策划），最大返工轮次 ${maxReworkRounds}，未变更的已完成成员保留交付不重跑。`,
            },
            ...team.events,
          ],
        };
      }),
    );
    setWorkflowEditorOpen(false);
    showToast('流程编排已保存，未变更已完成成员不重跑');
  };

  const handleRetrySourceDelivery = (teamId: string) => {
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId && t.sourceDelivery
          ? {
              ...t,
              sourceDelivery: {
                ...t.sourceDelivery,
                state: 'sent',
                error: undefined,
              },
            }
          : t,
      ),
    );
    showToast('已重新同步来源工单回传状态');
  };

  const handleCreateTask = (draft: NewTaskDraft) => {
    const time = nowHHMM();
    const fullTime = nowHHMMSS();
    const shortId = String(Math.floor(1000 + Math.random() * 9000));
    const ws = workspaces.find((w) => w.id === draft.workspaceId);
    const directory =
      draft.workspaceMode === 'existing' && ws
        ? ws.directory
        : `${settings.taskRootDir}/${draft.kind === 'team' ? `team-${shortId}` : `task-${shortId}`}`;
    const workspaceName =
      draft.workspaceMode === 'existing' && ws ? ws.title : `独立目录 ${shortId}`;

    const newId = `${draft.kind}-${shortId}`;

    // Map draft member IDs to unique runtime IDs so AI-generated dependsOn wires cleanly
    const idMap = new Map<string, string>();
    draft.customMembers.forEach((cm) => {
      idMap.set(cm.id, `${cm.id}-${shortId}`);
    });

    const members: TeamMember[] =
      draft.kind === 'single'
        ? [
            {
              id: 'single-worker',
              name: '单成员执行器',
              responsibility: 'implementer',
              instructions: draft.objective,
              parentId: null,
              dependencies: [],
              status: 'running',
              model: { ...draft.model },
              deliveredFilesCount: 0,
              reworkCount: 0,
              contextPercent: 12,
              updatedAt: time,
              messages: [
                {
                  id: `init-u-${shortId}`,
                  role: 'user',
                  senderLabel: '你',
                  timestamp: time,
                  content: draft.objective,
                },
                {
                  id: `init-a-${shortId}`,
                  role: 'assistant',
                  senderLabel: '单成员执行器',
                  timestamp: time,
                  content: `已接收后台任务，目标目录：${directory}。正在读取项目结构并按要求执行。`,
                },
              ],
            },
          ]
        : [
            {
              id: '$commander',
              name: '总执行',
              responsibility: 'commander',
              instructions: '理解需求，交接策划，汇报成品。',
              parentId: null,
              dependencies: [],
              status: 'idle',
              model: { ...draft.model },
              deliveredFilesCount: 0,
              reworkCount: 0,
              contextPercent: 0,
              updatedAt: time,
              messages: [
                {
                  id: `init-cu-${shortId}`,
                  role: 'user',
                  senderLabel: '你',
                  timestamp: time,
                  content: draft.objective,
                },
                {
                  id: `init-ca-${shortId}`,
                  role: 'assistant',
                  senderLabel: '总执行',
                  timestamp: time,
                  content: draft.strategySummary
                    ? `已按 AI 拆解方案组建团队（工作区：${directory}，${draft.executionMode === 'git_parallel' ? 'Git 独立并行' : '同目录串行'}）。\n拆解策略：${draft.strategySummary}\n已交接「策划」启动成员派发。`
                    : `已创建团队任务并确认工作区：${directory}（${draft.executionMode === 'git_parallel' ? 'Git 独立并行' : '同目录串行'}）。已交接「策划」拆解分工与验收命令。`,
                  handoffTarget: '策划',
                },
              ],
            },
            {
              id: 'coordinator',
              name: '策划',
              responsibility: 'planner',
              instructions: '核对分工，协调交付与最终复核。',
              parentId: '$commander',
              dependencies: ['$commander'],
              status: 'running',
              model: { ...draft.model },
              deliveredFilesCount: 0,
              reworkCount: 0,
              contextPercent: 14,
              updatedAt: time,
              messages: [
                {
                  id: `init-pa-${shortId}`,
                  role: 'assistant',
                  senderLabel: '策划',
                  timestamp: time,
                  content: `已确认 ${draft.customMembers.length} 名下游成员分工与依赖拓扑，正在下发任务单并登记 ${draft.interfaceChecks?.length ?? 0} 项接口验收命令。`,
                },
              ],
            },
            ...draft.customMembers.map((cm, idx, arr) => {
              const mappedDeps = (cm.dependsOn ?? [])
                .map((dep) => (dep === 'coordinator' ? 'coordinator' : idMap.get(dep)))
                .filter((x): x is string => Boolean(x));

              const isReviewer = cm.responsibility === 'reviewer';
              const fallbackImplIds = arr
                .filter((x) => x.responsibility !== 'reviewer')
                .map((x) => idMap.get(x.id)!)
                .filter(Boolean);

              const finalDeps =
                mappedDeps.length > 0
                  ? mappedDeps
                  : isReviewer && fallbackImplIds.length > 0
                    ? fallbackImplIds
                    : ['coordinator'];

              return {
                id: idMap.get(cm.id)!,
                name: cm.name,
                responsibility: cm.responsibility,
                instructions: cm.instructions,
                parentId: 'coordinator',
                dependencies: finalDeps,
                status: 'waiting' as const,
                model: { ...draft.model },
                worktreeBranch:
                  draft.executionMode === 'git_parallel'
                    ? `team-${shortId}/member-${idx + 1}`
                    : undefined,
                deliveredFilesCount: 0,
                reworkCount: 0,
                contextPercent: 0,
                updatedAt: '待派发',
                messages: [],
              };
            }),
          ];

    const newProject: TeamProject = {
      id: newId,
      code: `${draft.kind === 'team' ? 'team' : 'task'}-20261126-${shortId}`,
      kind: draft.kind,
      name: draft.title.trim(),
      objective: draft.objective.trim(),
      phase: draft.kind === 'team' ? 'planning' : 'working',
      executionMode: draft.executionMode,
      workspaceName,
      directory,
      permission: draft.permission,
      maxReworkRounds: draft.maxReworkRounds,
      currentReworkRound: 0,
      updatedAt: time,
      createdAt: `2026-11-26 ${time}`,
      defaultModel: { ...draft.model },
      members,
      reworkArcs: [],
      deliverables: [],
      interfaceChecks: (draft.interfaceChecks ?? []).map((chk, idx) => ({
        id: `chk-${shortId}-${idx + 1}`,
        name: chk.name,
        command: chk.command,
        status: 'pending' as const,
        memberName:
          draft.customMembers.find((m) => m.responsibility === 'reviewer')?.name ??
          '独立审查',
        runAt: '待验证',
        output: '等待前置实施交付后自动执行。',
      })),
      unverifiedNotes: [],
      roomMessages:
        draft.kind === 'team'
          ? [
              {
                id: `rm-init-${shortId}`,
                fromName: '总执行',
                toName: '策划',
                kind: 'handoff',
                timestamp: time,
                content: draft.aiGenerated
                  ? `已按 AI 自动拆解计划创建「${draft.title.trim()}」，共配置 ${draft.customMembers.length} 名下游成员。`
                  : `已接收新任务「${draft.title.trim()}」，移交策划开始分工编排。`,
              },
            ]
          : [],
      events: [
        {
          id: `ev-init-${shortId}`,
          timestamp: fullTime,
          category: 'dispatch',
          title: draft.aiGenerated
            ? 'AI 自动拆解并创建团队任务'
            : draft.kind === 'team'
              ? '新建团队协作任务'
              : '新建单成员后台任务',
          detail: `目标目录 ${directory}，执行模式：${draft.executionMode === 'git_parallel' ? 'Git 独立并行' : '同目录串行'}。`,
          policyVersion: 'v2.4.0',
        },
      ],
    };

    setTeams((prev) => [newProject, ...prev]);
    setSelectedTeamId(newProject.id);
    setSelectedMemberByTeam((prev) => ({
      ...prev,
      [newProject.id]: newProject.members[0].id,
    }));
    setTaskDraft(createInitialDraft(workspaces, settings));
    setNewTaskOpen(false);
    setActivePage('workbench');
    showToast(`已创建并进入「${newProject.name}」`);
  };

  const handleStopTeam = (teamId: string) => {
    const time = nowHHMM();
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              phase: 'stopped',
              updatedAt: time,
              members: t.members.map((m) =>
                m.status === 'running' || m.status === 'reviewing' || m.status === 'waiting'
                  ? { ...m, status: 'stopped' }
                  : m,
              ),
            }
          : t,
      ),
    );
    showToast('已停止任务，磁盘文件与历史记录已保留');
  };

  const handleRetryTeam = (teamId: string) => {
    const time = nowHHMM();
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              phase: 'working',
              pauseReason: undefined,
              needsAction: undefined,
              updatedAt: time,
              members: t.members.map((m) =>
                m.status === 'stopped' || m.status === 'blocked'
                  ? { ...m, status: 'running', updatedAt: time }
                  : m,
              ),
            }
          : t,
      ),
    );
    showToast('已重新发起执行');
  };

  const handleAddWorkspace = (title: string, directory: string, isGitRepo: boolean) => {
    const nextWs: WorkspaceItem = {
      id: `ws-${Date.now().toString(36)}`,
      title,
      directory,
      isGitRepo,
      branch: isGitRepo ? 'main' : undefined,
      lastUsedAt: '刚刚',
    };
    setWorkspaces((prev) => [...prev, nextWs]);
    showToast(`已添加工作区「${title}」`);
  };

  const handleRemoveWorkspace = (workspaceId: string) => {
    setWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
    showToast('已移除工作区登记（本地文件不受影响）');
  };

  const handleDispatchToWorkspace = (workspaceId: string) => {
    setTaskDraft((prev) => ({
      ...prev,
      workspaceMode: 'existing',
      workspaceId,
    }));
    setNewTaskOpen(true);
  };

  const handleUpdateSettings = (next: AppSettings, toastMsg?: string) => {
    setSettings(next);
    if (toastMsg) showToast(toastMsg);
  };

  const attentionCount = useMemo(
    () => teams.filter((t) => t.phase === 'paused' || Boolean(t.needsAction)).length,
    [teams],
  );

  const renderSettingsMenu = (compact = false) => (
    <SettingsMenuButton
      activePage={activePage}
      darkMode={darkMode}
      attentionCount={attentionCount}
      compact={compact}
      onNavigate={(page) => {
        setWorkspaceAutoAdd(false);
        setActivePage(page);
        setMobileSidebarOpen(false);
        setMemberModalOpen(false);
      }}
      onOpenSettingsSection={(sec) => {
        setSettingsSection(sec);
        setActivePage('settings');
        setMobileSidebarOpen(false);
        setMemberModalOpen(false);
      }}
      onToggleDarkMode={() => setDarkMode((v) => !v)}
    />
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Slim Sub-page Bar (hidden on Workbench for full-bleed topology canvas) */}
      <TopBar
        activePage={activePage}
        darkMode={darkMode}
        attentionCount={attentionCount}
        onNavigate={(page) => {
          setWorkspaceAutoAdd(false);
          setActivePage(page);
          setMobileSidebarOpen(false);
          setMemberModalOpen(false);
        }}
        onOpenSettingsSection={(sec) => {
          setSettingsSection(sec);
          setActivePage('settings');
          setMobileSidebarOpen(false);
          setMemberModalOpen(false);
        }}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onNewTask={() => setNewTaskOpen(true)}
      />

      {/* Active Page Body */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {activePage === 'workbench' && (
          <>
            {/* Column 1: Left Project Progress & Runtime Summary Sidebar (Desktop) */}
              <div className="hidden lg:block h-full shrink-0">
                <ProjectProgressSidebar
                  teams={teams}
                  activeTeam={activeTeam}
                  onSelectTeam={handleSelectTeam}
                  onDeleteTeam={handleDeleteTeam}
                  onNewTask={() => setNewTaskOpen(true)}
                  onOpenDeliveryDrawer={() => setActiveDrawer('delivery')}
                  onOpenWorkspaces={() => {
                    setWorkspaceAutoAdd(false);
                    setActivePage('workspaces');
                  }}
                  onAddWorkspaceEntry={() => {
                    setWorkspaceAutoAdd(true);
                    setActivePage('workspaces');
                  }}
                  onOpenWorkflowEditor={() => setWorkflowEditorOpen(true)}
                  onOpenEventDrawer={() => setActiveDrawer('events')}
                />
              </div>

              {/* Mobile Left Drawer with unified frosted glass & studio-pop-in */}
              {mobileSidebarOpen && (
                <div className="lg:hidden fixed inset-0 z-40 flex animate-studio-overlay">
                  <div className="h-full shadow-2xl studio-pop-in bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl">
                    <ProjectProgressSidebar
                      teams={teams}
                      activeTeam={activeTeam}
                      onSelectTeam={handleSelectTeam}
                      onDeleteTeam={handleDeleteTeam}
                      onNewTask={() => {
                        setMobileSidebarOpen(false);
                        setNewTaskOpen(true);
                      }}
                      onOpenDeliveryDrawer={() => {
                        setMobileSidebarOpen(false);
                        setActiveDrawer('delivery');
                      }}
                      onOpenWorkspaces={() => {
                        setMobileSidebarOpen(false);
                        setWorkspaceAutoAdd(false);
                        setActivePage('workspaces');
                      }}
                      onAddWorkspaceEntry={() => {
                        setMobileSidebarOpen(false);
                        setWorkspaceAutoAdd(true);
                        setActivePage('workspaces');
                      }}
                      onOpenWorkflowEditor={() => {
                        setMobileSidebarOpen(false);
                        setWorkflowEditorOpen(true);
                      }}
                      onOpenEventDrawer={() => {
                        setMobileSidebarOpen(false);
                        setActiveDrawer('events');
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="关闭侧栏遮罩"
                    onClick={() => setMobileSidebarOpen(false)}
                    className="flex-1 bg-slate-950/30 backdrop-blur-sm"
                  />
                </div>
              )}

              {/* Full-Width Node-Based SVG Topology Network Stage + Frosted Bottom Drawers */}
              <TeamCollaborationStage
                team={activeTeam}
                teams={teams}
                selectedMember={activeMember}
                memberModalOpen={memberModalOpen}
                activeDrawer={activeDrawer}
                settingsMenuSlot={renderSettingsMenu(false)}
                onChangeDrawer={setActiveDrawer}
                onSelectMemberNode={handleSelectMemberNode}
                onQuickAddAfter={handleQuickAddAfter}
                onConnectDependency={handleConnectDependency}
                onDisconnectDependency={handleDisconnectDependency}
                onForceResetMemberContext={handleForceResetMemberContext}
                onPauseMemberBranch={handlePauseMemberBranch}
                onOpenWorkflowEditor={() => setWorkflowEditorOpen(true)}
                onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
                onNewTask={() => setNewTaskOpen(true)}
                onPreviewFile={(path) => setPreviewFilePath(path)}
                onRetrySourceDelivery={handleRetrySourceDelivery}
              />

              {/* Right-Side Full-Height Frosted Glass Node Detail & Session Drawer */}
              <NodeDetailSessionModal
                open={memberModalOpen}
                team={activeTeam}
                member={activeMember}
                workspaces={workspaces}
                onClose={() => setMemberModalOpen(false)}
                onSelectMember={handleSelectMemberNode}
                onQuickAddAfter={handleQuickAddAfter}
                onConnectDependency={handleConnectDependency}
                onDisconnectDependency={handleDisconnectDependency}
                onOpenWorkflowEditor={() => setWorkflowEditorOpen(true)}
                onPreviewFile={(path) => setPreviewFilePath(path)}
                onSendMessage={handleSendMessage}
                onSupplementContinue={handleSupplementContinue}
                onUpdateMemberModel={handleUpdateMemberModel}
                onContinueFinalReview={handleContinueFinalReview}
                onSwitchTeamWorkspace={handleSwitchTeamWorkspace}
                onToggleTeamWorktree={handleToggleTeamWorktree}
              />
          </>
        )}

        {activePage === 'tasks' && (
          <TaskBoardView
            teams={teams}
            onOpenTeam={handleSelectTeam}
            onStopTeam={handleStopTeam}
            onRetryTeam={handleRetryTeam}
            onNewTask={() => setNewTaskOpen(true)}
          />
        )}

        {activePage === 'workspaces' && (
          <WorkspacesView
            key={workspaceAutoAdd ? 'workspaces-add' : 'workspaces-list'}
            workspaces={workspaces}
            teams={teams}
            initialAdding={workspaceAutoAdd}
            onAddWorkspace={handleAddWorkspace}
            onRemoveWorkspace={handleRemoveWorkspace}
            onDispatchToWorkspace={handleDispatchToWorkspace}
          />
        )}

        {activePage === 'settings' && (
          <SettingsView
            key={settingsSection}
            settings={settings}
            workspaces={workspaces}
            initialSection={settingsSection}
            onNavigate={(page) => setActivePage(page)}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {activePage === 'help' && <HelpView />}
      </div>

      {/* Modals */}
      {workflowEditorOpen && (
        <WorkflowEditorModal
          team={activeTeam}
          onClose={() => setWorkflowEditorOpen(false)}
          onSave={handleSaveWorkflow}
        />
      )}

      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFilePath(null)}
      />

      <NewTaskModal
        open={newTaskOpen}
        draft={taskDraft}
        workspaces={workspaces}
        onChangeDraft={setTaskDraft}
        onClose={() => setNewTaskOpen(false)}
        onSubmit={handleCreateTask}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[68px] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/92 dark:bg-slate-100/95 backdrop-blur-md text-white dark:text-slate-900 text-xs font-medium shadow-lg whitespace-nowrap pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
