import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  MemberResponsibility,
  TeamMember,
  TeamProject,
} from '../types/superagent';
import { EFFORT_OPTIONS, MODEL_OPTIONS } from '../data/seedData';
import {
  buildEdgePath,
  computeWorkflowLayout,
  getMemberInputs,
  insertMemberOnEdge,
  removeMemberAndRewire,
  wouldCreateCycle,
  type WorkflowRelation,
} from '../utils/workflow';
import { getMemberSubtitle, MemberStatusText, ROLE_LABELS } from './StatusLabel';

interface WorkflowEditorModalProps {
  team: TeamProject;
  onClose: () => void;
  onSave: (teamId: string, members: TeamMember[], maxReworkRounds: number) => void;
}

const MAX_EXTRA_MEMBERS = 12;

export function WorkflowEditorModal({
  team,
  onClose,
  onSave,
}: WorkflowEditorModalProps) {
  const [members, setMembers] = useState<TeamMember[]>(() =>
    team.members.map((m) => ({ ...m, dependencies: [...m.dependencies] })),
  );
  const [selectedId, setSelectedId] = useState<string>(
    team.members[2]?.id ?? team.members[0]?.id ?? '$commander',
  );
  const [relation, setRelation] = useState<WorkflowRelation>('delivery');
  const [zoom, setZoom] = useState<number>(0.68);
  const [maxReworkRounds, setMaxReworkRounds] = useState<number>(team.maxReworkRounds);
  const [edgeNotice, setEdgeNotice] = useState<string | null>(null);
  const [advancedInspectorOpen, setAdvancedInspectorOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const selectedMember = members.find((m) => m.id === selectedId) ?? members[0];
  const extraCount = members.filter(
    (m) => m.responsibility !== 'commander' && m.responsibility !== 'planner',
  ).length;

  const { nodes, edges, width, height } = useMemo(() => {
    const layout = computeWorkflowLayout(members, relation);
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const list: { id: string; from: string; to: string; path: string; midpoint: { x: number; y: number } }[] = [];

    for (const member of members) {
      const inputs = getMemberInputs(member, relation);
      for (const fromId of inputs) {
        const fromBox = byId.get(fromId);
        const toBox = byId.get(member.id);
        if (!fromBox || !toBox) continue;
        const routed = buildEdgePath(fromBox, toBox);
        list.push({
          id: `${fromId}->${member.id}`,
          from: fromId,
          to: member.id,
          path: routed.path,
          midpoint: routed.midpoint,
        });
      }
    }

    return {
      nodes: layout.nodes,
      edges: list,
      width: layout.width,
      height: layout.height,
    };
  }, [members, relation]);

  const membersById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members],
  );

  const createBlankMember = (name: string, parentId: string, dependencies: string[]): TeamMember => ({
    id: `member-${Date.now().toString(36).slice(-5)}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    responsibility: 'implementer',
    instructions: '负责新增分支模块的实现与本地自检，完成后提交交付文件。',
    parentId,
    dependencies,
    status: 'idle',
    model: { ...team.defaultModel },
    deliveredFilesCount: 0,
    reworkCount: 0,
    contextPercent: 0,
    updatedAt: '待执行',
    messages: [],
  });

  const handleAddAfter = (source: TeamMember) => {
    if (extraCount >= MAX_EXTRA_MEMBERS) {
      setEdgeNotice('除总执行与策划外，最多配置 12 名成员。');
      return;
    }
    const next = createBlankMember(
      `新增成员 ${extraCount + 1}`,
      source.responsibility === 'commander' ? 'coordinator' : source.id,
      [source.id],
    );
    setMembers((prev) => [...prev, next]);
    setSelectedId(next.id);
    setEdgeNotice(null);
  };

  const handleAddParallel = (sibling: TeamMember) => {
    if (extraCount >= MAX_EXTRA_MEMBERS) {
      setEdgeNotice('除总执行与策划外，最多配置 12 名成员。');
      return;
    }
    const next = createBlankMember(
      `同级成员 ${extraCount + 1}`,
      sibling.parentId ?? 'coordinator',
      sibling.dependencies.length > 0 ? [...sibling.dependencies] : ['coordinator'],
    );
    setMembers((prev) => [...prev, next]);
    setSelectedId(next.id);
    setEdgeNotice(null);
  };

  const handleInsertOnEdge = (fromId: string, toId: string) => {
    if (extraCount >= MAX_EXTRA_MEMBERS) {
      setEdgeNotice('除总执行与策划外，最多配置 12 名成员。');
      return;
    }
    const inserted = createBlankMember(
      `插入环节 ${extraCount + 1}`,
      'coordinator',
      [fromId],
    );
    setMembers((prev) => insertMemberOnEdge(prev, fromId, toId, inserted));
    setSelectedId(inserted.id);
    setEdgeNotice(null);
  };

  const handleDeleteMember = (id: string) => {
    setMembers((prev) => {
      const next = removeMemberAndRewire(prev, id);
      if (selectedId === id) {
        setSelectedId(next[1]?.id ?? next[0]?.id ?? '$commander');
      }
      return next;
    });
    setEdgeNotice(null);
  };

  const updateSelected = (patch: Partial<TeamMember>) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === selectedMember.id ? { ...m, ...patch } : m)),
    );
  };

  const toggleDependency = (depId: string) => {
    if (!selectedMember) return;
    const exists = selectedMember.dependencies.includes(depId);
    if (exists) {
      updateSelected({
        dependencies: selectedMember.dependencies.filter((d) => d !== depId),
      });
      setEdgeNotice(null);
      return;
    }
    if (wouldCreateCycle(members, depId, selectedMember.id)) {
      setEdgeNotice('无法添加该依赖：交付链路不能形成循环依赖。');
      return;
    }
    updateSelected({
      dependencies: [...selectedMember.dependencies, depId],
    });
    setEdgeNotice(null);
  };

  const isProtectedRole =
    selectedMember?.responsibility === 'commander' ||
    selectedMember?.responsibility === 'planner';

  const selectedModelLabel =
    MODEL_OPTIONS.find((opt) => opt.id === selectedMember?.model.modelId)?.label ??
    selectedMember?.model.modelId ??
    '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="编排团队执行流程"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-studio-overlay"
    >
      <div className="w-full max-w-6xl h-[86vh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.32)] flex flex-col overflow-hidden studio-pop-in">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-950 dark:text-white tracking-tight">
              编排执行流程 · {team.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              悬停节点可追加后续成员，点击连线中点插入环节；保存后未变更的已完成节点不重跑。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setRelation('delivery')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  relation === 'delivery'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                执行流程
              </button>
              <button
                type="button"
                onClick={() => setRelation('parent')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  relation === 'parent'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                管理层级
              </button>
            </div>

            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.1).toFixed(2)))}
                aria-label="缩小画布"
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="numeric-text w-10 text-center text-slate-700 dark:text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))}
                aria-label="放大画布"
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭编排窗口"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Ambient Canvas + Right Property Inspector */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Ambient Canvas Area matching main workbench */}
          <div className="flex-1 min-w-0 overflow-auto studio-scroll studio-canvas-bg p-5 relative">
            {edgeNotice && (
              <div className="mb-3 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                {edgeNotice}
              </div>
            )}

            <div
              className="relative origin-top-left"
              style={{
                width: `${Math.round(width * zoom)}px`,
                height: `${Math.round(height * zoom)}px`,
              }}
            >
              <div
                className="relative origin-top-left transition-transform duration-150"
                style={{
                  width: `${width}px`,
                  height: `${height}px`,
                  transform: `scale(${zoom})`,
                }}
              >
                <svg
                  width={width}
                  height={height}
                  className="absolute inset-0 pointer-events-none"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="editor-arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
                    </marker>
                    <marker
                      id="editor-arrow-active"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6" />
                    </marker>
                  </defs>
                  {edges.map((edge) => {
                    const activeEdge =
                      edge.from === selectedId || edge.to === selectedId;
                    return (
                      <path
                        key={edge.id}
                        d={edge.path}
                        fill="none"
                        stroke={activeEdge ? '#3b82f6' : '#94a3b8'}
                        strokeWidth={activeEdge ? 2 : 1.6}
                        markerEnd={
                          activeEdge
                            ? 'url(#editor-arrow-active)'
                            : 'url(#editor-arrow)'
                        }
                      />
                    );
                  })}
                </svg>

                {/* Softened Edge Midpoint Insert Buttons */}
                {relation === 'delivery' &&
                  edges.map((edge) => (
                    <button
                      key={`mid-${edge.id}`}
                      type="button"
                      onClick={() => handleInsertOnEdge(edge.from, edge.to)}
                      title="在此连线中插入新成员"
                      aria-label="在连线中插入新成员"
                      style={{
                        left: `${edge.midpoint.x}px`,
                        top: `${edge.midpoint.y}px`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-400 opacity-55 hover:opacity-100 hover:scale-110 hover:border-blue-600 hover:text-blue-600 flex items-center justify-center transition-all shadow-xs"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  ))}

                {/* Nodes */}
                {nodes.map((box) => {
                  const member = membersById.get(box.id);
                  if (!member) return null;
                  const active = member.id === selectedId;
                  return (
                    <div
                      key={member.id}
                      style={{
                        left: `${box.x}px`,
                        top: `${box.y}px`,
                        width: `${box.width}px`,
                        height: `${box.height}px`,
                      }}
                      className={`group absolute rounded-2xl bg-white dark:bg-slate-900 border p-3 flex flex-col justify-between transition-all ${
                        active
                          ? 'border-blue-600 dark:border-blue-400 ring-4 ring-blue-600/10 shadow-[0_8px_24px_-8px_rgba(37,99,235,0.22)]'
                          : 'border-slate-200/90 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(member.id)}
                        className="text-left flex-1 min-h-0"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {member.name}
                          </span>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                            {getMemberSubtitle(member.name, member.responsibility)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {member.instructions}
                        </p>
                      </button>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <MemberStatusText status={member.status} />
                        <button
                          type="button"
                          onClick={() => handleAddAfter(member)}
                          aria-label={`在${member.name}之后添加成员`}
                          title="添加后续成员"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 opacity-70 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                        >
                          <Plus className="w-3 h-3" />
                          <span>后续</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Property Inspector with Progressive Disclosure */}
          {selectedMember && (
            <div className="w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-y-auto studio-scroll space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  成员属性设置
                </h3>
                {!isProtectedRole && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAddParallel(selectedMember)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      添加同级
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMember(selectedMember.id)}
                      aria-label={`移除成员 ${selectedMember.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    成员名称
                  </span>
                  <input
                    type="text"
                    value={selectedMember.name}
                    disabled={isProtectedRole}
                    onChange={(e) => updateSelected({ name: e.target.value })}
                    className="w-full h-9 px-3 text-xs rounded-xl bg-slate-50/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:border-blue-600"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    成员职责
                  </span>
                  <select
                    value={selectedMember.responsibility}
                    disabled={isProtectedRole}
                    onChange={(e) =>
                      updateSelected({
                        responsibility: e.target.value as MemberResponsibility,
                      })
                    }
                    className="w-full h-9 px-3 text-xs rounded-xl bg-slate-50/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:border-blue-600"
                  >
                    {isProtectedRole ? (
                      <option value={selectedMember.responsibility}>
                        {ROLE_LABELS[selectedMember.responsibility]}
                      </option>
                    ) : (
                      <>
                        <option value="implementer">实施成员</option>
                        <option value="reviewer">独立审查</option>
                        <option value="manager">管理协调</option>
                      </>
                    )}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    分工与交付说明
                  </span>
                  <textarea
                    rows={3}
                    value={selectedMember.instructions}
                    onChange={(e) => updateSelected({ instructions: e.target.value })}
                    className="w-full p-2.5 text-xs rounded-xl bg-slate-50/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 resize-none"
                  />
                </label>

                {/* Delivery Dependencies */}
                {!isProtectedRole && (
                  <fieldset className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <legend className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      前置交付依赖
                    </legend>
                    <div className="space-y-1 max-h-36 overflow-y-auto studio-scroll">
                      {members
                        .filter((m) => m.id !== selectedMember.id && m.responsibility !== 'commander')
                        .map((candidate) => {
                          const checked = selectedMember.dependencies.includes(candidate.id);
                          return (
                            <label
                              key={candidate.id}
                              className="flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleDependency(candidate.id)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                              />
                              <span className="truncate">{candidate.name}</span>
                              <span className="text-[11px] text-slate-400 ml-auto shrink-0">
                                {ROLE_LABELS[candidate.responsibility]}
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </fieldset>
                )}

                {/* Collapsible Model & Rework Budget Settings */}
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setAdvancedInspectorOpen((v) => !v)}
                    aria-expanded={advancedInspectorOpen}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200 shrink-0">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>模型与返工</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] text-slate-400 truncate numeric-text">
                        {selectedModelLabel} · {maxReworkRounds} 轮
                      </span>
                      {advancedInspectorOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </span>
                  </button>

                  {advancedInspectorOpen && (
                    <div className="px-3 pb-3 pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-3 animate-studio-drawer">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            指定模型
                          </span>
                          <select
                            value={selectedMember.model.modelId}
                            onChange={(e) =>
                              updateSelected({
                                model: { ...selectedMember.model, modelId: e.target.value },
                              })
                            }
                            className="w-full h-8 px-2 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                          >
                            {MODEL_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            思考强度
                          </span>
                          <select
                            value={selectedMember.model.effort}
                            onChange={(e) =>
                              updateSelected({
                                model: {
                                  ...selectedMember.model,
                                  effort: e.target.value as 'low' | 'medium' | 'high',
                                },
                              })
                            }
                            className="w-full h-8 px-2 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                          >
                            {EFFORT_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-3">
                        <label
                          htmlFor="max-rework-rounds"
                          className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          <span>最大返工轮次</span>
                        </label>
                        <input
                          id="max-rework-rounds"
                          type="number"
                          min={1}
                          max={6}
                          value={maxReworkRounds}
                          onChange={(e) =>
                            setMaxReworkRounds(Math.max(1, Math.min(6, Number(e.target.value) || 1)))
                          }
                          className="w-16 h-8 px-2 text-xs text-right numeric-text rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500 dark:text-slate-400 numeric-text">
            已配置执行与审查成员 {extraCount} / {MAX_EXTRA_MEMBERS} 名
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => onSave(team.id, members, maxReworkRounds)}
              className="h-9 px-4 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-xs"
            >
              保存编排
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
