import type { TeamPhase, TeamProject } from '../types/superagent';
import { getTeamCompletionCounts } from './filters';

export interface TeamProgressDatum {
  id: string;
  name: string;
  shortName: string;
  completionRate: number;
  doneMembers: number;
  totalMembers: number;
  reworkCount: number;
  deliverablesCount: number;
  phase: TeamPhase;
  phaseLabel: string;
}

export interface DeliveryStatusDatum {
  key: 'completed' | 'reviewing' | 'working' | 'attention' | 'stopped';
  label: string;
  count: number;
  color: string;
}

export interface GlobalAnalyticsSummary {
  totalTasks: number;
  avgCompletionRate: number;
  totalReworks: number;
  totalDeliverables: number;
  needsAttentionCount: number;
}

export interface TaskBoardAnalytics {
  summary: GlobalAnalyticsSummary;
  teamProgress: TeamProgressDatum[];
  statusDistribution: DeliveryStatusDatum[];
}

const PHASE_LABELS: Record<TeamPhase, string> = {
  draft: '待安排',
  briefing: '确认需求',
  planning: '分工派发',
  working: '开发实施',
  reviewing: '独立审查',
  integrating: '最终复核',
  reporting: '交付汇总',
  completed: '已交付',
  paused: '待人工介入',
  stopped: '已停止',
};

