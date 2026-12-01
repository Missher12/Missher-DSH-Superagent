import type { BoardColumn, TeamProject, WorkspaceItem } from '../types/superagent';

export function classifyTeamColumn(team: TeamProject): BoardColumn {
  if (team.phase === 'completed' || team.phase === 'stopped') {
    return 'ended';
  }
  if (team.phase === 'paused' || team.needsAction) {
    return 'attention';
  }
  if (team.phase === 'draft') {
    return 'queued';
  }
  const hasRunning = team.members.some(
    (m) => m.status === 'running' || m.status === 'reviewing' || m.status === 'rework',
  );
  if (hasRunning || team.phase === 'working' || team.phase === 'planning' || team.phase === 'reviewing' || team.phase === 'integrating' || team.phase === 'reporting') {
    return 'running';
  }
  return 'waiting';
}

export function filterTeamsForBoard(
  teams: TeamProject[],
  query: string,
  filter: 'all' | BoardColumn,
): Record<BoardColumn, TeamProject[]> {
  const q = query.trim().toLowerCase();
  const buckets: Record<BoardColumn, TeamProject[]> = {
    attention: [],
    running: [],
    queued: [],
    waiting: [],
    ended: [],
  };

  for (const team of teams) {
    const col = classifyTeamColumn(team);
    if (filter !== 'all' && col !== filter) continue;
    if (q) {
      const haystack = `${team.name} ${team.code} ${team.workspaceName} ${team.directory} ${team.objective}`.toLowerCase();
      if (!haystack.includes(q)) continue;
    }
    buckets[col].push(team);
  }

  return buckets;
}

export function getVisibleBoardColumns(
  buckets: Record<BoardColumn, TeamProject[]>,
  filter: 'all' | BoardColumn,
): BoardColumn[] {
  const order: BoardColumn[] = ['attention', 'running', 'queued', 'waiting', 'ended'];
  if (filter !== 'all') {
    return [filter];
  }
  // In "all" view, hide empty groups to keep the compact management page crisp
  return order.filter((col) => buckets[col].length > 0);
}

export function filterWorkspaces(workspaces: WorkspaceItem[], query: string): WorkspaceItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return workspaces;
  return workspaces.filter((ws) =>
    `${ws.title} ${ws.directory} ${ws.branch ?? ''}`.toLowerCase().includes(q),
  );
}

export function canRemoveWorkspace(
  workspace: WorkspaceItem,
  teams: TeamProject[],
): { allowed: boolean; reason?: string } {
  if (workspace.isRootTaskDir) {
    return { allowed: false, reason: 'Superagent 任务根工作区不可移除' };
  }
  const activeCount = teams.filter(
    (t) =>
      t.directory === workspace.directory &&
      t.phase !== 'completed' &&
      t.phase !== 'stopped',
  ).length;
  if (activeCount > 0) {
    return {
      allowed: false,
      reason: `该工作区仍有 ${activeCount} 个进行中或待处理任务，请先完成或停止`,
    };
  }
  return { allowed: true };
}

export function getTeamCompletionCounts(team: TeamProject): { done: number; total: number } {
  const workers = team.members.filter(
    (m) => m.responsibility !== 'commander' && m.responsibility !== 'planner',
  );
  const target = workers.length > 0 ? workers : team.members;
  const done = target.filter((m) => m.status === 'completed').length;
  return { done, total: target.length };
}

export type WorkspaceBranchState = 'active' | 'attention' | 'clean' | 'local';

export interface WorkspaceBranchStatus {
  state: WorkspaceBranchState;
  label: string;
  detail: string;
  branchLabel: string;
  pulse: boolean;
  totalTasks: number;
  activeTasks: number;
  deliverablesCount: number;
  activeWorktrees: string[];
}

export function deriveWorkspaceBranchStatus(
  workspace: WorkspaceItem,
  teams: TeamProject[],
): WorkspaceBranchStatus {
  const boundTeams = teams.filter(
    (t) => t.directory === workspace.directory || t.workspaceName === workspace.title,
  );
  const activeTeams = boundTeams.filter(
    (t) => t.phase !== 'completed' && t.phase !== 'stopped',
  );
  const deliverablesCount = boundTeams.reduce(
    (sum, t) => sum + t.deliverables.length,
    0,
  );
  const activeWorktrees = Array.from(
    new Set(
      activeTeams.flatMap((t) =>
        t.members
          .map((m) => m.worktreeBranch)
          .filter((b): b is string => Boolean(b)),
      ),
    ),
  );

  if (!workspace.isGitRepo) {
    return {
      state: 'local',
      label: workspace.isRootTaskDir ? '默认任务根区' : '本地目录',
      detail: workspace.isRootTaskDir
        ? '隔离存放独立任务子目录'
        : '非 Git 仓库 · 同目录串行执行',
      branchLabel: workspace.isRootTaskDir ? '受管根目录' : '本地目录',
      pulse: false,
      totalTasks: boundTeams.length,
      activeTasks: activeTeams.length,
      deliverablesCount,
      activeWorktrees: [],
    };
  }

  const branchLabel = workspace.branch ?? 'main';

  const attentionTeam = activeTeams.find(
    (t) =>
      t.phase === 'paused' ||
      Boolean(t.needsAction) ||
      t.members.some((m) => m.status === 'blocked' || m.status === 'rework'),
  );
  if (attentionTeam) {
    return {
      state: 'attention',
      label: '待人工介入',
      detail:
        attentionTeam.phase === 'paused'
          ? '已暂停 · 等待补充说明后恢复'
          : '存在返工或阻塞成员待确认',
      branchLabel,
      pulse: true,
      totalTasks: boundTeams.length,
      activeTasks: activeTeams.length,
      deliverablesCount,
      activeWorktrees,
    };
  }

  const runningTeam = activeTeams.find(
    (t) =>
      t.phase === 'working' ||
      t.phase === 'reviewing' ||
      t.phase === 'planning' ||
      t.phase === 'integrating' ||
      t.phase === 'reporting' ||
      t.members.some((m) => m.status === 'running' || m.status === 'reviewing'),
  );
  if (runningTeam) {
    const wtCount = activeWorktrees.length;
    return {
      state: 'active',
      label: wtCount > 0 ? '并行同步中' : '分支运行中',
      detail:
        wtCount > 0
          ? `${wtCount} 棵独立 worktree 并行活跃`
          : '当前分支正在执行受管任务',
      branchLabel,
      pulse: true,
      totalTasks: boundTeams.length,
      activeTasks: activeTeams.length,
      deliverablesCount,
      activeWorktrees,
    };
  }

  return {
    state: 'clean',
    label: '分支洁净',
    detail:
      boundTeams.length > 0
        ? `已完成 ${boundTeams.length} 个历史任务 · 工作树洁净`
        : '工作树洁净 · 支持并行 worktree',
    branchLabel,
    pulse: false,
    totalTasks: boundTeams.length,
    activeTasks: 0,
    deliverablesCount,
    activeWorktrees: [],
  };
}

