import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Compass,
  FileCode2,
  FolderOpen,
  GitFork,
  PanelRightClose,
  Play,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import type {
  ModelConfig,
  TeamMember,
  TeamProject,
  WorkspaceItem,
} from '../types/superagent';
import { EFFORT_OPTIONS, MODEL_OPTIONS } from '../data/seedData';
import { MemberStatusText } from './StatusLabel';

function formatInlineContent(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <span
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[12px] font-medium text-slate-800 dark:text-slate-200 numeric-text"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

interface SessionStageProps {
  team: TeamProject;
  member: TeamMember;
  workspaces: WorkspaceItem[];
  settingsMenuSlot?: ReactNode;
  bottomStreamSlot?: ReactNode;
  embedded?: boolean;
  onCollapsePane: () => void;
  onPreviewFile: (path: string) => void;
  onSendMessage: (teamId: string, memberId: string, text: string) => void;
  onSupplementContinue: (teamId: string, text: string) => void;
  onUpdateMemberModel: (teamId: string, memberId: string, model: ModelConfig) => void;
  onContinueFinalReview: (teamId: string) => void;
  onSwitchTeamWorkspace: (teamId: string, workspaceId: string) => void;
  onToggleTeamWorktree: (teamId: string, enabled: boolean) => void;
}

export function SessionStage({
  team,
  member,
  workspaces,
  settingsMenuSlot,
  bottomStreamSlot,
  embedded = false,
  onCollapsePane,
  onPreviewFile,
  onSendMessage,
  onSupplementContinue,
  onUpdateMemberModel,
  onContinueFinalReview,
  onSwitchTeamWorkspace,
  onToggleTeamWorktree,
}: SessionStageProps) {
  const [draft, setDraft] = useState('');
  const [supplementText, setSupplementText] = useState('');
  const [showSupplementInput, setShowSupplementInput] = useState(false);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [composerConfigOpen, setComposerConfigOpen] = useState(false);
  const configPopoverRef = useRef<HTMLDivElement>(null);

  const projectWorkspaces = workspaces.filter((w) => !w.isRootTaskDir);
  const matchedWorkspace = projectWorkspaces.find((w) => w.directory === team.directory);
  const currentModelLabel =
    MODEL_OPTIONS.find((m) => m.id === member.model.modelId)?.label ?? member.model.modelId;

  useEffect(() => {
    if (!composerConfigOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        configPopoverRef.current &&
        !configPopoverRef.current.contains(e.target as Node)
      ) {
        setComposerConfigOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setComposerConfigOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [composerConfigOpen]);

  const handleSubmitMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(team.id, member.id, trimmed);
    setDraft('');
  };

  const handleSupplementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = supplementText.trim();
    if (!trimmed) return;
    onSupplementContinue(team.id, trimmed);
    setSupplementText('');
    setShowSupplementInput(false);
  };

  const toggleTool = (id: string) => {
    setExpandedTools((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      aria-label="成员会话面板"
      className={
        embedded
          ? 'w-full flex-1 min-h-0 flex flex-col bg-transparent'
          : 'w-full xl:w-[430px] 2xl:w-[476px] shrink-0 h-full flex flex-col bg-white dark:bg-slate-950'
      }
    >
      {/* Clean Header (hidden when embedded inside NodeDetailSessionModal) */}
      {!embedded && (
        <div className="h-12 px-4 border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {member.messages.length === 0 ? (
              <span className="truncate">团队已就绪，向「{member.name}」发送消息开始安排。</span>
            ) : (
              <>
                <span className="font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                  {member.name}
                </span>
                <span aria-hidden="true">·</span>
                <MemberStatusText status={member.status} />
                {member.worktreeBranch && (
                  <>
                    <span aria-hidden="true" className="hidden sm:inline">·</span>
                    <span className="hidden sm:inline-flex items-center gap-1.5 leading-none truncate text-slate-400">
                      <GitFork className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{member.worktreeBranch}</span>
                    </span>
                  </>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onCollapsePane}
              aria-label="收起会话面板"
              title="收起会话面板"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
            {settingsMenuSlot}
          </div>
        </div>
      )}

      {/* Paused / Supplement & Resume Banner */}
      {team.phase === 'paused' && (
        <div className="mx-4 mt-3 p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 space-y-2.5 shrink-0">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                已暂停，等待人工补充后继续
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
                {team.pauseReason}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSupplementInput((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-700 text-white hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>补充并继续</span>
            </button>
            <button
              type="button"
              onClick={() => onContinueFinalReview(team.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors whitespace-nowrap shrink-0"
            >
              <span>继续复核</span>
            </button>
          </div>

          {showSupplementInput && (
            <form onSubmit={handleSupplementSubmit} className="flex gap-2 pt-1">
              <input
                type="text"
                value={supplementText}
                onChange={(e) => setSupplementText(e.target.value)}
                placeholder="填写补充要求或决策说明..."
                aria-label="补充要求内容"
                className="flex-1 h-8 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                className="h-8 px-3 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                提交并恢复执行
              </button>
            </form>
          )}
        </div>
      )}

      {/* Conversation Stream or Ready Empty State */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-4 py-4 space-y-4">
        {member.messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300">
              <Compass className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                探索未至之境
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                当前选中「{member.name}」。在下方发送指令即可调度，前置完成后也将自动触发执行。
              </p>
            </div>
          </div>
        ) : (
          member.messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isSystem = msg.role === 'system';

            if (isSystem) {
              return (
                <div
                  key={msg.id}
                  className="py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between gap-3"
                >
                  <span className="leading-relaxed">
                    <strong className="font-medium text-slate-800 dark:text-slate-200">
                      {msg.senderLabel}
                    </strong>{' '}
                    · {msg.content}
                  </span>
                  <span className="numeric-text text-slate-400 shrink-0">{msg.timestamp}</span>
                </div>
              );
            }

            return (
              <article key={msg.id} className={`space-y-1.5 ${isUser ? 'pl-6' : ''}`}>
                <div className="flex items-center justify-between gap-2 text-xs px-0.5">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {msg.senderLabel}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500 numeric-text">
                    {msg.timestamp}
                  </span>
                </div>

                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line ${
                    isUser
                      ? 'bg-blue-600/8 dark:bg-blue-500/12 border border-blue-200/80 dark:border-blue-800/70 text-slate-900 dark:text-slate-100'
                      : 'bg-slate-50/85 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {formatInlineContent(msg.content)}

                  {/* Collapsible Tool Call Traces */}
                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
                      {msg.toolCalls.map((tc) => {
                        const open = !!expandedTools[tc.id];
                        return (
                          <div
                            key={tc.id}
                            className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => toggleTool(tc.id)}
                              aria-expanded={open}
                              className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors"
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                {open ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <Terminal className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                                <span className="font-medium text-slate-800 dark:text-slate-200 shrink-0">
                                  {tc.toolName}
                                </span>
                                <span className="text-slate-500 dark:text-slate-400 truncate">
                                  {tc.summary}
                                </span>
                              </span>
                              <span className="text-slate-400 numeric-text shrink-0">
                                {tc.durationMs}ms
                              </span>
                            </button>
                            {open && tc.outputSnippet && (
                              <pre className="px-2.5 py-2 text-[11px] code-block bg-slate-50 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 border-t border-slate-200/70 dark:border-slate-800 overflow-x-auto">
                                {tc.outputSnippet}
                              </pre>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Clickable Real Deliverable Files */}
                  {msg.deliverablePaths && msg.deliverablePaths.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        交付文件：
                      </span>
                      {msg.deliverablePaths.map((filePath) => (
                        <button
                          key={filePath}
                          type="button"
                          onClick={() => onPreviewFile(filePath)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:border-blue-400 transition-colors"
                        >
                          <FileCode2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{filePath}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.handoffTarget && (
                    <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <ArrowRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      <span>已自动交接至「{msg.handoffTarget}」</span>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {bottomStreamSlot}

      {/* Minimalist Bottom Composer with Progressive-Disclosure Settings Popover */}
      <div className="px-4 pb-4 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 shrink-0">
        <form
          onSubmit={handleSubmitMessage}
          className="relative rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] focus-within:bg-white dark:focus-within:bg-slate-900 focus-within:border-blue-500 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-600/8 transition-all"
        >
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                handleSubmitMessage(e);
              }
            }}
            placeholder={`向「${member.name}」发送指令（Ctrl/⌘ + Enter 发送）...`}
            aria-label={`向${member.name}发送补充要求`}
            className="w-full px-3.5 pt-3 pb-1.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none"
          />

          <div className="px-2.5 py-2 flex items-center justify-between gap-2">
            {/* Progressive disclosure trigger for Workspace, Worktree, Model & Effort */}
            <div ref={configPopoverRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setComposerConfigOpen((v) => !v)}
                aria-haspopup="dialog"
                aria-expanded={composerConfigOpen}
                className={`h-7 px-2 rounded-lg text-xs leading-none inline-flex items-center gap-1.5 max-w-[290px] transition-colors ${
                  composerConfigOpen
                    ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate font-medium">
                  {matchedWorkspace?.title ?? team.workspaceName}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="truncate">{currentModelLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    composerConfigOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {composerConfigOpen && (
                <div
                  role="dialog"
                  aria-label="当前会话执行参数"
                  className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-xl p-3.5 space-y-3 z-30 studio-pop-in origin-bottom-left"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    会话执行参数
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>目标工作区</span>
                    </span>
                    <select
                      aria-label="选择工作区"
                      value={matchedWorkspace?.id ?? ''}
                      onChange={(e) => {
                        if (e.target.value) onSwitchTeamWorkspace(team.id, e.target.value);
                      }}
                      className="w-full h-8 px-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                    >
                      {!matchedWorkspace && (
                        <option value="">{team.workspaceName}</option>
                      )}
                      {projectWorkspaces.map((ws) => (
                        <option key={ws.id} value={ws.id}>
                          {ws.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        成员模型
                      </span>
                      <select
                        aria-label="当前成员模型"
                        value={member.model.modelId}
                        onChange={(e) =>
                          onUpdateMemberModel(team.id, member.id, {
                            ...member.model,
                            modelId: e.target.value,
                          })
                        }
                        className="w-full h-8 px-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                      >
                        {MODEL_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        思考强度
                      </span>
                      <select
                        aria-label="当前成员思考强度"
                        value={member.model.effort}
                        onChange={(e) =>
                          onUpdateMemberModel(team.id, member.id, {
                            ...member.model,
                            effort: e.target.value as ModelConfig['effort'],
                          })
                        }
                        className="w-full h-8 px-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                      >
                        {EFFORT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <span>Git 独立工作树并行</span>
                    <input
                      type="checkbox"
                      checked={team.executionMode === 'git_parallel'}
                      onChange={(e) => onToggleTeamWorktree(team.id, e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                  </label>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="投递指令"
              title="投递指令"
              className="w-8 h-8 rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
