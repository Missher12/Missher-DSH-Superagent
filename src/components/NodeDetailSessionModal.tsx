import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  FileCode2,
  FileText,
  FolderGit2,
  GitBranch,
  Info,
  Layers,
  List,
  MessageSquare,
  Network,
  Plus,
  RotateCcw,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ModelConfig,
  TeamMember,
  TeamProject,
  WorkspaceItem,
} from '../types/superagent';
import { EFFORT_OPTIONS, MODEL_OPTIONS } from '../data/seedData';
import {
  getDependencyLineage,
  getMemberInputs,
  wouldCreateCycle,
} from '../utils/workflow';
import {
  buildMemberMiniTelemetry,
  type MemberContextPoint,
} from '../utils/analytics';
import { MemberStatusText, ROLE_LABELS } from './StatusLabel';
import { SessionStage } from './SessionStage';

function ContextTrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: MemberContextPoint }[];
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  return (
    <div className="rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-md px-2.5 py-1.5 text-[11px]">
      <span className="text-slate-500 dark:text-slate-400">{item.step}：</span>
      <span className="font-semibold text-blue-600 dark:text-blue-400 numeric-text">
        {item.usage}%
      </span>
    </div>
  );
}

interface NodeDetailSessionModalProps {
  open: boolean;
  team: TeamProject;
  member: TeamMember;
  workspaces: WorkspaceItem[];
  onClose: () => void;
  onSelectMember: (memberId: string) => void;
  onQuickAddAfter: (sourceMember: TeamMember) => void;
  onConnectDependency: (fromId: string, toId: string) => void;
  onDisconnectDependency: (fromId: string, toId: string) => void;
  onOpenWorkflowEditor: () => void;
  onPreviewFile: (path: string) => void;
  onSendMessage: (teamId: string, memberId: string, text: string) => void;
  onSupplementContinue: (teamId: string, text: string) => void;
  onUpdateMemberModel: (teamId: string, memberId: string, model: ModelConfig) => void;
  onContinueFinalReview: (teamId: string) => void;
  onSwitchTeamWorkspace: (teamId: string, workspaceId: string) => void;
  onToggleTeamWorktree: (teamId: string, enabled: boolean) => void;
}

type ModalTab = 'session' | 'details' | 'context';

