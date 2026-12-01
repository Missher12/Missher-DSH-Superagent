import {
  AlertCircle,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  StopCircle,
} from 'lucide-react';
import type {
  MemberResponsibility,
  MemberStatus,
  TeamPhase,
} from '../types/superagent';

export const ROLE_LABELS: Record<MemberResponsibility, string> = {
  commander: '总指挥',
  planner: '策划',
  implementer: '实施',
  reviewer: '独立审查',
  manager: '管理',
};

export function getMemberSubtitle(name: string, responsibility: MemberResponsibility): string {
  const label = ROLE_LABELS[responsibility];
  if (name !== label) return label;
  switch (responsibility) {
    case 'commander':
      return '需求对齐与汇报';
    case 'planner':
      return '分工与最终复核';
    case 'reviewer':
      return '独立命令验收';
    case 'manager':
      return '进度协调';
    default:
      return '代码与交付';
  }
}

export const PHASE_META: Record<TeamPhase, { label: string; tone: string }> = {
  draft: { label: '准备中', tone: 'text-slate-600 dark:text-slate-400' },
  briefing: { label: '需求交接', tone: 'text-blue-600 dark:text-blue-400' },
  planning: { label: '策划分工', tone: 'text-blue-600 dark:text-blue-400' },
  working: { label: '成员执行', tone: 'text-blue-600 dark:text-blue-400' },
  reviewing: { label: '审查复核', tone: 'text-amber-700 dark:text-amber-400' },
  integrating: { label: '最终复核', tone: 'text-blue-600 dark:text-blue-400' },
  reporting: { label: '总指挥汇报', tone: 'text-blue-600 dark:text-blue-400' },
  completed: { label: '已完成', tone: 'text-emerald-700 dark:text-emerald-400' },
  paused: { label: '待补充继续', tone: 'text-amber-700 dark:text-amber-400' },
  stopped: { label: '已停止', tone: 'text-slate-500 dark:text-slate-400' },
};

export const MEMBER_STATUS_META: Record<
  MemberStatus,
  { label: string; tone: string }
> = {
  idle: { label: '待开始', tone: 'text-slate-500 dark:text-slate-400' },
  waiting: { label: '等待前置', tone: 'text-slate-600 dark:text-slate-400' },
  running: { label: '执行中', tone: 'text-blue-600 dark:text-blue-400' },
  reviewing: { label: '复审中', tone: 'text-blue-600 dark:text-blue-400' },
  rework: { label: '返工中', tone: 'text-amber-700 dark:text-amber-400' },
  completed: { label: '已交付', tone: 'text-emerald-700 dark:text-emerald-400' },
  blocked: { label: '需处理', tone: 'text-red-600 dark:text-red-400' },
  stopped: { label: '已停止', tone: 'text-slate-500 dark:text-slate-400' },
};

export function PhaseStatusText({ phase }: { phase: TeamPhase }) {
  const meta = PHASE_META[phase];
  const Icon =
    phase === 'completed'
      ? CheckCircle2
      : phase === 'paused'
        ? PauseCircle
        : phase === 'stopped'
          ? StopCircle
          : phase === 'reviewing'
            ? ShieldCheck
            : phase === 'draft'
              ? Clock
              : PlayCircle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium leading-none whitespace-nowrap shrink-0 ${meta.tone}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function MemberStatusText({ status }: { status: MemberStatus }) {
  const meta = MEMBER_STATUS_META[status];
  const Icon =
    status === 'completed'
      ? CheckCircle2
      : status === 'rework'
        ? RotateCcw
        : status === 'blocked'
          ? AlertCircle
          : status === 'stopped'
            ? StopCircle
            : status === 'reviewing'
              ? ShieldCheck
              : status === 'running'
                ? PlayCircle
                : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium leading-none whitespace-nowrap shrink-0 ${meta.tone}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
