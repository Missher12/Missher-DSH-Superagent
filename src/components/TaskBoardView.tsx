import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Folder,
  RefreshCw,
  Search,
  StopCircle,
  User,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BoardColumn, TeamProject } from '../types/superagent';
import {
  filterTeamsForBoard,
  getTeamCompletionCounts,
  getVisibleBoardColumns,
} from '../utils/filters';
import {
  buildTaskBoardAnalytics,
  buildTaskDeliverySplit,
  type DeliveryStatusDatum,
  type TaskDeliverySplit,
  type TeamProgressDatum,
} from '../utils/analytics';
import { PhaseStatusText } from './StatusLabel';

interface TaskBoardViewProps {
  teams: TeamProject[];
  onOpenTeam: (teamId: string) => void;
  onStopTeam: (teamId: string) => void;
  onRetryTeam: (teamId: string) => void;
  onNewTask: () => void;
}

const COLUMN_META: Record<BoardColumn, { label: string; emptyHint: string }> = {
  attention: { label: '需要处理', emptyHint: '当前没有等待人工补充或确认的任务。' },
  running: { label: '执行中', emptyHint: '当前没有正在运行的任务。' },
  queued: { label: '排队中', emptyHint: '当前没有排队等待启动的任务。' },
  waiting: { label: '等待后续触发', emptyHint: '当前没有等待外部触发的任务。' },
  ended: { label: '已结束', emptyHint: '暂无已完成或已停止的历史任务。' },
};

const FILTER_TABS: { id: 'all' | BoardColumn; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'attention', label: '需要处理' },
  { id: 'running', label: '执行中' },
  { id: 'queued', label: '排队中' },
  { id: 'waiting', label: '等待后续' },
  { id: 'ended', label: '已结束' },
];

const GLASS_CARD_CLASS =
  'bg-white/86 dark:bg-slate-900/82 backdrop-blur-md rounded-2xl border border-slate-200/85 dark:border-slate-800/90 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.6)]';

interface ProgressTooltipProps {
  active?: boolean;
  payload?: { payload?: TeamProgressDatum }[];
}

function ProgressTooltip({ active, payload }: ProgressTooltipProps) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  return (
    <div className="rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-lg px-3.5 py-2.5 text-xs space-y-1.5 max-w-[260px]">
      <div className="font-semibold text-slate-950 dark:text-white leading-snug">
        {item.name}
      </div>
      <div className="text-slate-500 dark:text-slate-400">
        当前阶段：{item.phaseLabel}
      </div>
      <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-300">完成进度</span>
          <span className="font-semibold text-blue-600 dark:text-blue-400 numeric-text">
            {item.completionRate}% ({item.doneMembers}/{item.totalMembers})
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-300">累计返工</span>
          <span className="font-semibold text-amber-700 dark:text-amber-400 numeric-text">
            {item.reworkCount} 次
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-300">交付文件</span>
          <span className="font-medium text-slate-800 dark:text-slate-200 numeric-text">
            {item.deliverablesCount} 份
          </span>
        </div>
      </div>
    </div>
  );
}

interface StatusTooltipProps {
  active?: boolean;
  payload?: { payload?: DeliveryStatusDatum }[];
  total: number;
}

function StatusTooltip({ active, payload, total }: StatusTooltipProps) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
  return (
    <div className="rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-lg px-3 py-2 text-xs">
      <div className="font-semibold text-slate-950 dark:text-white">{item.label}</div>
      <div className="text-slate-600 dark:text-slate-300 mt-0.5 numeric-text">
        {item.count} 个任务 · 占比 {pct}%
      </div>
    </div>
  );
}

interface MiniDeliveryTooltipProps {
  active?: boolean;
  split: TaskDeliverySplit;
}

