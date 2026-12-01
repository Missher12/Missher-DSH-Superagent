import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderGit2,
  GitBranch,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  MemberResponsibility,
  NewTaskDraft,
  PermissionMode,
  WorkspaceExecutionMode,
  WorkspaceItem,
} from '../types/superagent';
import type { DecomposedTeamPlan } from '../utils/decompose';
import {
  EFFORT_OPTIONS,
  MODEL_OPTIONS,
  PERMISSION_OPTIONS,
  TEAM_PRESETS,
} from '../data/seedData';
import { ROLE_LABELS } from './StatusLabel';

interface NewTaskModalProps {
  open: boolean;
  draft: NewTaskDraft;
  workspaces: WorkspaceItem[];
  onChangeDraft: (next: NewTaskDraft) => void;
  onClose: () => void;
  onSubmit: (draft: NewTaskDraft) => void;
}

export function NewTaskModal({
  open,
  draft,
  workspaces,
  onChangeDraft,
  onClose,
  onSubmit,
}: NewTaskModalProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const projectWorkspaces = workspaces.filter((w) => !w.isRootTaskDir);
  const selectedWorkspace = projectWorkspaces.find((w) => w.id === draft.workspaceId);
  const selectedModelLabel =
    MODEL_OPTIONS.find((m) => m.id === draft.model.modelId)?.label ?? draft.model.modelId;
  const selectedEffortLabel =
    EFFORT_OPTIONS.find((e) => e.id === draft.model.effort)?.label ?? draft.model.effort;
  const workspaceSummary =
    draft.workspaceMode === 'existing'
      ? `${selectedWorkspace?.title ?? '现有项目'} · ${
          draft.executionMode === 'git_parallel' ? 'Git 并行' : '同目录串行'
        }`
      : '独立任务目录';

  const handlePresetSelect = (presetId: string) => {
    const preset = TEAM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setAiError(null);
    const implementerIds = preset.members
      .filter((m) => m.responsibility !== 'reviewer')
      .map((m) => m.id);
    onChangeDraft({
      ...draft,
      presetId,
      aiGenerated: false,
      strategySummary: undefined,
      interfaceChecks: [],
      customMembers: preset.members.map((m) => ({
        ...m,
        dependsOn:
          m.responsibility === 'reviewer' && implementerIds.length > 0
            ? implementerIds
            : ['coordinator'],
      })),
    });
  };

  const handleAiDecompose = async () => {
    const objective = draft.objective.trim();
    if (!objective) {
      setAiError('请先填写「需求说明与交付要求」，AI 才能为你拆解多成员分工计划。');
      return;
    }

    setAiLoading(true);
    setAiError(null);
    setValidationError(null);

    try {
      const ws = workspaces.find((w) => w.id === draft.workspaceId);
      const response = await fetch('/api/decompose-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.title.trim(),
          objective,
          workspaceName: draft.workspaceMode === 'existing' ? ws?.title : undefined,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        plan?: DecomposedTeamPlan;
        error?: string;
      };

      if (!response.ok || !payload.plan) {
        throw new Error(payload.error || `请求失败（状态码 ${response.status}）`);
      }

      const { plan } = payload;
      onChangeDraft({
        ...draft,
        kind: 'team',
        presetId: 'ai-custom',
        aiGenerated: true,
        title: draft.title.trim() || plan.suggestedTitle,
        executionMode: plan.recommendedMode,
        strategySummary: plan.strategySummary,
        customMembers: plan.members.map((m) => ({
          id: m.id,
          name: m.name,
          responsibility: m.responsibility,
          instructions: m.instructions,
          dependsOn: m.dependsOn,
        })),
        interfaceChecks: plan.interfaceChecks,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 自动拆解失败，请稍后重试。');
    } finally {
      setAiLoading(false);
    }
  };

  const updateCustomMember = (
    index: number,
    patch: Partial<NewTaskDraft['customMembers'][number]>,
  ) => {
    onChangeDraft({
      ...draft,
      customMembers: draft.customMembers.map((m, i) =>
        i === index ? { ...m, ...patch } : m,
      ),
    });
  };

  const removeCustomMember = (index: number) => {
    const removed = draft.customMembers[index];
    if (!removed) return;
    onChangeDraft({
      ...draft,
      customMembers: draft.customMembers
        .filter((_, i) => i !== index)
        .map((m) => ({
          ...m,
          dependsOn: (m.dependsOn ?? ['coordinator']).filter((d) => d !== removed.id),
        })),
    });
  };

  const addCustomMember = () => {
    if (draft.customMembers.length >= 10) return;
    const nextIdx = draft.customMembers.length + 1;
    onChangeDraft({
      ...draft,
      customMembers: [
        ...draft.customMembers,
        {
          id: `member-${Date.now().toString(36).slice(-4)}-${nextIdx}`,
          name: `实施成员 ${nextIdx}`,
          responsibility: 'implementer',
          instructions: '完成对应模块的编码实现与自测验证。',
          dependsOn: ['coordinator'],
        },
      ],
    });
  };

  const resolveDependencyNames = (deps?: string[]) => {
    if (!deps || deps.length === 0) return '策划';
    return deps
      .map((id) => {
        if (id === 'coordinator') return '策划';
        return draft.customMembers.find((m) => m.id === id)?.name ?? id;
      })
      .join('、');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setValidationError('请填写任务标题。');
      return;
    }
    if (!draft.objective.trim()) {
      setValidationError('请写明任务目标与交付要求。');
      return;
    }
    if (draft.workspaceMode === 'existing' && !draft.workspaceId) {
      setValidationError('请选择一个已登记的工作区项目。');
      return;
    }
    if (draft.kind === 'team' && draft.customMembers.length === 0) {
      setValidationError('团队协作模式至少需要 1 名执行或审查成员。');
      return;
    }
    setValidationError(null);
    onSubmit(draft);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="新建任务"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-studio-overlay"
    >
      <div
        data-testid="new-task-dialog-card"
        className="w-full max-w-2xl h-[680px] max-h-[88vh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] flex flex-col overflow-hidden studio-pop-in"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-slate-950 dark:text-white tracking-tight">
              新建派单任务
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              输入需求即可通过 AI 自动拆解多成员分工与依赖，次要参数已折叠至底部高级配置。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭新建任务窗口"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          id="new-task-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto studio-scroll p-5 space-y-5"
        >
          {/* Compact Segmented Mode Switch — strictly identical card size for Team & Single */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              data-testid="new-task-mode-team"
              onClick={() => onChangeDraft({ ...draft, kind: 'team' })}
              aria-pressed={draft.kind === 'team'}
              className={`w-full min-h-[60px] h-full px-3.5 py-2.5 rounded-lg text-left transition-colors flex items-center gap-2.5 ${
                draft.kind === 'team'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Users
                className={`w-4 h-4 shrink-0 ${
                  draft.kind === 'team'
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-xs leading-tight font-semibold truncate">团队协作</div>
                <div className="text-[11px] leading-tight text-slate-400 truncate">
                  多成员并行实施与独立审查
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="new-task-mode-single"
              onClick={() => onChangeDraft({ ...draft, kind: 'single' })}
              aria-pressed={draft.kind === 'single'}
              className={`w-full min-h-[60px] h-full px-3.5 py-2.5 rounded-lg text-left transition-colors flex items-center gap-2.5 ${
                draft.kind === 'single'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <User
                className={`w-4 h-4 shrink-0 ${
                  draft.kind === 'single'
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-xs leading-tight font-semibold truncate">单成员后台</div>
                <div className="text-[11px] leading-tight text-slate-400 truncate">
                  适合调研、局部修改与只读排查
                </div>
              </div>
            </button>
          </div>

          {validationError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"
            >
              {validationError}
            </div>
          )}

          {/* Core Fields: Title & Objective + AI Auto-Decompose */}
          <div className="space-y-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                任务名称 <span className="text-red-500">*</span>
              </span>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => onChangeDraft({ ...draft, title: e.target.value })}
                placeholder="例如：重构订单结算页与并发库存预扣（留空也可由 AI 自动归纳）"
                className="w-full h-9 px-3 text-sm rounded-xl bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-600/10 transition-all"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="new-task-objective"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  需求说明与交付要求 <span className="text-red-500">*</span>
                </label>

                {draft.kind === 'team' && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleAiDecompose()}
                    className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 shadow-xs"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>正在拆解分工...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>AI 自动拆解分工</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <textarea
                id="new-task-objective"
                rows={3}
                value={draft.objective}
                onChange={(e) => onChangeDraft({ ...draft, objective: e.target.value })}
                placeholder="描述业务目标、技术模块边界、并行要求及期望的验收标准，点击右上角「AI 自动拆解分工」自动生成成员与依赖..."
                className="w-full p-3 text-sm rounded-xl bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-600/10 resize-none transition-all"
              />

              {aiError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"
                >
                  {aiError}
                </div>
              )}
            </div>
          </div>

          {/* Team Member Roster */}
          {draft.kind === 'team' && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    多成员分工计划
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 numeric-text">
                    {draft.aiGenerated ? 'AI 自动拆解' : '预设模板'} · 共 {draft.customMembers.length + 2} 位
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {TEAM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetSelect(preset.id)}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        !draft.aiGenerated && draft.presetId === preset.id
                          ? 'border-blue-600/80 text-blue-700 dark:text-blue-400 bg-blue-50/60 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {draft.strategySummary && (
                <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/60 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-900 dark:text-white mr-1.5">
                    拆解策略：
                  </span>
                  {draft.strategySummary}
                </div>
              )}

              {/* Editable Members List */}
              <div className="space-y-2">
                {draft.customMembers.map((member, idx) => (
                  <div
                    key={member.id}
                    className="p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        aria-label={`成员 ${idx + 1} 名称`}
                        value={member.name}
                        onChange={(e) => updateCustomMember(idx, { name: e.target.value })}
                        className="h-8 px-2.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex-1 min-w-[130px] focus:outline-none focus:border-blue-600"
                      />
                      <select
                        aria-label={`成员 ${idx + 1} 职责`}
                        value={member.responsibility}
                        onChange={(e) =>
                          updateCustomMember(idx, {
                            responsibility: e.target.value as MemberResponsibility,
                          })
                        }
                        className="h-8 px-2 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-600"
                      >
                        <option value="implementer">{ROLE_LABELS.implementer}</option>
                        <option value="reviewer">{ROLE_LABELS.reviewer}</option>
                        <option value="manager">{ROLE_LABELS.manager}</option>
                      </select>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        前置：{resolveDependencyNames(member.dependsOn)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeCustomMember(idx)}
                        aria-label={`移除成员 ${member.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      aria-label={`成员 ${idx + 1} 分工说明`}
                      value={member.instructions}
                      onChange={(e) =>
                        updateCustomMember(idx, { instructions: e.target.value })
                      }
                      className="w-full h-8 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addCustomMember}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>添加成员</span>
                </button>
              </div>

              {/* AI-Generated Acceptance Checks Preview */}
              {draft.interfaceChecks && draft.interfaceChecks.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    建议接口验收命令
                  </div>
                  <ul className="space-y-1">
                    {draft.interfaceChecks.map((chk, i) => (
                      <li
                        key={i}
                        className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-xs flex items-center justify-between gap-3"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200 shrink-0">
                          {chk.name}
                        </span>
                        <span className="code-block text-[11px] text-slate-500 dark:text-slate-400 truncate inline-flex items-center gap-1">
                          <Terminal className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{chk.command}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Single-Member Execution Scope Panel (keeps modal cadence & height balanced with Team mode) */}
          {draft.kind === 'single' && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    单成员执行预设
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 numeric-text">
                    独立会话 · 共 1 位执行器
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {[
                    {
                      id: 'audit',
                      label: '只读排查',
                      title: '只读链路排查与风险结论',
                      objective: '只读分析目标模块的关键调用链与潜在风险，输出带文件行号与复现步骤的排查结论，不修改工作区文件。',
                      permission: 'read_only' as PermissionMode,
                    },
                    {
                      id: 'fix',
                      label: '局部修复',
                      title: '局部缺陷定位与回归验证',
                      objective: '定位指定缺陷根因并在工作区内完成最小改动修复，补充对应单元测试并确认构建通过。',
                      permission: 'workspace_write' as PermissionMode,
                    },
                    {
                      id: 'refactor',
                      label: '定向重构',
                      title: '单模块结构梳理与优化',
                      objective: '围绕单个子模块执行结构整理与性能调优，保持外部接口签名兼容并输出变更对比摘要。',
                      permission: 'workspace_write' as PermissionMode,
                    },
                  ].map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        onChangeDraft({
                          ...draft,
                          title: draft.title.trim() ? draft.title : tpl.title,
                          objective: tpl.objective,
                          permission: tpl.permission,
                        })
                      }
                      className="h-7 px-2.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 transition-colors whitespace-nowrap shrink-0"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 space-y-1">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    执行角色 · 单成员执行器
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    无需策划拆解与多分支合入，直接在目标工作区按单一会话上下文完成交付。
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 space-y-1">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 numeric-text">
                    当前权限 · {PERMISSION_OPTIONS.find((p) => p.id === draft.permission)?.label ?? draft.permission}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    可在下方「高级执行配置」调整目录、模型与权限范围，完成后自动沉淀交付文档。
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Progressive Disclosure: Collapsible Advanced Execution Settings */}
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              aria-expanded={advancedOpen}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors"
            >
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>高级执行配置</span>
              </span>
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {workspaceSummary} · {selectedModelLabel} · {selectedEffortLabel}
                </span>
                {advancedOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </span>
            </button>

            {advancedOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-4 animate-studio-drawer">
                {/* Workspace & Parallelism */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      工作区与目录方式
                    </span>
                    <div className="inline-flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => onChangeDraft({ ...draft, workspaceMode: 'existing' })}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                          draft.workspaceMode === 'existing'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        现有项目
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeDraft({ ...draft, workspaceMode: 'independent' })}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                          draft.workspaceMode === 'independent'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        独立任务目录
                      </button>
                    </div>
                  </div>

                  {draft.workspaceMode === 'existing' ? (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1">
                          <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>目标工作区</span>
                        </span>
                        <select
                          value={draft.workspaceId}
                          onChange={(e) =>
                            onChangeDraft({ ...draft, workspaceId: e.target.value })
                          }
                          className="w-full h-9 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                        >
                          {projectWorkspaces.map((ws) => (
                            <option key={ws.id} value={ws.id}>
                              {ws.title} ({ws.directory})
                            </option>
                          ))}
                        </select>
                      </label>

                      {draft.kind === 'team' && (
                        <label className="block space-y-1">
                          <span className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1">
                            <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>执行并发方式</span>
                          </span>
                          <select
                            value={draft.executionMode}
                            onChange={(e) =>
                              onChangeDraft({
                                ...draft,
                                executionMode: e.target.value as WorkspaceExecutionMode,
                              })
                            }
                            className="w-full h-9 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                          >
                            <option value="git_parallel">Git 独立并行（独立分支与 worktree）</option>
                            <option value="serial_shared">同目录串行（依次执行）</option>
                          </select>
                        </label>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                      将在任务根目录下自动新建独立子目录，不会改动现有项目文件。
                    </p>
                  )}
                </div>

                {/* Model, Effort & Permission */}
                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 grid sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      任务模型
                    </span>
                    <select
                      value={draft.model.modelId}
                      onChange={(e) =>
                        onChangeDraft({
                          ...draft,
                          model: { ...draft.model, modelId: e.target.value },
                        })
                      }
                      className="w-full h-9 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                    >
                      {MODEL_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      思考强度
                    </span>
                    <select
                      value={draft.model.effort}
                      onChange={(e) =>
                        onChangeDraft({
                          ...draft,
                          model: {
                            ...draft.model,
                            effort: e.target.value as 'low' | 'medium' | 'high',
                          },
                        })
                      }
                      className="w-full h-9 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                    >
                      {EFFORT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      执行权限
                    </span>
                    <select
                      value={draft.permission}
                      onChange={(e) =>
                        onChangeDraft({
                          ...draft,
                          permission: e.target.value as PermissionMode,
                        })
                      }
                      className="w-full h-9 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                    >
                      {PERMISSION_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400 dark:text-slate-500">
            按 Esc 或点击遮罩可随时关闭
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              form="new-task-form"
              className="h-9 px-4 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              {draft.kind === 'team' ? '创建并进入会话' : '派出单成员任务'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
