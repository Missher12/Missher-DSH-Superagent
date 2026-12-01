import { useMemo, useState } from 'react';
import { Expand, GitBranch, RotateCcw } from 'lucide-react';
import type { TeamProject } from '../types/superagent';
import {
  buildVerticalEdgePath,
  buildVerticalReworkArcPath,
  computeVerticalWorkflowLayout,
  getMemberInputs,
  type WorkflowRelation,
} from '../utils/workflow';
import { getMemberSubtitle, MemberStatusText } from './StatusLabel';

interface WorkflowGraphProps {
  team: TeamProject;
  selectedMemberId: string;
  onSelectMember: (memberId: string) => void;
  onOpenEditor: () => void;
}

export function WorkflowGraph({
  team,
  selectedMemberId,
  onSelectMember,
  onOpenEditor,
}: WorkflowGraphProps) {
  const [relation, setRelation] = useState<WorkflowRelation>('delivery');

  const { nodes, edges, reworkPaths, width, height } = useMemo(() => {
    const layout = computeVerticalWorkflowLayout(team.members, relation, 368);
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const computedEdges: { id: string; from: string; to: string; path: string }[] = [];

    for (const member of team.members) {
      const inputs = getMemberInputs(member, relation);
      for (const fromId of inputs) {
        const fromBox = byId.get(fromId);
        const toBox = byId.get(member.id);
        if (!fromBox || !toBox) continue;
        const { path } = buildVerticalEdgePath(fromBox, toBox);
        computedEdges.push({ id: `${fromId}->${member.id}`, from: fromId, to: member.id, path });
      }
    }

    const computedRework =
      relation === 'delivery'
        ? team.reworkArcs
            .map((arc) => {
              const fromBox = byId.get(arc.fromId);
              const toBox = byId.get(arc.toId);
              if (!fromBox || !toBox) return null;
              const { path, midpoint } = buildVerticalReworkArcPath(
                fromBox,
                toBox,
                layout.width,
              );
              return { ...arc, path, midpoint };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : [];

    return {
      nodes: layout.nodes,
      edges: computedEdges,
      reworkPaths: computedRework,
      width: layout.width,
      height: layout.height,
    };
  }, [team.members, team.reworkArcs, relation]);

  const membersById = useMemo(
    () => new Map(team.members.map((m) => [m.id, m])),
    [team.members],
  );

  return (
    <div className="flex flex-col h-full">
      {/* Compact Graph Controls */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="拓扑视图模式"
          className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={relation === 'delivery'}
            onClick={() => setRelation('delivery')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              relation === 'delivery'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            执行流程
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={relation === 'parent'}
            onClick={() => setRelation('parent')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              relation === 'parent'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            管理层级
          </button>
        </div>

        {team.kind === 'team' && (
          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Expand className="w-3.5 h-3.5" aria-hidden="true" />
            <span>编排画布</span>
          </button>
        )}
      </div>

      {/* Scrollable Vertical Interactive Graph Canvas */}
      <div className="flex-1 overflow-auto studio-scroll bg-slate-50/70 dark:bg-slate-950/60 p-3 flex justify-center">
        <div
          className="relative shrink-0"
          style={{ width: `${width}px`, height: `${height}px` }}
        >
          <svg
            width={width}
            height={height}
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="arrow-default"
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
                id="arrow-rework"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706" />
              </marker>
            </defs>

            {edges.map((edge) => (
              <path
                key={edge.id}
                d={edge.path}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                markerEnd="url(#arrow-default)"
                className="text-slate-300 dark:text-slate-700"
              />
            ))}

            {reworkPaths.map((arc) => (
              <path
                key={arc.id}
                d={arc.path}
                fill="none"
                stroke="#d97706"
                strokeWidth={1.75}
                strokeDasharray="4 3"
                markerEnd="url(#arrow-rework)"
              />
            ))}
          </svg>

          {/* Rework Labels */}
          {reworkPaths.map((arc) => (
            <div
              key={`label-${arc.id}`}
              style={{
                left: `${arc.midpoint.x}px`,
                top: `${arc.midpoint.y}px`,
              }}
              title={arc.reason}
              className="absolute -translate-y-1/2 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/90 border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1 whitespace-nowrap shadow-xs"
            >
              <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="numeric-text">退回 {arc.count} 次</span>
            </div>
          ))}

          {/* Interactive Member Nodes */}
          {nodes.map((box) => {
            const member = membersById.get(box.id);
            if (!member) return null;
            const isSelected = member.id === selectedMemberId;
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => onSelectMember(member.id)}
                style={{
                  left: `${box.x}px`,
                  top: `${box.y}px`,
                  width: `${box.width}px`,
                  height: `${box.height}px`,
                }}
                aria-pressed={isSelected}
                className={`absolute text-left rounded-xl px-3 py-2.5 bg-white dark:bg-slate-900 border transition-colors flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? 'border-blue-600 dark:border-blue-500 ring-2 ring-blue-600/15 dark:ring-blue-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {member.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {getMemberSubtitle(member.name, member.responsibility)}
                    {member.reworkCount > 0 && (
                      <span className="text-amber-700 dark:text-amber-400 numeric-text">
                        {' '}· 返工 {member.reworkCount} 次
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                  <MemberStatusText status={member.status} />
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 numeric-text truncate">
                    {member.deliveredFilesCount > 0
                      ? `${member.deliveredFilesCount} 份交付`
                      : `${member.contextPercent}%`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Concise Team Rework Summary Footer if active rework exists */}
      {team.reworkArcs.length > 0 && (
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>最新退回依据</span>
            </span>
            <span className="text-slate-500 dark:text-slate-400 numeric-text">
              返工轮次 {team.currentReworkRound} / {team.maxReworkRounds}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {team.reworkArcs[0].reason}
          </p>
        </div>
      )}
    </div>
  );
}
