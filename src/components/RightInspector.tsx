import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCode2,
  RefreshCw,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import type { TeamProject } from '../types/superagent';
import { WorkflowGraph } from './WorkflowGraph';

type InspectorTab = 'graph' | 'room' | 'delivery' | 'events';

interface RightInspectorProps {
  team: TeamProject;
  selectedMemberId: string;
  onSelectMember: (memberId: string) => void;
  onOpenWorkflowEditor: () => void;
  onPreviewFile: (path: string) => void;
  onRetrySourceDelivery: (teamId: string) => void;
}

const TABS: { id: InspectorTab; label: string }[] = [
  { id: 'graph', label: '协作拓扑' },
  { id: 'room', label: '项目群聊' },
  { id: 'delivery', label: '交付验收' },
  { id: 'events', label: '事件记录' },
];

export function RightInspector({
  team,
  selectedMemberId,
  onSelectMember,
  onOpenWorkflowEditor,
  onPreviewFile,
  onRetrySourceDelivery,
}: RightInspectorProps) {
  const [tab, setTab] = useState<InspectorTab>('graph');

  const passedChecks = team.interfaceChecks.filter((c) => c.status === 'passed').length;

  return (
    <aside
      aria-label="团队协作详情"
      className="w-full xl:w-[400px] 2xl:w-[440px] shrink-0 h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col"
    >
      {/* Inspector Tab Bar */}
      <div
        role="tablist"
        aria-label="协作信息标签"
        className="px-3 pt-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto no-scrollbar"
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          const badgeCount =
            item.id === 'delivery'
              ? team.deliverables.length
              : item.id === 'room'
                ? team.roomMessages.length
                : item.id === 'events'
                  ? team.events.length
                  : undefined;

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`relative px-3 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                active
                  ? 'text-slate-950 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span>{item.label}</span>
              {badgeCount !== undefined && badgeCount > 0 && (
                <span className="text-[11px] text-slate-400 dark:text-slate-500 numeric-text">
                  {badgeCount}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-2 right-2 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-500"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Panel Body */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {tab === 'graph' && (
          <WorkflowGraph
            team={team}
            selectedMemberId={selectedMemberId}
            onSelectMember={onSelectMember}
            onOpenEditor={onOpenWorkflowEditor}
          />
        )}

        {tab === 'room' && (
          <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-4">
            {team.roomMessages.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                当前任务暂无跨成员交接记录。
              </div>
            ) : (
              team.roomMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {msg.fromName}
                      {msg.toName && (
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {' '}→ {msg.toName}
                        </span>
                      )}
                    </span>
                    <span className="text-slate-400 numeric-text shrink-0">
                      {msg.timestamp}
                    </span>
                  </div>

                  {msg.kind === 'review_return' && (
                    <div className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>审核退回返工</span>
                    </div>
                  )}

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {msg.content}
                  </p>
                  {msg.reason && (
                    <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 rounded-md border border-amber-200/70 dark:border-amber-800/60">
                      退回原因：{msg.reason}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'delivery' && (
          <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6">
            {/* Source Delivery Status */}
            {team.sourceDelivery && (
              <section className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    来源回传状态
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      team.sourceDelivery.state === 'sent'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : team.sourceDelivery.state === 'unreachable'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {team.sourceDelivery.state === 'sent'
                      ? '已同步'
                      : team.sourceDelivery.state === 'pending'
                        ? '待回传'
                        : team.sourceDelivery.state === 'retrying'
                          ? '重试中'
                          : '连接受阻'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {team.sourceDelivery.targetLabel}
                </p>
                {team.sourceDelivery.error && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    {team.sourceDelivery.error}
                  </p>
                )}
                {team.sourceDelivery.state !== 'sent' && (
                  <button
                    type="button"
                    onClick={() => onRetrySourceDelivery(team.id)}
                    className="inline-flex items-center gap-1.5 mt-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>重新尝试回传</span>
                  </button>
                )}
              </section>
            )}

            {/* Deliverable Files */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  真实交付文件
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 numeric-text">
                  {team.deliverables.length} 份
                </span>
              </div>

              {team.deliverables.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  尚无成员提交交付文件。
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {team.deliverables.map((file) => (
                    <li key={file.path}>
                      <button
                        type="button"
                        onClick={() => onPreviewFile(file.path)}
                        className="w-full px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex items-start gap-2">
                          <FileCode2 className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {file.path}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 numeric-text">
                              {file.memberName} · {file.updatedAt}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] numeric-text shrink-0 text-slate-500 dark:text-slate-400">
                          <span className="text-emerald-700 dark:text-emerald-400">
                            +{file.linesAdded}
                          </span>
                          {file.linesRemoved > 0 && (
                            <span className="text-red-600 dark:text-red-400 ml-1">
                              -{file.linesRemoved}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Interface Acceptance Checks */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  接口验收命令记录
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 numeric-text">
                  通过 {passedChecks}/{team.interfaceChecks.length}
                </span>
              </div>

              {team.interfaceChecks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  由策划在分工阶段登记真实检查命令。
                </p>
              ) : (
                <div className="space-y-2">
                  {team.interfaceChecks.map((check) => (
                    <details
                      key={check.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50"
                    >
                      <summary className="px-3 py-2.5 cursor-pointer list-none flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 min-w-0">
                          {check.status === 'passed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : check.status === 'failed' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          )}
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {check.name}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {check.status === 'passed'
                            ? '已通过'
                            : check.status === 'failed'
                              ? '未通过'
                              : '验证中'}
                        </span>
                      </summary>
                      <div className="px-3 pb-3 pt-1 border-t border-slate-200/70 dark:border-slate-800 space-y-2 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 numeric-text">
                          <Terminal className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            {check.memberName} 报告 · {check.runAt}
                          </span>
                        </div>
                        <pre className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] code-block text-slate-700 dark:text-slate-300 overflow-x-auto">
                          $ {check.command}
                          {'\n'}
                          {check.output}
                        </pre>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </section>

            {/* Unverified Notes */}
            {team.unverifiedNotes.length > 0 && (
              <section className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  未验证事项说明
                </h2>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed list-disc pl-4">
                  {team.unverifiedNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {tab === 'events' && (
          <div className="flex-1 overflow-y-auto studio-scroll p-4">
            <ol className="space-y-4">
              {team.events.map((ev) => (
                <li
                  key={ev.id}
                  className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {ev.title}
                    </span>
                    <span className="text-slate-400 numeric-text shrink-0">
                      {ev.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ev.detail}
                  </p>
                  {ev.policyVersion && (
                    <div className="text-[11px] text-slate-400 numeric-text">
                      策略版本：{ev.policyVersion}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </aside>
  );
}
