import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Circle,
  Disc,
  FolderGit2,
  FolderPlus,
  History,
  Network,
  Plus,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import type { EventLogItem, TeamPhase, TeamProject } from '../types/superagent';

interface ProjectProgressSidebarProps {
  teams: TeamProject[];
  activeTeam: TeamProject;
  onSelectTeam: (teamId: string) => void;
  onDeleteTeam: (teamId: string) => void;
  onNewTask: () => void;
  onOpenDeliveryDrawer: () => void;
  onOpenWorkspaces: () => void;
  onAddWorkspaceEntry: () => void;
  onOpenWorkflowEditor: () => void;
  onOpenEventDrawer: () => void;
}

interface StageStep {
  id: string;
  label: string;
  state: 'done' | 'active' | 'pending';
  sublabel: string;
}

function deriveProjectStages(team: TeamProject): { steps: StageStep[]; activeIndex: number } {
  const phaseOrder: Record<TeamPhase, number> = {
    draft: 0,
    briefing: 0,
    planning: 1,
    working: 2,
    paused: 2,
    reviewing: 3,
    integrating: 3,
    reporting: 4,
    completed: 5,
    stopped: 2,
  };

  const idx = phaseOrder[team.phase] ?? 0;

  const definitions = [
    { id: 'brief', label: '确认需求', activeText: team.phase === 'draft' ? '待安排' : '进行中' },
    { id: 'assign', label: '分工派发', activeText: '派发中' },
    {
      id: 'build',
      label: '开发实施',
      activeText: team.phase === 'paused' ? '待补充' : team.phase === 'stopped' ? '已停止' : '执行中',
    },
    { id: 'review', label: '独立审查', activeText: '复审中' },
    { id: 'delivery', label: '交付试用', activeText: '汇总中' },
  ];

  const steps: StageStep[] = definitions.map((def, i) => {
    if (i < idx) {
      return { id: def.id, label: def.label, state: 'done', sublabel: '已完成' };
    }
    if (i === idx && idx < 5) {
      return { id: def.id, label: def.label, state: 'active', sublabel: def.activeText };
    }
    return { id: def.id, label: def.label, state: 'pending', sublabel: '待开始' };
  });

  return {
    steps,
    activeIndex: Math.min(idx + 1, 5),
  };
}

function eventAccentColor(category: EventLogItem['category']): string {
  switch (category) {
    case 'review':
      return 'bg-amber-500';
    case 'delivery':
      return 'bg-emerald-500';
    case 'handoff':
    case 'dispatch':
      return 'bg-blue-500';
    case 'recovery':
      return 'bg-violet-500';
    default:
      return 'bg-slate-400 dark:bg-slate-500';
  }
}