function RoleBadgeIcon({ role }: { role: TeamMember['responsibility'] }) {
  if (role === 'commander') {
    return (
      <span className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center shrink-0">
        <List className="w-4 h-4" aria-hidden="true" />
      </span>
    );
  }
  if (role === 'planner') {
    return (
      <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900 inline-flex items-center justify-center shrink-0">
        <Network className="w-4 h-4" aria-hidden="true" />
      </span>
    );
  }
  if (role === 'reviewer') {
    return (
      <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 border border-blue-200/80 dark:border-blue-900 inline-flex items-center justify-center shrink-0">
        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 inline-flex items-center justify-center shrink-0">
      <Code2 className="w-4 h-4" aria-hidden="true" />
    </span>
  );
}

export function NodeDetailSessionModal({
  open,
  team,
  member,
  workspaces,
  onClose,
  onSelectMember,
  onQuickAddAfter,
  onConnectDependency,
  onDisconnectDependency,
  onOpenWorkflowEditor,
  onPreviewFile,
  onSendMessage,
  onSupplementContinue,
  onUpdateMemberModel,
  onContinueFinalReview,
  onSwitchTeamWorkspace,
  onToggleTeamWorktree,
}: NodeDetailSessionModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('session');
  const [addUpstreamOpen, setAddUpstreamOpen] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(true);
  const [snippetsOpen, setSnippetsOpen] = useState(true);

  useEffect(() => {
    setAddUpstreamOpen(false);
  }, [member.id, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const membersById = useMemo(
    () => new Map(team.members.map((m) => [m.id, m])),
    [team.members],
  );

  const lineage = useMemo(
    () => getDependencyLineage(team.members, member.id, 'delivery'),
    [team.members, member.id],
  );

  const upstreamMembers = lineage.directUpstreamIds
    .map((id) => membersById.get(id))
    .filter((m): m is TeamMember => Boolean(m));

  const downstreamMembers = lineage.directDownstreamIds
    .map((id) => membersById.get(id))
    .filter((m): m is TeamMember => Boolean(m));

  const availableUpstreamCandidates = useMemo(() => {
    if (member.responsibility === 'commander' || team.kind !== 'team') return [];
    const currentInputs = new Set(getMemberInputs(member, 'delivery'));
    return team.members.filter(
      (candidate) =>
        candidate.id !== member.id &&
        !currentInputs.has(candidate.id) &&
        !wouldCreateCycle(team.members, candidate.id, member.id),
    );
  }, [team.members, team.kind, member]);

  const memberDeliverables = useMemo(
    () => team.deliverables.filter((f) => f.memberId === member.id),
    [team.deliverables, member.id],
  );

  // Pull member's deliverables first; fall back to team-level deliverables for commander/planner/reviewer
  const snippetDeliverables = useMemo(() => {
    if (memberDeliverables.length > 0) return memberDeliverables;
    return team.deliverables.slice(0, 3);
  }, [memberDeliverables, team.deliverables]);

  // Pull associated interface verification reports relevant to this member or overall integration gate
  const snippetInterfaceChecks = useMemo(() => {
    if (team.interfaceChecks.length === 0) return [];
    const tokens = [
      member.name,
      ...memberDeliverables.map((d) => d.path.split('/').pop() ?? ''),
    ].filter(Boolean);
    const matched = team.interfaceChecks.filter(
      (chk) =>
        chk.memberName === member.name ||
        tokens.some(
          (t) =>
            chk.name.includes(t) ||
            chk.command.includes(t) ||
            chk.output.includes(t),
        ),
    );
    return matched.length > 0 ? matched : team.interfaceChecks;
  }, [team.interfaceChecks, member.name, memberDeliverables]);

  const executionStages = useMemo(() => {
    const stages = [
      { id: 'align', label: '需求对齐' },
      { id: 'plan', label: '策划拆解' },
      { id: 'build', label: '并行开发' },
      { id: 'review', label: '独立审查' },
      { id: 'summary', label: '交付汇总' },
    ] as const;

    let activeIndex = 0;
    if (member.status === 'running' || member.status === 'reviewing' || member.status === 'rework') {
      if (member.responsibility === 'commander') {
        activeIndex = team.phase === 'completed' || team.phase === 'reporting' || team.deliverables.length > 0 ? 4 : 0;
      } else if (member.responsibility === 'planner' || member.responsibility === 'manager') {
        activeIndex = 1;
      } else if (member.responsibility === 'implementer') {
        activeIndex = 2;
      } else {
        activeIndex = 3;
      }
    } else if (team.phase === 'completed' || team.phase === 'reporting') {
      activeIndex = 4;
    } else if (team.phase === 'reviewing' || team.phase === 'integrating' || team.phase === 'paused') {
      activeIndex = 3;
    } else if (team.phase === 'working') {
      activeIndex = 2;
    } else if (team.phase === 'planning') {
      activeIndex = 1;
    } else {
      activeIndex = 0;
    }

    return stages.map((stage, index) => ({
      ...stage,
      state:
        index === activeIndex
          ? ('active' as const)
          : index < activeIndex
            ? ('done' as const)
            : ('upcoming' as const),
    }));
  }, [member.responsibility, member.status, team.phase, team.deliverables.length]);

  const activeStageLabel =
    executionStages.find((s) => s.state === 'active')?.label ?? '并行开发';

  const relatedReworkArcs = useMemo(
    () =>
      team.reworkArcs.filter(
        (arc) => arc.toId === member.id || arc.fromId === member.id,
      ),
    [team.reworkArcs, member.id],
  );

  const telemetry = useMemo(
    () => buildMemberMiniTelemetry(team, member),
    [team, member],
  );

  const toolCallsCount = telemetry.toolCallsCount;

  const modelLabel =
    MODEL_OPTIONS.find((opt) => opt.id === member.model.modelId)?.label ??
    member.model.modelId;

  if (!open) return null;

  const successRingColor = !telemetry.hasDeliveryActivity
    ? '#94a3b8'
    : telemetry.deliverySuccessRate >= 90
      ? '#10b981'
      : telemetry.deliverySuccessRate >= 70
        ? '#2563eb'
        : '#f59e0b';

  const successGaugeData = telemetry.hasDeliveryActivity
    ? [
        { name: '达标', value: telemetry.deliverySuccessRate },
        { name: '余量', value: Math.max(0, 100 - telemetry.deliverySuccessRate) },
      ]
    : [
        { name: '达标', value: 0 },
        { name: '余量', value: 100 },
      ];

  const contextGradId = `member-ctx-grad-${member.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const barPct = Math.max(0, Math.min(100, member.contextPercent));
  const isWorking = member.status === 'running' || member.status === 'reviewing';
  const approxUsedK = Math.round((barPct / 100) * 128);
  const canDisconnectUpstream =
    team.kind === 'team' &&
    member.responsibility !== 'commander' &&
    upstreamMembers.length > 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${member.name} 节点详情与会话`}
      onClick={onClose}
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/25 backdrop-blur-[2px] animate-studio-overlay"
    >
      {/* Full-Height Flush Right Frosted Glass Drawer */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:w-[560px] lg:w-[620px] h-full bg-white/96 dark:bg-slate-950/96 backdrop-blur-xl border-l border-slate-200/90 dark:border-slate-800 shadow-2xl studio-pop-in flex flex-col overflow-hidden"
      >
        {/* Top Member Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <RoleBadgeIcon role={member.responsibility} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-semibold leading-none text-slate-950 dark:text-white truncate">
                  {member.name}
                </h2>
                <MemberStatusText status={member.status} />
                <span className="text-xs leading-none text-slate-400 numeric-text shrink-0">
                  · {member.updatedAt}
                </span>
              </div>
              <div className="text-xs leading-none text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate mt-1">
                <span>{ROLE_LABELS[member.responsibility]}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{modelLabel}</span>
                {member.worktreeBranch && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{member.worktreeBranch}</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭右侧弹窗"
            title="关闭 (Esc)"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Real-Time Member Telemetry Mini-Dashboard (Recharts) */}
        <div
          data-testid="member-mini-dashboard"
          className="px-5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/60 shrink-0"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] leading-none font-semibold text-slate-600 dark:text-slate-300">
              实时状态指标
            </span>
            <button
              type="button"
              onClick={() => setTelemetryOpen((v) => !v)}
              aria-expanded={telemetryOpen}
              className="inline-flex items-center gap-1 text-[11px] leading-none text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              <span>{telemetryOpen ? '收起' : '展开仪表盘'}</span>
              <ChevronDown
                className={`w-3 h-3 shrink-0 transition-transform ${telemetryOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {telemetryOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              {/* Left Card: Context Usage Trend AreaChart */}
              <div className="sm:col-span-7 rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200/85 dark:border-slate-800 px-3 py-2 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    上下文利用率趋势
                  </span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400 numeric-text">
                    {telemetry.currentContextPercent}% · {telemetry.approxUsedK}k/128k
                  </span>
                </div>
                <div
                  className="h-[62px] w-full mt-1 numeric-text"
                  data-testid="member-context-chart"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={telemetry.contextTrend}
                      margin={{ top: 6, right: 8, left: -24, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id={contextGradId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#2563eb" stopOpacity={0.3} />
                          <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="2 2"
                        vertical={false}
                        stroke="#cbd5e1"
                        strokeOpacity={0.55}
                      />
                      <XAxis
                        dataKey="step"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'var(--font-ui)' }}
                      />
                      <YAxis
                        domain={[
                          0,
                          Math.min(
                            100,
                            Math.max(40, Math.ceil((telemetry.currentContextPercent + 12) / 10) * 10),
                          ),
                        ]}
                        tickCount={3}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 9, fill: '#94a3b8', fontFamily: 'var(--font-ui)' }}
                      />
                      <Tooltip content={<ContextTrendTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="usage"
                        stroke="#2563eb"
                        strokeWidth={2}
                        dot={{ r: 2, fill: '#2563eb', strokeWidth: 0 }}
                        activeDot={{ r: 3.5, fill: '#0ea5e9', stroke: '#ffffff', strokeWidth: 1.5 }}
                        fill={`url(#${contextGradId})`}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Right Card: Delivery Success Rate Donut Gauge */}
              <div className="sm:col-span-5 rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200/85 dark:border-slate-800 px-3 py-2 flex items-center gap-2.5">
                <div
                  className="relative w-[56px] h-[56px] shrink-0 numeric-text"
                  data-testid="member-success-chart"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={successGaugeData}
                        dataKey="value"
                        cx="50%"
                        cy="50%"
                        startAngle={90}
                        endAngle={-270}
                        innerRadius={18}
                        outerRadius={26}
                        strokeWidth={0}
                        isAnimationActive={false}
                      >
                        <Cell fill={successRingColor} />
                        <Cell fill="#e2e8f0" className="dark:fill-slate-800" />
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="text-[11px] font-semibold text-slate-900 dark:text-white numeric-text">
                      {telemetry.hasDeliveryActivity
                        ? `${telemetry.deliverySuccessRate}%`
                        : '—'}
                    </span>
                  </div>
                </div>

                <div className="min-w-0 space-y-1 text-[11px] leading-none">
                  <div className="font-medium text-slate-600 dark:text-slate-300">
                    交付成功率
                  </div>
                  <div
                    className={`text-xs leading-none font-semibold ${
                      !telemetry.hasDeliveryActivity
                        ? 'text-slate-400'
                        : telemetry.deliverySuccessRate >= 90
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : telemetry.deliverySuccessRate >= 70
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {telemetry.successStatusLabel}
                  </div>
                  <div className="text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text truncate">
                    交付 {telemetry.deliverablesCount} · 返工 {telemetry.reworkCount}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3-Tab Segmented Bar (实时会话 / 节点详情 / 上下文) + Upstream/Downstream Jump Links */}
        <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-900/55 flex items-center justify-between gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="切换节点会话、详情与上下文"
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'session'}
              onClick={() => setActiveTab('session')}
              className={`h-7 px-2.5 rounded-md text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'session'
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>实时会话</span>
              <span className="text-xs leading-none font-normal text-slate-400 numeric-text">
                {member.messages.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'details'}
              onClick={() => setActiveTab('details')}
              className={`h-7 px-2.5 rounded-md text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'details'
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>节点详情</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'context'}
              onClick={() => setActiveTab('context')}
              className={`h-7 px-2.5 rounded-md text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'context'
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>上下文</span>
              <span className="text-xs leading-none font-normal text-slate-400 numeric-text">
                {barPct > 0 ? `${barPct}%` : '0%'}
              </span>
            </button>
          </div>

          {/* Clickable Upstream / Downstream Quick Jump */}
          <div className="hidden sm:flex min-w-0 items-center gap-1.5 text-[11px] leading-none text-slate-500 dark:text-slate-400 overflow-x-auto studio-scroll">
            {upstreamMembers.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectMember(upstreamMembers[0].id)}
                title={`跳转至前置节点：${upstreamMembers[0].name}`}
                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{upstreamMembers[0].name}</span>
              </button>
            )}
            {upstreamMembers.length > 0 && downstreamMembers.length > 0 && (
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                /
              </span>
            )}
            {downstreamMembers.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectMember(downstreamMembers[0].id)}
                title={`跳转至下游节点：${downstreamMembers[0].name}`}
                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{downstreamMembers[0].name}</span>
                <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* TAB 1: Full Interactive Member Session */}
        {activeTab === 'session' && (
          <SessionStage
            embedded
            team={team}
            member={member}
            workspaces={workspaces}
            onCollapsePane={onClose}
            onPreviewFile={onPreviewFile}
            onSendMessage={onSendMessage}
            onSupplementContinue={onSupplementContinue}
            onUpdateMemberModel={onUpdateMemberModel}
            onContinueFinalReview={onContinueFinalReview}
            onSwitchTeamWorkspace={onSwitchTeamWorkspace}
            onToggleTeamWorktree={onToggleTeamWorktree}
            bottomStreamSlot={
              <section
                aria-label="上下文片段"
                data-testid="session-context-snippets"
                className="mx-4 mb-2 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white/86 dark:bg-slate-900/75 backdrop-blur-md shadow-[0_6px_22px_-12px_rgba(15,23,42,0.14)] overflow-hidden shrink-0"
              >
                {/* Header Bar with CSS-Gradient Highlighted Active Execution Stage */}
                <div className="px-3 py-2 flex items-center justify-between gap-2 bg-gradient-to-r from-blue-50/85 via-sky-50/70 to-cyan-50/65 dark:from-blue-950/45 dark:via-sky-950/35 dark:to-cyan-950/30 border-b border-slate-200/75 dark:border-slate-800/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs leading-none font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                      <span>上下文片段</span>
                    </span>
                    {!snippetsOpen && (
                      <span
                        data-testid="active-execution-stage-badge"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] leading-none font-medium text-white bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 shadow-[0_2px_8px_-2px_rgba(37,99,235,0.45)] shrink-0"
                      >
                        <span>{activeStageLabel}</span>
                      </span>
                    )}
                    <span className="hidden sm:inline text-[11px] leading-none text-slate-500 dark:text-slate-400 numeric-text truncate">
                      · {snippetDeliverables.length} 份交付 ·{' '}
                      {snippetInterfaceChecks.filter((c) => c.status === 'passed').length}/
                      {snippetInterfaceChecks.length} 项校验
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSnippetsOpen((v) => !v)}
                    aria-expanded={snippetsOpen}
                    className="inline-flex items-center gap-1 text-[11px] leading-none font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors shrink-0"
                  >
                    <span>{snippetsOpen ? '收起' : '展开'}</span>
                    <ChevronDown
                      className={`w-3 h-3 shrink-0 transition-transform ${snippetsOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {snippetsOpen && (
                  <div className="px-3 py-2.5 space-y-2.5 max-h-[214px] overflow-y-auto studio-scroll">
                    {/* Execution Stage Stepper Ribbon with CSS Gradient Highlight on Active Stage */}
                    <div
                      data-testid="execution-stage-ribbon"
                      className="grid grid-cols-5 gap-1"
                    >
                      {executionStages.map((stage, idx) => (
                        <div
                          key={stage.id}
                          data-stage-state={stage.state}
                          className={`px-1.5 py-1 rounded-lg text-[11px] leading-none text-center truncate transition-all ${
                            stage.state === 'active'
                              ? 'font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 shadow-[0_3px_10px_-3px_rgba(37,99,235,0.5)]'
                              : stage.state === 'done'
                                ? 'font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-900/60'
                                : 'text-slate-400 dark:text-slate-500 bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/60 dark:border-slate-800/70'
                          }`}
                        >
                          <span className="numeric-text mr-0.5">{idx + 1}.</span>
                          <span>{stage.label}</span>
                        </div>
                      ))}
                    </div>

                    {/* Two-Column Snippet Grid: Deliverable Summaries + Interface Verification Reports */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Deliverable Document Summaries */}
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {memberDeliverables.length > 0 ? '本成员交付文档摘要' : '关联交付文档摘要'}
                          </span>
                          <span className="text-slate-400 numeric-text">
                            {snippetDeliverables.length} 份
                          </span>
                        </div>

                        {snippetDeliverables.length === 0 ? (
                          <div className="px-2.5 py-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-[11px] text-slate-400">
                            当前暂无交付文档，完成后将自动同步摘要。
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {snippetDeliverables.slice(0, 2).map((file) => {
                              const commentLine = file.content
                                .split('\n')
                                .map((l) => l.trim())
                                .find((l) => /^(\/\/|#|\*\s)/.test(l) && l.replace(/^(\/\/|#|\*)\s*/, '').trim().length > 6)
                                ?.replace(/^(\/\/|#|\*)\s*/, '')
                                .trim();
                              const changeLabel =
                                file.changeType === 'added'
                                  ? '新增文档'
                                  : file.changeType === 'report'
                                    ? '验收报告'
                                    : '变更更新';
                              const summaryLine =
                                commentLine ??
                                `${file.memberName} · ${changeLabel} · 更新于 ${file.updatedAt}`;
                              return (
                                <button
                                  key={file.path}
                                  type="button"
                                  onClick={() => onPreviewFile(file.path)}
                                  className="w-full text-left px-2.5 py-2 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/25 transition-colors space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] leading-none font-medium text-slate-800 dark:text-slate-200 truncate">
                                      <FileText className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                                      <span className="truncate">{file.path}</span>
                                    </span>
                                    <span className="text-[11px] leading-none font-medium text-emerald-700 dark:text-emerald-400 numeric-text shrink-0">
                                      +{file.linesAdded}/-{file.linesRemoved}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 leading-snug">
                                    {summaryLine}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Associated Interface Verification Reports */}
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            关联接口校验报告
                          </span>
                          <span className="text-slate-400 numeric-text">
                            {snippetInterfaceChecks.filter((c) => c.status === 'passed').length}/
                            {snippetInterfaceChecks.length} 通过
                          </span>
                        </div>

                        {snippetInterfaceChecks.length === 0 ? (
                          <div className="px-2.5 py-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-[11px] text-slate-400">
                            尚未触发接口契约与构建校验。
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {snippetInterfaceChecks.slice(0, 2).map((check) => {
                              const isActiveCheck =
                                check.status === 'pending' || check.status === 'failed';
                              return (
                                <div
                                  key={check.id}
                                  className={`px-2.5 py-2 rounded-xl border space-y-1 ${
                                    isActiveCheck
                                      ? 'border-blue-300/80 dark:border-blue-800/80 bg-gradient-to-r from-blue-50/90 via-sky-50/80 to-cyan-50/75 dark:from-blue-950/50 dark:via-sky-950/40 dark:to-cyan-950/35'
                                      : 'border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] leading-none font-medium text-slate-800 dark:text-slate-200 truncate">
                                      {check.status === 'passed' ? (
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                                      ) : check.status === 'failed' ? (
                                        <AlertCircle className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
                                      ) : (
                                        <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                                      )}
                                      <span className="truncate">{check.name}</span>
                                    </span>
                                    <span
                                      className={`text-[11px] leading-none font-medium shrink-0 ${
                                        check.status === 'passed'
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : check.status === 'failed'
                                            ? 'text-red-600 dark:text-red-400'
                                            : 'text-blue-600 dark:text-blue-400'
                                      }`}
                                    >
                                      {check.status === 'passed'
                                        ? '通过'
                                        : check.status === 'failed'
                                          ? '失败'
                                          : '校验中'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 leading-snug numeric-text">
                                    {check.output}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            }
          />
        )}

        {/* TAB 2: Full-Height Purposeful Node Details & Dependency Manager */}
        {activeTab === 'details' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-5 space-y-5 text-xs">
              {/* Top Metric Overview Grid (4 Cells) */}
              <section className="grid grid-cols-4 divide-x divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
                <div className="p-3 space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">上下文窗口</div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-white numeric-text">
                    {barPct > 0 ? `${barPct}%` : '0%'}
                  </div>
                </div>
                <div className="p-3 space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">交付文件</div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-white numeric-text">
                    {memberDeliverables.length} 份
                  </div>
                </div>
                <div className="p-3 space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">会话轮次</div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-white numeric-text">
                    {member.messages.length} 条
                  </div>
                </div>
                <div className="p-3 space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">返工次数</div>
                  <div
                    className={`text-sm font-semibold numeric-text ${
                      member.reworkCount > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-950 dark:text-white'
                    }`}
                  >
                    {member.reworkCount} 次
                  </div>
                </div>
              </section>

              {/* Mission Instructions */}
              <section className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                    节点职责与执行指令
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {ROLE_LABELS[member.responsibility]}
                  </span>
                </div>
                <p className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {member.instructions}
                </p>
              </section>

              {/* Inline Model & Runtime Config */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    执行模型
                  </span>
                  <select
                    aria-label="节点执行模型"
                    value={member.model.modelId}
                    onChange={(e) =>
                      onUpdateMemberModel(team.id, member.id, {
                        ...member.model,
                        modelId: e.target.value,
                      })
                    }
                    className="w-full h-9 px-3 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  >
                    {MODEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    思考强度
                  </span>
                  <select
                    aria-label="节点思考强度"
                    value={member.model.effort}
                    onChange={(e) =>
                      onUpdateMemberModel(team.id, member.id, {
                        ...member.model,
                        effort: e.target.value as ModelConfig['effort'],
                      })
                    }
                    className="w-full h-9 px-3 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  >
                    {EFFORT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </section>

              {/* Interactive Upstream & Downstream Dependency Manager */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                    编排依赖拓扑（支持多路接入）
                  </h3>
                  {availableUpstreamCandidates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAddUpstreamOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs leading-none font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>接入前置节点</span>
                    </button>
                  )}
                </div>

                {addUpstreamOpen && availableUpstreamCandidates.length > 0 && (
                  <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/70 space-y-2 studio-pop-in">
                    <div className="text-[11px] text-blue-900 dark:text-blue-200 font-medium">
                      选择要接入「{member.name}」的上游成员（也可直接在画布拖拽锚点连线）：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableUpstreamCandidates.map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => {
                            onConnectDependency(cand.id, member.id);
                            setAddUpstreamOpen(false);
                          }}
                          className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-slate-800 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{cand.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 numeric-text">
                      前置依赖（{upstreamMembers.length}）
                    </div>
                    {upstreamMembers.length === 0 ? (
                      <div className="px-3 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400">
                        入口节点（无前置依赖）
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {upstreamMembers.map((up) => (
                          <div
                            key={up.id}
                            className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center overflow-hidden hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectMember(up.id)}
                              className="flex-1 min-w-0 px-3 py-2 text-left flex items-center justify-between gap-2"
                            >
                              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {up.name}
                              </span>
                              <MemberStatusText status={up.status} />
                            </button>
                            {canDisconnectUpstream &&
                              !(member.responsibility === 'planner' && up.id === '$commander') && (
                                <button
                                  type="button"
                                  onClick={() => onDisconnectDependency(up.id, member.id)}
                                  aria-label={`移除前置依赖${up.name}`}
                                  title={`断开「${up.name}」的依赖连线`}
                                  className="px-2 py-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 border-l border-slate-100 dark:border-slate-800 transition-colors shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 numeric-text">
                      下游交接（{downstreamMembers.length}）
                    </div>
                    {downstreamMembers.length === 0 ? (
                      <div className="px-3 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400">
                        终态节点（无下游交接）
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {downstreamMembers.map((down) => (
                          <button
                            key={down.id}
                            type="button"
                            onClick={() => onSelectMember(down.id)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200/90 dark:border-slate-800 hover:border-blue-500 bg-white dark:bg-slate-900 text-left flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {down.name}
                            </span>
                            <MemberStatusText status={down.status} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Related Rework Loops */}
              {relatedReworkArcs.length > 0 && (
                <section className="space-y-2">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                    关联返工回路
                  </h3>
                  <div className="space-y-2">
                    {relatedReworkArcs.map((arc) => (
                      <div
                        key={arc.id}
                        className="p-3 rounded-xl bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-900/70 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-amber-900 dark:text-amber-200 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {membersById.get(arc.fromId)?.name ?? arc.fromId} →{' '}
                              {membersById.get(arc.toId)?.name ?? arc.toId}
                            </span>
                          </span>
                          <span className="numeric-text">退回 {arc.count} 次</span>
                        </div>
                        <p className="text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                          {arc.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Deliverables Owned by This Member */}
              <section className="space-y-2">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 numeric-text">
                  本节点交付文件（{memberDeliverables.length}）
                </h3>
                {memberDeliverables.length === 0 ? (
                  <p className="px-3 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400">
                    该节点尚未上报独立交付文件。
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {memberDeliverables.map((file) => (
                      <li key={file.path}>
                        <button
                          type="button"
                          onClick={() => onPreviewFile(file.path)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 text-left flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <FileCode2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                              {file.path}
                            </span>
                          </span>
                          <span className="numeric-text text-emerald-700 dark:text-emerald-400 shrink-0">
                            +{file.linesAdded} / -{file.linesRemoved}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Pinned Bottom Action Bar (Fills Drawer Edge-to-Edge Purposefully) */}
            <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center gap-2.5 shrink-0">
              {team.kind === 'team' && (
                <button
                  type="button"
                  onClick={() => onQuickAddAfter(member)}
                  className="flex-1 h-9 px-3 rounded-xl bg-blue-600 text-white hover:bg-blue-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>在此后追加下游成员</span>
                </button>
              )}
              {team.kind === 'team' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWorkflowEditor();
                  }}
                  className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Network className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>全局编排</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('session')}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>进入会话</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: Member Context Window & Working Memory Inspector */}
        {activeTab === 'context' && (
          <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-5 space-y-5 text-xs">
            {/* Context Window Usage Bar */}
            <section className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  当前会话上下文占用
                </span>
                <span className="font-semibold text-slate-900 dark:text-white numeric-text">
                  {approxUsedK}k / 128k tokens（{barPct}%）
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isWorking
                      ? 'studio-rainbow-bar'
                      : barPct > 75
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                  }`}
                  style={{ width: `${Math.max(barPct, 2)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 numeric-text">
                <span>模型：{modelLabel}</span>
                <span>
                  消息 {member.messages.length} 条 · 工具调用 {toolCallsCount} 次 · 交付 {memberDeliverables.length} 份
                </span>
              </div>
            </section>

            {/* Shared Team Objective & Workspace Context */}
            <section className="space-y-2">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                注入的任务与工作区上下文
              </h3>
              <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                    <FolderGit2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>{team.workspaceName}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 truncate max-w-[260px]">
                    {team.directory}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                  {team.objective}
                </p>
              </div>
            </section>

            {/* Upstream Inherited Handoff Context */}
            <section className="space-y-2">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 numeric-text">
                继承的上游交接上下文（{upstreamMembers.length}）
              </h3>
              {upstreamMembers.length === 0 ? (
                <p className="text-slate-400">当前为入口节点，直接承接用户需求上下文。</p>
              ) : (
                <div className="space-y-2">
                  {upstreamMembers.map((up) => (
                    <button
                      key={up.id}
                      type="button"
                      onClick={() => onSelectMember(up.id)}
                      className="w-full p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-500 bg-white dark:bg-slate-900 text-left space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {up.name}
                        </span>
                        <MemberStatusText status={up.status} />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {up.messages[up.messages.length - 1]?.content ?? up.instructions}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Referenced Interface Verification Commands */}
            {team.interfaceChecks.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  关联接口验收基线
                </h3>
                <ul className="space-y-1.5">
                  {team.interfaceChecks.map((chk) => (
                    <li
                      key={chk.id}
                      className="px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {chk.name}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {chk.status === 'passed'
                            ? '已通过'
                            : chk.status === 'failed'
                              ? '未通过'
                              : '验证中'}
                        </span>
                      </div>
                      <div className="text-[11px] code-block text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                        <Terminal className="w-3 h-3 shrink-0" />
                        <span className="truncate">{chk.command}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