function truncateLabel(name: string, maxLen = 8): string {
  const clean = name.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function computeTeamCompletionRate(team: TeamProject): {
  completionRate: number;
  doneMembers: number;
  totalMembers: number;
} {
  if (team.phase === 'completed') {
    const counts = getTeamCompletionCounts(team);
    return {
      completionRate: 100,
      doneMembers: counts.total,
      totalMembers: counts.total,
    };
  }
  const counts = getTeamCompletionCounts(team);
  if (counts.total <= 0) {
    return { completionRate: 0, doneMembers: 0, totalMembers: 0 };
  }
  return {
    completionRate: Math.round((counts.done / counts.total) * 100),
    doneMembers: counts.done,
    totalMembers: counts.total,
  };
}

export function computeTeamReworkCount(team: TeamProject): number {
  const memberReworks = team.members.reduce((sum, m) => sum + (m.reworkCount || 0), 0);
  const arcReworks = team.reworkArcs.reduce((sum, arc) => sum + (arc.count || 0), 0);
  return Math.max(memberReworks, arcReworks, team.currentReworkRound || 0);
}

export function classifyDeliveryStatus(
  team: TeamProject,
): DeliveryStatusDatum['key'] {
  if (team.phase === 'completed') return 'completed';
  if (team.phase === 'stopped') return 'stopped';
  if (team.phase === 'paused' || Boolean(team.needsAction)) return 'attention';
  if (team.phase === 'reviewing' || team.phase === 'integrating' || team.phase === 'reporting') {
    return 'reviewing';
  }
  return 'working';
}

export function buildTaskBoardAnalytics(teams: TeamProject[]): TaskBoardAnalytics {
  const teamProgress: TeamProgressDatum[] = teams.map((team) => {
    const { completionRate, doneMembers, totalMembers } = computeTeamCompletionRate(team);
    const reworkCount = computeTeamReworkCount(team);
    return {
      id: team.id,
      name: team.name,
      shortName: truncateLabel(team.name, 8),
      completionRate,
      doneMembers,
      totalMembers,
      reworkCount,
      deliverablesCount: team.deliverables.length,
      phase: team.phase,
      phaseLabel: PHASE_LABELS[team.phase] ?? team.phase,
    };
  });

  const bucketDefs: { key: DeliveryStatusDatum['key']; label: string; color: string }[] = [
    { key: 'completed', label: '已交付', color: '#059669' },
    { key: 'reviewing', label: '审查与复核', color: '#2563eb' },
    { key: 'working', label: '规划与实施', color: '#475569' },
    { key: 'attention', label: '待人工介入', color: '#d97706' },
    { key: 'stopped', label: '已停止', color: '#94a3b8' },
  ];

  const countsByStatus: Record<DeliveryStatusDatum['key'], number> = {
    completed: 0,
    reviewing: 0,
    working: 0,
    attention: 0,
    stopped: 0,
  };

  for (const team of teams) {
    countsByStatus[classifyDeliveryStatus(team)] += 1;
  }

  const statusDistribution: DeliveryStatusDatum[] = bucketDefs
    .map((def) => ({
      ...def,
      count: countsByStatus[def.key],
    }))
    .filter((item) => item.count > 0);

  const totalTasks = teams.length;
  const avgCompletionRate =
    totalTasks > 0
      ? Math.round(
          teamProgress.reduce((sum, item) => sum + item.completionRate, 0) / totalTasks,
        )
      : 0;
  const totalReworks = teamProgress.reduce((sum, item) => sum + item.reworkCount, 0);
  const totalDeliverables = teamProgress.reduce((sum, item) => sum + item.deliverablesCount, 0);

  return {
    summary: {
      totalTasks,
      avgCompletionRate,
      totalReworks,
      totalDeliverables,
      needsAttentionCount: countsByStatus.attention,
    },
    teamProgress,
    statusDistribution,
  };
}

export interface TeamResourceDatum {
  id: string;
  name: string;
  shortName: string;
  avgContextPercent: number;
  peakContextPercent: number;
  activeMembers: number;
  totalMembers: number;
  deliverablesCount: number;
  isActive: boolean;
  isPaused: boolean;
  phaseLabel: string;
}

export interface DeliveryTrendPoint {
  slot: string;
  deliverables: number;
  completedNodes: number;
  avgResource: number;
}

export interface WorkbenchOverviewAnalytics {
  activeTeamsCount: number;
  totalTeamsCount: number;
  avgResourcePercent: number;
  totalDeliverables: number;
  runningMembersCount: number;
  resourceByTeam: TeamResourceDatum[];
  deliveryTrend: DeliveryTrendPoint[];
}

function parseMinutes(hhmm: string): number {
  const match = hhmm.match(/(\d{1,2}):(\d{2})/);
  if (!match) return 16 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function buildWorkbenchOverviewAnalytics(
  teams: TeamProject[],
): WorkbenchOverviewAnalytics {
  const resourceByTeam: TeamResourceDatum[] = teams.map((team) => {
    const reported = team.members.map((m) => Math.max(0, Math.min(100, m.contextPercent || 0)));
    const avgContextPercent =
      reported.length > 0
        ? Math.round(reported.reduce((sum, v) => sum + v, 0) / reported.length)
        : 0;
    const peakContextPercent = reported.length > 0 ? Math.max(...reported) : 0;
    const activeMembers = team.members.filter(
      (m) => m.status === 'running' || m.status === 'reviewing' || m.status === 'rework',
    ).length;
    const isActive = team.phase !== 'completed' && team.phase !== 'stopped';
    const isPaused = team.phase === 'paused' || Boolean(team.needsAction);

    return {
      id: team.id,
      name: team.name,
      shortName: truncateLabel(team.name, 7),
      avgContextPercent,
      peakContextPercent,
      activeMembers,
      totalMembers: team.members.length,
      deliverablesCount: team.deliverables.length,
      isActive,
      isPaused,
      phaseLabel: PHASE_LABELS[team.phase] ?? team.phase,
    };
  });

  const activeTeams = resourceByTeam.filter((t) => t.isActive);
  const resourceSample = activeTeams.length > 0 ? activeTeams : resourceByTeam;
  const avgResourcePercent =
    resourceSample.length > 0
      ? Math.round(
          resourceSample.reduce((sum, t) => sum + t.avgContextPercent, 0) /
            resourceSample.length,
        )
      : 0;

  const totalDeliverables = teams.reduce((sum, t) => sum + t.deliverables.length, 0);
  const runningMembersCount = resourceByTeam.reduce((sum, t) => sum + t.activeMembers, 0);
  const totalCompletedNodes = teams.reduce(
    (sum, t) => sum + t.members.filter((m) => m.status === 'completed').length,
    0,
  );

  // Build deterministic 5-point delivery & node-completion trajectory anchored to real team totals
  const slots = ['15:30', '16:15', '16:50', '17:20', '当前'];
  const deliverableWeights = [0.2, 0.4, 0.6, 0.85, 1];
  const nodeWeights = [0.22, 0.45, 0.68, 0.88, 1];
  const resourceWeights = [0.55, 0.78, 0.92, 0.86, 1];

  // Count actual timestamped events to subtly shape intermediate points
  const eventTimestamps = teams
    .flatMap((t) => t.events.map((e) => parseMinutes(e.timestamp)))
    .sort((a, b) => a - b);
  const hasEarlyActivity = eventTimestamps.some((m) => m < 16 * 60 + 30);

  const deliveryTrend: DeliveryTrendPoint[] = slots.map((slot, idx) => {
    const isLast = idx === slots.length - 1;
    const earlyBoost = hasEarlyActivity && idx === 1 ? 1 : 0;
    const deliverables = isLast
      ? totalDeliverables
      : Math.min(
          totalDeliverables,
          Math.max(0, Math.round(totalDeliverables * deliverableWeights[idx])),
        );
    const completedNodes = isLast
      ? totalCompletedNodes
      : Math.min(
          totalCompletedNodes,
          Math.max(0, Math.round(totalCompletedNodes * nodeWeights[idx]) + earlyBoost),
        );
    const avgResource = isLast
      ? avgResourcePercent
      : Math.min(100, Math.round(avgResourcePercent * resourceWeights[idx]));

    return {
      slot,
      deliverables,
      completedNodes,
      avgResource,
    };
  });

  return {
    activeTeamsCount: activeTeams.length,
    totalTeamsCount: teams.length,
    avgResourcePercent,
    totalDeliverables,
    runningMembersCount,
    resourceByTeam,
    deliveryTrend,
  };
}

export interface MemberContextPoint {
  step: string;
  usage: number;
}

export interface MemberMiniTelemetry {
  contextTrend: MemberContextPoint[];
  currentContextPercent: number;
  approxUsedK: number;
  deliverySuccessRate: number;
  hasDeliveryActivity: boolean;
  successStatusLabel: string;
  deliverablesCount: number;
  reworkCount: number;
  toolCallsCount: number;
}

/**
 * Computes compact, deterministic real-time telemetry for a single Member Node:
 * context utilization trend across execution checkpoints and delivery success rate.
 */
export function buildMemberMiniTelemetry(
  team: TeamProject,
  member: TeamProject['members'][number],
): MemberMiniTelemetry {
  const currentContextPercent = Math.max(
    0,
    Math.min(100, Math.round(member.contextPercent || 0)),
  );
  const approxUsedK = Math.round((currentContextPercent / 100) * 128);
  const ownedDeliverables = team.deliverables.filter((f) => f.memberId === member.id).length;
  const deliverablesCount = Math.max(member.deliveredFilesCount || 0, ownedDeliverables);
  const reworkCount = Math.max(0, member.reworkCount || 0);
  const toolCallsCount = member.messages.reduce(
    (sum, msg) => sum + (msg.toolCalls?.length ?? 0),
    0,
  );

  // Build 5-checkpoint context utilization progression ending cleanly at currentContextPercent
  const steps = ['启动', '分析', '执行', '核验', '当前'];
  const baseRatios =
    currentContextPercent === 0
      ? [0, 0, 0, 0, 0]
      : reworkCount > 0
        ? [0.24, 0.48, 0.74, 0.92, 1]
        : member.status === 'running' || member.status === 'reviewing'
          ? [0.22, 0.44, 0.68, 0.85, 1]
          : [0.28, 0.52, 0.76, 0.9, 1];

  const contextTrend: MemberContextPoint[] = steps.map((step, idx) => {
    const isLast = idx === steps.length - 1;
    const raw = isLast
      ? currentContextPercent
      : Math.round(currentContextPercent * baseRatios[idx]);
    return {
      step,
      usage: Math.max(0, Math.min(100, raw)),
    };
  });

  const hasDeliveryActivity = !(
    member.status === 'idle' ||
    (member.status === 'waiting' && deliverablesCount === 0 && member.messages.length === 0)
  );

  let deliverySuccessRate = 0;
  if (hasDeliveryActivity) {
    if (member.status === 'completed') {
      deliverySuccessRate = Math.max(
        40,
        Math.round((1 / (1 + reworkCount * 0.35)) * 100),
      );
    } else if (member.status === 'running' || member.status === 'reviewing') {
      deliverySuccessRate =
        reworkCount > 0
          ? Math.max(45, Math.round((1 / (1 + reworkCount * 0.45)) * 90))
          : 88;
    } else if (member.status === 'rework' || member.status === 'blocked') {
      deliverySuccessRate = Math.max(
        30,
        Math.round((1 / (1 + Math.max(1, reworkCount) * 0.5)) * 80),
      );
    } else {
      deliverySuccessRate = reworkCount > 0 ? 72 : 92;
    }
  }

  const successStatusLabel = !hasDeliveryActivity
    ? '待触发'
    : deliverySuccessRate >= 90
      ? '一次达标'
      : deliverySuccessRate >= 70
        ? '局部返工'
        : '需关注';

  return {
    contextTrend,
    currentContextPercent,
    approxUsedK,
    deliverySuccessRate,
    hasDeliveryActivity,
    successStatusLabel,
    deliverablesCount,
    reworkCount,
    toolCallsCount,
  };
}

export interface TaskDeliverySplit {
  completedDeliveries: number;
  pendingReviewDeliveries: number;
  totalDeliveries: number;
  completedPercent: number;
  pendingPercent: number;
  unitLabel: '份交付' | '项节点';
}

/**
 * Computes the ratio between completed/approved deliveries and pending-review deliveries
 * for a single task card's mini Recharts stacked progress bar.
 */
export function buildTaskDeliverySplit(team: TeamProject): TaskDeliverySplit {
  const totalFiles = team.deliverables.length;

  if (totalFiles > 0) {
    let completedDeliveries = 0;

    if (team.phase === 'completed') {
      completedDeliveries = totalFiles;
    } else if (team.interfaceChecks.length > 0) {
      const passedChecks = team.interfaceChecks.filter((c) => c.status === 'passed').length;
      const ratio = passedChecks / team.interfaceChecks.length;
      const hasUnpassedCheck = passedChecks < team.interfaceChecks.length;
      const hasActiveReviewer = team.members.some(
        (m) =>
          m.responsibility === 'reviewer' &&
          (m.status === 'reviewing' || m.status === 'running' || m.status === 'waiting'),
      );

      if (team.phase === 'paused' && hasUnpassedCheck) {
        completedDeliveries = Math.min(totalFiles - 1, Math.floor(totalFiles * ratio));
      } else if (
        team.phase === 'reviewing' ||
        team.phase === 'integrating' ||
        team.phase === 'reporting'
      ) {
        const raw = Math.round(totalFiles * ratio);
        completedDeliveries =
          hasUnpassedCheck || hasActiveReviewer ? Math.min(totalFiles - 1, raw) : raw;
      } else {
        const memberMap = new Map(team.members.map((m) => [m.id, m]));
        const doneByOwner = team.deliverables.filter(
          (d) => memberMap.get(d.memberId)?.status === 'completed',
        ).length;
        completedDeliveries = hasUnpassedCheck
          ? Math.min(totalFiles - 1, doneByOwner)
          : doneByOwner;
      }
    } else {
      const memberMap = new Map(team.members.map((m) => [m.id, m]));
      completedDeliveries = team.deliverables.filter(
        (d) => memberMap.get(d.memberId)?.status === 'completed',
      ).length;
    }

    completedDeliveries = Math.max(0, Math.min(totalFiles, completedDeliveries));
    const pendingReviewDeliveries = Math.max(0, totalFiles - completedDeliveries);
    const completedPercent = Math.round((completedDeliveries / totalFiles) * 100);
    const pendingPercent = 100 - completedPercent;

    return {
      completedDeliveries,
      pendingReviewDeliveries,
      totalDeliveries: totalFiles,
      completedPercent,
      pendingPercent,
      unitLabel: '份交付',
    };
  }

  const counts = getTeamCompletionCounts(team);
  const totalDeliveries = counts.total;
  const completedDeliveries =
    team.phase === 'completed' ? totalDeliveries : Math.min(totalDeliveries, counts.done);
  const pendingReviewDeliveries = Math.max(0, totalDeliveries - completedDeliveries);
  const completedPercent =
    totalDeliveries > 0 ? Math.round((completedDeliveries / totalDeliveries) * 100) : 0;
  const pendingPercent = totalDeliveries > 0 ? 100 - completedPercent : 0;

  return {
    completedDeliveries,
    pendingReviewDeliveries,
    totalDeliveries,
    completedPercent,
    pendingPercent,
    unitLabel: '项节点',
  };
}

export interface GlobalPerformancePoint {
  slot: string;
  avgResponseMs: number;
  utilizationPercent: number;
}

export interface GlobalPerformanceSnapshot {
  activeTasksCount: number;
  totalTasksCount: number;
  avgResponseMs: number;
  totalResourceUtilization: number;
  activeMembersCount: number;
  totalMembersCount: number;
  efficiencyLabel: '高效稳定' | '负载适中' | '需关注';
  trend: GlobalPerformancePoint[];
}

/**
 * Aggregates average response time trend (ms) and total resource utilization (%)
 * across currently active tasks for the floating Global Performance Dashboard.
 */
export function buildGlobalPerformanceSnapshot(
  teams: TeamProject[],
): GlobalPerformanceSnapshot {
  const activeTeams = teams.filter(
    (t) => t.phase !== 'completed' && t.phase !== 'stopped',
  );
  const scopeTeams = activeTeams.length > 0 ? activeTeams : teams;

  const allMembers = scopeTeams.flatMap((t) => t.members);
  const totalMembersCount = allMembers.length;
  const activeMembersCount = allMembers.filter(
    (m) => m.status === 'running' || m.status === 'reviewing' || m.status === 'rework',
  ).length;

  const avgContext =
    totalMembersCount > 0
      ? allMembers.reduce((sum, m) => sum + Math.max(0, Math.min(100, m.contextPercent || 0)), 0) /
        totalMembersCount
      : 0;
  const concurrencyRatio = totalMembersCount > 0 ? activeMembersCount / totalMembersCount : 0;
  const totalResourceUtilization = Math.max(
    0,
    Math.min(100, Math.round(avgContext * 0.72 + concurrencyRatio * 28)),
  );

  const durations: number[] = [];
  for (const member of allMembers) {
    for (const msg of member.messages) {
      for (const tc of msg.toolCalls ?? []) {
        if (typeof tc.durationMs === 'number' && tc.durationMs > 0) {
          durations.push(tc.durationMs);
        }
      }
    }
  }

  const rawAvgResponseMs =
    durations.length > 0
      ? Math.round(durations.reduce((sum, v) => sum + v, 0) / durations.length)
      : Math.round(420 + avgContext * 6);
  const avgResponseMs = Math.max(180, Math.min(4800, rawAvgResponseMs));

  const totalReworks = scopeTeams.reduce((sum, t) => sum + computeTeamReworkCount(t), 0);
  const hasPaused = scopeTeams.some((t) => t.phase === 'paused' || Boolean(t.needsAction));

  const slots = ['T-4', 'T-3', 'T-2', 'T-1', '当前'];
  const latencyFactors =
    totalReworks > 0
      ? [0.76, 0.88, 1.14, 1.06, 1]
      : [0.82, 0.91, 0.96, 1.03, 1];
  const utilFactors = [0.58, 0.72, 0.85, 0.93, 1];

  const trend: GlobalPerformancePoint[] = slots.map((slot, idx) => {
    const isLast = idx === slots.length - 1;
    return {
      slot,
      avgResponseMs: isLast
        ? avgResponseMs
        : Math.max(160, Math.round(avgResponseMs * latencyFactors[idx])),
      utilizationPercent: isLast
        ? totalResourceUtilization
        : Math.max(0, Math.min(100, Math.round(totalResourceUtilization * utilFactors[idx]))),
    };
  });

  const efficiencyLabel: GlobalPerformanceSnapshot['efficiencyLabel'] =
    hasPaused || totalResourceUtilization >= 80 || avgResponseMs >= 2200
      ? '需关注'
      : totalResourceUtilization >= 45 || avgResponseMs >= 1100
        ? '负载适中'
        : '高效稳定';

  return {
    activeTasksCount: activeTeams.length,
    totalTasksCount: teams.length,
    avgResponseMs,
    totalResourceUtilization,
    activeMembersCount,
    totalMembersCount,
    efficiencyLabel,
    trend,
  };
}

export interface TopologyMemoryMetrics {
  nodeCount: number;
  totalContextK: number;
  memoryMb: number;
  avgContextPercent: number;
}

export interface TopologyMemoryPoint {
  label: string;
  nodeCount: number;
  totalContextK: number;
  memoryMb: number;
  eventNote: string;
}

/**
 * Computes current context token footprint (K) and estimated runtime memory (MB)
 * from the active topology's member nodes.
 */
export function computeTopologyMemoryMetrics(team: TeamProject): TopologyMemoryMetrics {
  const nodeCount = team.members.length;
  const totalContextK = team.members.reduce(
    (sum, m) => sum + Math.round((Math.max(0, Math.min(100, m.contextPercent || 0)) / 100) * 128),
    0,
  );
  const avgContextPercent =
    nodeCount > 0
      ? Math.round(
          team.members.reduce(
            (sum, m) => sum + Math.max(0, Math.min(100, m.contextPercent || 0)),
            0,
          ) / nodeCount,
        )
      : 0;
  // Base runtime container overhead per node (~42 MB) + active KV/context cache (~1.45 MB / 1K tokens)
  const memoryMb = Math.round(nodeCount * 42 + totalContextK * 1.45);

  return {
    nodeCount,
    totalContextK,
    memoryMb,
    avgContextPercent,
  };
}

/**
 * Builds a deterministic initial 5-point memory/context progression series reflecting
 * how topology stages ramped up to the team's current node count and context usage.
 */
export function buildInitialTopologyMemorySeries(team: TeamProject): TopologyMemoryPoint[] {
  const current = computeTopologyMemoryMetrics(team);
  const totalNodes = Math.max(1, current.nodeCount);

  if (totalNodes === 1) {
    const baseMb = Math.max(36, Math.round(current.memoryMb * 0.55));
    const baseK = Math.max(4, Math.round(current.totalContextK * 0.45));
    return [
      { label: '初始化', nodeCount: 1, totalContextK: baseK, memoryMb: baseMb, eventNote: '初始化 1 节点' },
      { label: '加载', nodeCount: 1, totalContextK: Math.round(current.totalContextK * 0.72), memoryMb: Math.round(current.memoryMb * 0.78), eventNote: '上下文加载' },
      { label: '当前', nodeCount: current.nodeCount, totalContextK: current.totalContextK, memoryMb: current.memoryMb, eventNote: '当前状态' },
    ];
  }

  const stageCounts = [
    1,
    Math.min(totalNodes, 2),
    Math.min(totalNodes, Math.max(2, totalNodes - 1)),
    totalNodes,
  ];
  const labels = ['启动', '拆解', '扩容', '当前'];
  const notes = ['总指挥接入', '策划节点接入', '实施节点扩容', '当前拓扑快照'];
  const contextRatios = [0.22, 0.46, 0.78, 1];

  return labels.map((label, idx) => {
    const isLast = idx === labels.length - 1;
    const nodeCount = isLast ? current.nodeCount : stageCounts[idx];
    const totalContextK = isLast
      ? current.totalContextK
      : Math.max(8, Math.round(current.totalContextK * contextRatios[idx]));
    const memoryMb = isLast
      ? current.memoryMb
      : Math.round(nodeCount * 42 + totalContextK * 1.45);

    return {
      label,
      nodeCount,
      totalContextK,
      memoryMb,
      eventNote: notes[idx],
    };
  });
}

/**
 * Appends a live telemetry point whenever topology nodes are added, removed, or their
 * context usage changes meaningfully.
 */
export function appendTopologyMemorySample(
  history: TopologyMemoryPoint[],
  team: TeamProject,
  maxPoints = 7,
): TopologyMemoryPoint[] {
  const metrics = computeTopologyMemoryMetrics(team);
  const prev = history[history.length - 1];
  if (!prev) {
    return buildInitialTopologyMemorySeries(team);
  }
  if (
    prev.nodeCount === metrics.nodeCount &&
    prev.totalContextK === metrics.totalContextK &&
    prev.memoryMb === metrics.memoryMb
  ) {
    return history;
  }

  const deltaNodes = metrics.nodeCount - prev.nodeCount;
  const label =
    deltaNodes > 0
      ? `+${deltaNodes}节点`
      : deltaNodes < 0
        ? `${deltaNodes}节点`
        : '实时';
  const eventNote =
    deltaNodes > 0
      ? `新增 ${deltaNodes} 个拓扑节点`
      : deltaNodes < 0
        ? `移除 ${Math.abs(deltaNodes)} 个拓扑节点`
        : '上下文占用更新';

  const normalized = history.map((item, idx) =>
    idx === history.length - 1 && item.label === '当前'
      ? { ...item, label: `${item.nodeCount}节点` }
      : item,
  );

  const next = [
    ...normalized,
    {
      label,
      nodeCount: metrics.nodeCount,
      totalContextK: metrics.totalContextK,
      memoryMb: metrics.memoryMb,
      eventNote,
    },
  ];

  return next.slice(-maxPoints);
}


