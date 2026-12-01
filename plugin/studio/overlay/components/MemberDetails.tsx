import { useEffect, useMemo, useState } from 'react';
import { FileCode2, FolderGit2, Info, Network, Plus, RotateCcw, Terminal, X } from 'lucide-react';
import type { DeliverableFile, ModelConfig, TeamMember, TeamProject } from '../types/superagent';
import { EFFORT_OPTIONS, MODEL_OPTIONS } from '../data/seedData';
import { getDependencyLineage, getMemberInputs, wouldCreateCycle } from '../utils/workflow';
import { MemberStatusText, ROLE_LABELS } from './StatusLabel';
import { MemberDisclosure } from './MemberDisclosure';

export interface MemberDetailsProps {
  team: TeamProject;
  member: TeamMember;
  onClose: () => void;
  onSelectMember: (memberId: string) => void;
  onQuickAddAfter: (sourceMember: TeamMember) => void;
  onConnectDependency: (fromId: string, toId: string) => void;
  onDisconnectDependency: (fromId: string, toId: string) => void;
  onOpenWorkflowEditor: () => void;
  onPreviewFile: (path: string) => void;
  onUpdateMemberModel: (teamId: string, memberId: string, model: ModelConfig) => void;
}

interface Props extends MemberDetailsProps {
  open: boolean;
  onToggle: () => void;
  memberDeliverables: DeliverableFile[];
}

export function MemberDetails({
  team, member, memberDeliverables, open, onToggle, onClose, onSelectMember, onQuickAddAfter,
  onConnectDependency, onDisconnectDependency, onOpenWorkflowEditor, onPreviewFile, onUpdateMemberModel,
}: Props) {
  const [addUpstreamOpen, setAddUpstreamOpen] = useState(false);
  useEffect(() => setAddUpstreamOpen(false), [team.id, member.id]);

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

  const relatedReworkArcs = useMemo(
    () =>
      team.reworkArcs.filter(
        (arc) => arc.toId === member.id || arc.fromId === member.id,
      ),
    [team.reworkArcs, member.id],
  );

  const barPct = Math.max(0, Math.min(100, member.contextPercent));
  const canDisconnectUpstream =
    team.kind === 'team' &&
    member.responsibility !== 'commander' &&
    upstreamMembers.length > 1;

  return (
    <MemberDisclosure
      title="节点详情"
      icon={Info}

      endAction={
        <button type="button" onClick={onClose} aria-label="关闭右侧弹窗" title="关闭 (Esc)"
          className="relative z-10 -mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-blue-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      }
      summary={`${member.name} · ${upstreamMembers.length} 个前置 · ${downstreamMembers.length} 个下游`}
      open={open}
      onToggle={onToggle}
    >
      <div className="max-h-[min(24rem,42dvh)] overflow-y-auto overscroll-contain studio-scroll">
        <div className="p-3 space-y-4 text-xs">
          {/* Top Metric Overview Grid (4 Cells) */}
          <section className="grid grid-cols-4 divide-x divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
            <div className="p-3 space-y-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">上下文窗口</div>
              <div className="text-sm font-semibold text-slate-950 dark:text-white numeric-text">
                {member.pressure ? barPct+'%' : '待上报'}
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

        {/* Node actions */}
        <div className="px-3 py-2.5 flex-wrap border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center gap-2.5 shrink-0">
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
        </div>
      </div>
    </MemberDisclosure>
  );
}