function MiniDeliveryTooltip({ active, split }: MiniDeliveryTooltipProps) {
  if (!active) return null;
  return (
    <div className="rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-lg px-3 py-2 text-[11px] space-y-1 whitespace-nowrap">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
          <span>已完成交付</span>
        </span>
        <span className="font-semibold text-emerald-700 dark:text-emerald-400 numeric-text">
          {split.completedDeliveries} {split.unitLabel} ({split.completedPercent}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
          <span>待审查交付</span>
        </span>
        <span className="font-semibold text-amber-700 dark:text-amber-400 numeric-text">
          {split.pendingReviewDeliveries} {split.unitLabel} ({split.pendingPercent}%)
        </span>
      </div>
    </div>
  );
}

function TaskMiniDeliveryBar({ split }: { split: TaskDeliverySplit }) {
  const chartData = useMemo(
    () => [
      {
        name: '交付比例',
        completed: split.completedPercent,
        pending: split.pendingPercent,
      },
    ],
    [split.completedPercent, split.pendingPercent],
  );

  const completedRadius: [number, number, number, number] =
    split.pendingPercent === 0 ? [4, 4, 4, 4] : [4, 0, 0, 4];
  const pendingRadius: [number, number, number, number] =
    split.completedPercent === 0 ? [4, 4, 4, 4] : [0, 4, 4, 0];

  return (
    <div
      data-testid="task-mini-delivery-bar"
      className="pt-1.5 max-w-[300px] space-y-1"
      aria-label={`已完成交付 ${split.completedDeliveries} ${split.unitLabel}，待审查交付 ${split.pendingReviewDeliveries} ${split.unitLabel}`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
        <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            <span className="numeric-text">已完成交付 {split.completedDeliveries}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
            <span className="numeric-text">待审查交付 {split.pendingReviewDeliveries}</span>
          </span>
        </span>
        <span className="numeric-text font-medium text-slate-600 dark:text-slate-300 shrink-0">
          {split.completedPercent}%
        </span>
      </div>

      <div className="h-[10px] w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden numeric-text">
        <ResponsiveContainer width="100%" height={10}>
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            barCategoryGap={0}
          >
            <XAxis type="number" domain={[0, 100]} hide />
            <YAxis type="category" dataKey="name" hide />
            <Tooltip
              cursor={false}
              wrapperStyle={{ zIndex: 40 }}
              content={<MiniDeliveryTooltip split={split} />}
            />
            <Bar
              dataKey="completed"
              stackId="delivery"
              fill="#10b981"
              barSize={10}
              radius={completedRadius}
              isAnimationActive={false}
            />
            <Bar
              dataKey="pending"
              stackId="delivery"
              fill="#f59e0b"
              barSize={10}
              radius={pendingRadius}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function TaskBoardView({
  teams,
  onOpenTeam,
  onStopTeam,
  onRetryTeam,
  onNewTask,
}: TaskBoardViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | BoardColumn>('all');
  const [confirmStop, setConfirmStop] = useState<TeamProject | null>(null);

  useEffect(() => {
    if (!confirmStop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmStop(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmStop]);

  const analytics = useMemo(() => buildTaskBoardAnalytics(teams), [teams]);
  const allBuckets = useMemo(() => filterTeamsForBoard(teams, '', 'all'), [teams]);
  const buckets = useMemo(
    () => filterTeamsForBoard(teams, query, filter),
    [teams, query, filter],
  );
  const visibleColumns = useMemo(
    () => getVisibleBoardColumns(buckets, filter),
    [buckets, filter],
  );

  const maxReworkDomain = useMemo(() => {
    const maxVal = Math.max(0, ...analytics.teamProgress.map((t) => t.reworkCount));
    return Math.max(3, maxVal + 1);
  }, [analytics.teamProgress]);

  return (
    <main className="flex-1 studio-page-scroll studio-scroll studio-canvas-bg">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {/* Frosted Header & Search */}
        <header className={`${GLASS_CARD_CLASS} px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-slate-950 dark:text-white tracking-tight">
              任务看板与全局统计
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              直观概览各团队任务完成进度、返工次数与交付状态分布，点击柱状条或任务条目可直接进入协作画布。
            </p>
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索任务标题、编号或目录..."
              aria-label="搜索任务"
              className="w-full h-9 pl-9 pr-3 text-xs rounded-xl bg-slate-50/85 dark:bg-slate-950/75 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all"
            />
          </div>
        </header>

        {/* Global KPI Summary Row */}
        <section
          aria-label="全局任务指标概览"
          className={`${GLASS_CARD_CLASS} grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100/90 dark:divide-slate-800 overflow-hidden`}
        >
          <div className="px-4 sm:px-5 py-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">受管任务总数</div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-slate-950 dark:text-white numeric-text">
                {analytics.summary.totalTasks}
              </span>
              <span className="text-xs text-slate-400 whitespace-nowrap">个项目</span>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">平均完成进度</div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-blue-600 dark:text-blue-400 numeric-text">
                {analytics.summary.avgCompletionRate}%
              </span>
              <span className="text-xs text-slate-400 whitespace-nowrap">成员交付</span>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">累计返工次数</div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-amber-700 dark:text-amber-400 numeric-text">
                {analytics.summary.totalReworks}
              </span>
              <span className="text-xs text-slate-400 whitespace-nowrap">次退回</span>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">已产出交付文件</div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 numeric-text">
                {analytics.summary.totalDeliverables}
              </span>
              <span className="text-xs text-slate-400 whitespace-nowrap">份文件</span>
            </div>
          </div>
        </section>

        {/* Recharts Visual Analytics Grid */}
        {teams.length > 0 && (
          <section
            aria-label="团队进度与交付状态统计图表"
            className="grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            {/* Chart 1: Completion Rate & Rework Count by Team */}
            <div className={`lg:col-span-7 ${GLASS_CARD_CLASS} p-5 flex flex-col`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                    各团队完成进度与返工对比
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    左轴为成员完成率（%），右轴为累计返工次数
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" aria-hidden="true" />
                    <span>完成进度</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" aria-hidden="true" />
                    <span>返工次数</span>
                  </span>
                </div>
              </div>

              <div className="h-[230px] w-full numeric-text" data-testid="progress-bar-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.teamProgress}
                    margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
                    barGap={6}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                      strokeOpacity={0.65}
                    />
                    <XAxis
                      dataKey="shortName"
                      tickLine={false}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'var(--font-ui)' }}
                    />
                    <YAxis
                      yAxisId="progress"
                      domain={[0, 100]}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'var(--font-ui)' }}
                    />
                    <YAxis
                      yAxisId="rework"
                      orientation="right"
                      allowDecimals={false}
                      domain={[0, maxReworkDomain]}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}次`}
                      tick={{ fontSize: 11, fill: '#94a3b8', fontFamily: 'var(--font-ui)' }}
                    />
                    <Tooltip
                      content={<ProgressTooltip />}
                      cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                    />
                    <Bar
                      yAxisId="progress"
                      dataKey="completionRate"
                      name="完成进度"
                      fill="#2563eb"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={34}
                      isAnimationActive={false}
                      cursor="pointer"
                      onClick={(barData) => {
                        const id = (barData as { id?: string })?.id;
                        if (id) onOpenTeam(id);
                      }}
                    />
                    <Bar
                      yAxisId="rework"
                      dataKey="reworkCount"
                      name="返工次数"
                      fill="#f59e0b"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={24}
                      isAnimationActive={false}
                      cursor="pointer"
                      onClick={(barData) => {
                        const id = (barData as { id?: string })?.id;
                        if (id) onOpenTeam(id);
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Delivery Status Distribution Donut */}
            <div className={`lg:col-span-5 ${GLASS_CARD_CLASS} p-5 flex flex-col`}>
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                  全局交付状态分布
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  按当前阶段统计所有团队与单成员任务占比
                </p>
              </div>

              <div className="flex-1 flex flex-col sm:flex-row items-center gap-4">
                <div
                  className="relative h-[200px] w-[200px] shrink-0 numeric-text"
                  data-testid="status-pie-chart"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.statusDistribution}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={84}
                        paddingAngle={3}
                        strokeWidth={0}
                        isAnimationActive={false}
                      >
                        {analytics.statusDistribution.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={<StatusTooltip total={analytics.summary.totalTasks} />}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-semibold text-slate-950 dark:text-white numeric-text">
                      {analytics.summary.totalTasks}
                    </span>
                    <span className="text-[11px] text-slate-400">总任务</span>
                  </div>
                </div>

                <ul className="flex-1 w-full space-y-2.5 text-xs">
                  {analytics.statusDistribution.map((entry) => {
                    const pct =
                      analytics.summary.totalTasks > 0
                        ? Math.round((entry.count / analytics.summary.totalTasks) * 100)
                        : 0;
                    return (
                      <li
                        key={entry.key}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0 text-slate-700 dark:text-slate-300">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: entry.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{entry.label}</span>
                        </span>
                        <span className="numeric-text text-slate-500 dark:text-slate-400 shrink-0">
                          <strong className="font-semibold text-slate-900 dark:text-slate-100">
                            {entry.count}
                          </strong>{' '}
                          · {pct}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* Segmented Status Filters */}
        <div
          role="tablist"
          aria-label="按任务状态筛选"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            const count =
              tab.id === 'all' ? teams.length : allBuckets[tab.id].length;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`h-8 px-3 rounded-lg text-xs leading-none font-medium transition-all whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-white/60 dark:hover:bg-slate-900/50'
                }`}
              >
                <span>{tab.label}</span>
                <span className="numeric-text text-xs leading-none font-normal text-slate-400 dark:text-slate-500">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Task Groups */}
        {visibleColumns.length === 0 ? (
          <div className={`${GLASS_CARD_CLASS} p-10 text-center space-y-3`}>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              没有找到符合条件的任务
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              尝试清空搜索条件，或创建一个新的多智能体团队任务。
            </p>
            <button
              type="button"
              onClick={onNewTask}
              className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              新建任务
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {visibleColumns.map((col) => {
              const items = buckets[col];
              const meta = COLUMN_META[col];
              return (
                <section key={col} aria-label={meta.label} className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <span>{meta.label}</span>
                      <span className="numeric-text text-slate-400 dark:text-slate-500">
                        {items.length}
                      </span>
                    </h2>
                  </div>

                  {items.length === 0 ? (
                    <div className={`${GLASS_CARD_CLASS} px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400`}>
                      {meta.emptyHint}
                    </div>
                  ) : (
                    <ul className={`${GLASS_CARD_CLASS} divide-y divide-slate-100/90 dark:divide-slate-800 overflow-hidden`}>
                      {items.map((team) => {
                        const counts = getTeamCompletionCounts(team);
                        const deliverySplit = buildTaskDeliverySplit(team);
                        const canStop =
                          team.phase !== 'completed' && team.phase !== 'stopped';
                        const canRetry =
                          team.phase === 'stopped' || team.phase === 'paused';

                        return (
                          <li
                            key={team.id}
                            className="px-4 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 min-w-0">
                                {team.kind === 'team' ? (
                                  <Users
                                    className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <User
                                    className="w-4 h-4 text-slate-500 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => onOpenTeam(team.id)}
                                  className="text-sm font-semibold text-slate-950 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-left truncate transition-colors"
                                >
                                  {team.name}
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-none text-slate-500 dark:text-slate-400">
                                <span className="numeric-text">{team.code}</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1.5 max-w-xs truncate" title={team.directory}>
                                  <Folder className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{team.workspaceName}</span>
                                </span>
                                {team.kind === 'team' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="numeric-text">
                                      已完成 {counts.done}/{counts.total} 位成员
                                    </span>
                                  </>
                                )}
                              </div>

                              <TaskMiniDeliveryBar split={deliverySplit} />

                              {team.pauseReason && (
                                <p className="text-xs text-amber-800 dark:text-amber-300 pt-0.5">
                                  {team.pauseReason}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                              <div className="flex items-center gap-3">
                                <PhaseStatusText phase={team.phase} />
                                <span className="text-xs leading-none text-slate-400 numeric-text">
                                  {team.updatedAt}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenTeam(team.id)}
                                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                                >
                                  <span>{team.phase === 'paused' ? '补充处理' : '查看过程'}</span>
                                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                </button>

                                {canRetry && (
                                  <button
                                    type="button"
                                    onClick={() => onRetryTeam(team.id)}
                                    aria-label={`重试任务 ${team.name}`}
                                    title="重试"
                                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span>重试</span>
                                  </button>
                                )}

                                {canStop && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmStop(team)}
                                    aria-label={`停止任务 ${team.name}`}
                                    title="停止任务"
                                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-xs text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0"
                                  >
                                    <StopCircle className="w-3.5 h-3.5 shrink-0" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirm Stop Modal */}
      {confirmStop && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认停止任务"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmStop(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-studio-overlay"
        >
          <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-5 space-y-4 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] studio-pop-in">
            <h2 className="text-[15px] font-semibold text-slate-950 dark:text-white">
              确认停止当前任务？
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              将停止「{confirmStop.name}」的后续执行。已写入的磁盘文件、历史会话与交付记录会保留，手动停止的任务不会自动恢复。
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmStop(null)}
                className="h-8 px-3.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onStopTeam(confirmStop.id);
                  setConfirmStop(null);
                }}
                className="h-8 px-3.5 rounded-xl text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                确认停止
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