export function ProjectProgressSidebar({
  teams,
  activeTeam,
  onSelectTeam,
  onDeleteTeam,
  onNewTask,
  onOpenDeliveryDrawer,
  onOpenWorkspaces,
  onAddWorkspaceEntry,
  onOpenWorkflowEditor,
  onOpenEventDrawer,
}: ProjectProgressSidebarProps) {
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const switcherRef = useRef<HTMLDivElement>(null);
  const { steps, activeIndex } = deriveProjectStages(activeTeam);
  const recentEvents = activeTeam.events.slice(0, 3);
  const passedChecks = activeTeam.interfaceChecks.filter((c) => c.status === 'passed').length;
  const totalChecks = activeTeam.interfaceChecks.length;
  const modeShort = activeTeam.executionMode === 'git_parallel' ? '并行' : '串行';

  useEffect(() => {
    if (!switcherOpen) {
      setConfirmDeleteId(null);
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [switcherOpen]);

  const phaseDotClass = (team: TeamProject) => {
    if (team.phase === 'completed') return 'bg-emerald-500';
    if (team.phase === 'paused' || team.needsAction) return 'bg-amber-500';
    if (team.phase === 'stopped') return 'bg-slate-400';
    return 'bg-blue-500';
  };

  return (
    <aside
      aria-label="项目进度与运行摘要"
      className="w-[248px] shrink-0 h-full bg-white dark:bg-slate-900 border-r border-slate-200/90 dark:border-slate-800 flex flex-col select-none"
    >
      {/* Top Bar (h-12): Unified Lightweight Frosted Dropdown Selector (Switch + Add Workspace/Task) */}
      <div className="h-12 px-2.5 border-b border-slate-200/85 dark:border-slate-800/90 flex items-center shrink-0">
        <div ref={switcherRef} className="relative w-full min-w-0">
          <button
            type="button"
            data-testid="sidebar-workspace-selector"
            onClick={() => setSwitcherOpen((v) => !v)}
            aria-haspopup="listbox"
            aria-expanded={switcherOpen}
            aria-label="切换工作区或添加新工作区"
            title={`${activeTeam.name} · ${activeTeam.workspaceName}`}
            className={`group w-full h-8 px-2 rounded-xl backdrop-blur-md border flex items-center gap-2 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              switcherOpen
                ? 'bg-white/95 dark:bg-slate-800/95 border-blue-400/75 dark:border-blue-500/75 shadow-[0_6px_18px_-8px_rgba(37,99,235,0.26)]'
                : 'bg-slate-50/75 dark:bg-slate-950/55 border-slate-200/75 dark:border-slate-800/85 hover:bg-white/95 dark:hover:bg-slate-800/85 hover:border-blue-300/80 dark:hover:border-blue-600/60 hover:shadow-[0_4px_14px_-6px_rgba(37,99,235,0.18)]'
            }`}
          >
            <span
              className={`relative w-5 h-5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors ${
                activeTeam.kind === 'team'
                  ? 'bg-blue-50/90 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/70 group-hover:border-blue-300 dark:group-hover:border-blue-700'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
              }`}
              aria-hidden="true"
            >
              {activeTeam.kind === 'team' ? (
                <Users className="w-3 h-3" />
              ) : (
                <User className="w-3 h-3" />
              )}
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ring-1 ring-white dark:ring-slate-900 ${phaseDotClass(activeTeam)}`}
              />
            </span>
            <span className="min-w-0 flex-1 flex items-baseline gap-1.5 truncate">
              <span className="truncate text-xs leading-none font-semibold text-slate-900 dark:text-slate-100 numeric-text">
                {activeTeam.name}
              </span>
            </span>
            <ChevronsUpDown
              className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                switcherOpen
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-400 dark:text-slate-500 group-hover:text-blue-500 dark:group-hover:text-blue-400'
              }`}
              aria-hidden="true"
            />
          </button>

          {switcherOpen && (
            <div
              role="listbox"
              data-testid="workspace-selector-popover"
              aria-label="切换工作区与快捷创建"
              className="absolute left-0 mt-2 w-[276px] rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_22px_52px_-14px_rgba(15,23,42,0.24)] dark:shadow-[0_22px_52px_-14px_rgba(0,0,0,0.75)] p-1.5 z-50 studio-pop-in origin-top-left"
            >
              <div className="px-2.5 pt-1 pb-1.5 flex items-center justify-between text-[11px] leading-none text-slate-400 dark:text-slate-500">
                <span className="font-medium">切换工作区与任务</span>
                <span className="numeric-text">{teams.length} 项</span>
              </div>

              <div className="space-y-0.5 max-h-[248px] overflow-y-auto studio-scroll">
                {teams.map((t) => {
                  const selected = t.id === activeTeam.id;
                  const isConfirming = confirmDeleteId === t.id;
                  const canDelete = teams.length > 1;
                  return (
                    <div
                      key={t.id}
                      role="option"
                      aria-selected={selected}
                      data-testid="workspace-selector-item"
                      data-team-id={t.id}
                      className={`group/item w-full px-2.5 py-2 rounded-xl flex items-center gap-2 transition-colors duration-150 ${
                        selected
                          ? 'bg-blue-50/85 dark:bg-blue-950/55 text-blue-700 dark:text-blue-300 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.16)]'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/85 dark:hover:bg-slate-800/75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onSelectTeam(t.id);
                          setSwitcherOpen(false);
                        }}
                        className="min-w-0 flex-1 text-left flex items-start gap-2.5 focus-visible:outline-none"
                      >
                        <span
                          className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${phaseDotClass(t)}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-semibold leading-snug truncate numeric-text">
                            {t.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text">
                            <FolderGit2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{t.workspaceName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">{t.kind === 'team' ? '团队' : '单成员'}</span>
                          </div>
                        </div>
                      </button>

                      {/* Fixed-width right action slot prevents any horizontal jitter on hover */}
                      <div className="shrink-0 flex items-center justify-end gap-1 min-w-[44px]">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              data-testid={`confirm-delete-team-${t.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteTeam(t.id);
                                setConfirmDeleteId(null);
                              }}
                              className="h-6 px-1.5 rounded-md bg-red-600 text-white hover:bg-red-700 text-[11px] leading-none font-medium transition-colors"
                            >
                              删除
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                              }}
                              className="h-6 px-1.5 rounded-md text-[11px] leading-none text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="w-4 h-4 inline-flex items-center justify-center shrink-0">
                              {selected && (
                                <Check
                                  className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            <button
                              type="button"
                              disabled={!canDelete}
                              data-testid={`delete-team-btn-${t.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!canDelete) return;
                                setConfirmDeleteId(t.id);
                              }}
                              aria-label={`删除任务「${t.name}」`}
                              title={canDelete ? `删除任务「${t.name}」` : '至少保留 1 个协作任务'}
                              className={`w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0 transition-opacity duration-150 ${
                                canDelete
                                  ? 'text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50/90 dark:hover:bg-red-950/60 opacity-0 group-hover/item:opacity-100 group-focus-within/item:opacity-100 focus-visible:opacity-100'
                                  : 'text-slate-300 dark:text-slate-600 opacity-0 pointer-events-none'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Integrated Add Workspace & New Task Actions */}
              <div className="mt-1.5 pt-1.5 border-t border-slate-100/90 dark:border-slate-800 space-y-0.5">
                <button
                  type="button"
                  data-testid="selector-add-workspace-btn"
                  onClick={() => {
                    setSwitcherOpen(false);
                    onAddWorkspaceEntry();
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs leading-none font-medium text-slate-700 dark:text-slate-200 hover:bg-emerald-50/85 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <FolderPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>添加新工作区</span>
                  </span>
                  <ArrowUpRight className="w-3 h-3 opacity-55 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  data-testid="selector-new-task-btn"
                  onClick={() => {
                    setSwitcherOpen(false);
                    onNewTask();
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs leading-none font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50/85 dark:hover:bg-blue-950/55 flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>新建协作任务</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Middle: Project Progress + Collapsible Runtime Summary */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3.5 py-4 space-y-4">
        {/* 5-Step Project Progress */}
        <section aria-label="项目进度" className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold leading-none text-slate-900 dark:text-slate-100 tracking-tight">
              项目进度
            </h2>
            <span className="text-xs font-medium leading-none text-slate-400 dark:text-slate-500 numeric-text">
              {activeTeam.phase === 'completed' ? '5 / 5' : `${activeIndex} / 5`}
            </span>
          </div>

          <ol className="relative space-y-0.5">
            {steps.map((step, index) => {
              const isActive = step.state === 'active';
              const isDone = step.state === 'done';
              const isLast = index === steps.length - 1;
              return (
                <li
                  key={step.id}
                  className={`relative px-2.5 py-2 rounded-xl flex items-start gap-2.5 transition-colors ${
                    isActive
                      ? 'bg-slate-100/90 dark:bg-slate-800/75'
                      : 'bg-transparent'
                  }`}
                >
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[17px] top-[26px] bottom-[-6px] w-px ${
                        isDone
                          ? 'bg-emerald-300/80 dark:bg-emerald-800'
                          : 'bg-slate-200/80 dark:bg-slate-800'
                      }`}
                    />
                  )}
                  <span className="relative z-10 mt-0.5 shrink-0 bg-white dark:bg-slate-900 rounded-full" aria-hidden="true">
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : isActive ? (
                      <Disc className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                    )}
                  </span>
                  <div className="min-w-0 leading-tight flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[13px] ${
                          isActive
                            ? 'font-semibold text-slate-950 dark:text-white'
                            : isDone
                              ? 'font-medium text-slate-700 dark:text-slate-300'
                              : 'font-medium text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {step.label}
                      </span>
                      <span
                        className={`text-[11px] shrink-0 ${
                          isActive
                            ? 'text-blue-600 dark:text-blue-400 font-medium'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {step.sublabel}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Collapsible Runtime Summary */}
        <section
          aria-label="当前任务运行摘要"
          className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5"
        >
          <button
            type="button"
            onClick={() => setSummaryExpanded((v) => !v)}
            aria-expanded={summaryExpanded}
            className="w-full px-1.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs leading-none text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            <span className="font-semibold shrink-0">运行摘要</span>
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {!summaryExpanded && (
                <span className="text-xs leading-none text-slate-400 dark:text-slate-500 numeric-text truncate">
                  {totalChecks > 0 ? `${passedChecks}/${totalChecks} 通过` : '待验'} · {modeShort}
                </span>
              )}
              {summaryExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </span>
          </button>

          {summaryExpanded && (
            <div className="space-y-0.5 pt-0.5 studio-pop-in">
              <button
                type="button"
                onClick={onOpenDeliveryDrawer}
                className="w-full px-2 py-1.5 rounded-lg text-xs leading-none text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">接口验收</span>
                </span>
                <span className="text-xs leading-none text-slate-500 dark:text-slate-400 numeric-text shrink-0">
                  {totalChecks > 0 ? `${passedChecks}/${totalChecks} 通过` : '待登记'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenWorkspaces}
                className="w-full px-2 py-1.5 rounded-lg text-xs leading-none text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 transition-colors"
                title={activeTeam.directory}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <FolderGit2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{activeTeam.workspaceName}</span>
                </span>
                <span className="text-xs leading-none text-slate-400 shrink-0">
                  {modeShort}
                </span>
              </button>

              {activeTeam.kind === 'team' && (
                <button
                  type="button"
                  onClick={onOpenWorkflowEditor}
                  className="w-full px-2 py-1.5 rounded-lg text-xs leading-none text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Network className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">返工预算</span>
                  </span>
                  <span className="text-xs leading-none text-slate-500 dark:text-slate-400 numeric-text shrink-0">
                    {activeTeam.currentReworkRound}/{activeTeam.maxReworkRounds} 轮
                  </span>
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Event Log Preview: Displays latest 3 events with gradient fade & link */}
      <section
        aria-label="近期事件记录"
        className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60 px-3 py-2.5 shrink-0 space-y-2"
      >
        <div className="flex items-center justify-between px-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs leading-none">
            <History className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              事件记录
            </span>
            <span className="text-xs leading-none text-slate-400 dark:text-slate-500 numeric-text">
              · {activeTeam.events.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenEventDrawer}
            className="inline-flex items-center gap-1 text-[11px] leading-none font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            <span>查看更多</span>
            <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {recentEvents.length > 0 ? (
          <ul className="space-y-1">
            {recentEvents.map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={onOpenEventDrawer}
                  title={`${ev.timestamp} ${ev.title} — ${ev.detail}`}
                  className="w-full px-2 py-1.5 rounded-lg text-left hover:bg-white dark:hover:bg-slate-800/80 transition-colors flex items-center gap-2 group"
                >
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${eventAccentColor(ev.category)}`}
                  />
                  <div className="min-w-0 flex-1 flex items-center justify-between gap-1.5">
                    <span className="relative block flex-1 min-w-0 overflow-hidden whitespace-nowrap text-[11px] leading-none font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white">
                      {ev.title}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-slate-50 via-slate-50/80 to-transparent dark:from-slate-900 dark:via-slate-900/80 group-hover:from-white dark:group-hover:from-slate-800"
                      />
                    </span>
                    <span className="text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text shrink-0">
                      {ev.timestamp.slice(0, 5)}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-2 text-[11px] text-slate-400 dark:text-slate-500">
            暂无事件记录
          </p>
        )}
      </section>
    </aside>
  );
}
