import { useMemo } from 'react';
import { AlertCircle, CheckCircle2, Clock, FileText, Layers } from 'lucide-react';
import type { DeliverableFile, TeamMember, TeamProject } from '../types/superagent';
import { MemberDisclosure } from './MemberDisclosure';

interface Props {
  team: TeamProject;
  member: TeamMember;
  memberDeliverables: DeliverableFile[];
  open: boolean;
  onToggle: () => void;
  onPreviewFile: (path: string) => void;
}

export function MemberContextSnippets({ team, member, memberDeliverables, open, onToggle, onPreviewFile }: Props) {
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

  return (
    <MemberDisclosure
      title="上下文片段"
      icon={Layers}
      badge={open ? undefined : activeStageLabel}
      summary={`· ${snippetDeliverables.length} 份交付 · ${snippetInterfaceChecks.filter(check => check.status === 'passed').length}/${snippetInterfaceChecks.length} 项校验`}
      open={open}
      onToggle={onToggle}
      testId="session-context-snippets"
    >
        <div className="px-3 py-2.5 space-y-2.5 max-h-[min(214px,25dvh)] overflow-y-auto studio-scroll">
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
    </MemberDisclosure>
  );
}
