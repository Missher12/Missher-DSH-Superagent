import { useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Cpu,
  FileText,
  FolderGit2,
  FolderOpen,
  GitBranch,
  History,
  MessageSquare,
  Minus,
  Plug,
  Plus,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import type {
  AppSettings,
  NavPage,
  PermissionMode,
  WorkspaceExecutionMode,
  WorkspaceItem,
} from '../types/superagent';
import {
  EFFORT_OPTIONS,
  MODEL_OPTIONS,
  PERMISSION_OPTIONS,
} from '../data/seedData';

type SettingsSection = 'general' | 'mcp' | 'prompts';
type McpSubTab = 'mcp' | 'github' | 'feishu' | 'policy';

interface SettingsViewProps {
  settings: AppSettings;
  workspaces: WorkspaceItem[];
  initialSection?: SettingsSection;
  onNavigate?: (page: NavPage) => void;
  onUpdateSettings: (next: AppSettings, toastMessage?: string) => void;
}

const MCP_OPERATIONS = [
  { name: '工作区', desc: '查询已授权工作区与路径范围' },
  { name: '派单', desc: '向团队协作或单成员发起后台任务' },
  { name: '进展与结果', desc: '读取实时阶段、检查证据与交付摘要' },
  { name: '任务列表', desc: '按状态分页拉取受管任务记录' },
  { name: '补充', desc: '向运行中或暂停任务投递补充要求' },
  { name: '停止', desc: '安全中止执行并保留已写入文件' },
  { name: '重试', desc: '针对失败或临时派发异常发起重试' },
];

const GLASS_CARD_CLASS =
  'bg-white/86 dark:bg-slate-900/82 backdrop-blur-md rounded-2xl border border-slate-200/85 dark:border-slate-800/90 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.6)] overflow-hidden';

const INPUT_BASE_CLASS =
  'h-9 px-3 text-xs rounded-xl bg-slate-50/85 dark:bg-slate-950/75 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all';

function SettingsSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`group relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
        checked
          ? 'bg-blue-600 border-blue-600 hover:bg-blue-700 hover:border-blue-700 hover:ring-4 hover:ring-blue-600/12'
          : 'bg-slate-200/90 dark:bg-slate-800 border-slate-300/80 dark:border-slate-700 hover:bg-slate-300/80 dark:hover:bg-slate-700 hover:border-slate-400/70 dark:hover:border-slate-600'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-[18px] w-[18px] rounded-full bg-white shadow-xs transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function FrostedSelect({
  value,
  onChange,
  ariaLabel,
  className = 'w-full sm:w-64',
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative shrink-0 ${className}`}>
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${INPUT_BASE_CLASS} w-full pr-8 appearance-none cursor-pointer`}
      >
        {children}
      </select>
      <ChevronDown
        className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
        aria-hidden="true"
      />
    </div>
  );
}

function NumericStepper({
  value,
  min,
  max,
  unit,
  ariaLabel,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  unit: string;
  ariaLabel: string;
  onChange: (next: number) => void;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <div className="inline-flex items-center h-9 rounded-xl bg-slate-50/85 dark:bg-slate-950/75 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15 transition-all overflow-hidden">
        <button
          type="button"
          onClick={() => onChange(clamp(value - 1))}
          disabled={value <= min}
          aria-label={`减少${ariaLabel}`}
          className="h-full w-8 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
        >
          <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
        <input
          type="number"
          aria-label={ariaLabel}
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(clamp(Number(e.target.value) || min))}
          className="w-11 h-full text-center text-xs leading-none font-semibold numeric-text bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          onClick={() => onChange(clamp(value + 1))}
          disabled={value >= max}
          aria-label={`增加${ariaLabel}`}
          className="h-full w-8 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>
      <span className="text-xs leading-none text-slate-400 dark:text-slate-500 numeric-text whitespace-nowrap">
        {unit}
      </span>
    </div>
  );
}

function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-slate-50/75 dark:hover:bg-slate-800/35 transition-colors">
      <div className="min-w-0 space-y-1">
        <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100 leading-snug">
          {title}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {description}
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsView({
  settings,
  workspaces,
  initialSection = 'general',
  onNavigate,
  onUpdateSettings,
}: SettingsViewProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [mcpTab, setMcpTab] = useState<McpSubTab>('mcp');
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    settings.prompts[0]?.id ?? 'prompt-commander',
  );
  const [promptDrafts, setPromptDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(settings.prompts.map((p) => [p.id, p.content])),
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const selectedPrompt =
    settings.prompts.find((p) => p.id === selectedPromptId) ?? settings.prompts[0];
  const currentPromptDraft =
    promptDrafts[selectedPrompt.id] ?? selectedPrompt.content;
  const promptDirty = currentPromptDraft !== selectedPrompt.content;

  const projectWorkspaces = workspaces.filter((w) => !w.isRootTaskDir);

  const handleTestMcp = (connId: string) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const nextConns = settings.mcpConnections.map((c) =>
      c.id === connId
        ? { ...c, testStatus: 'ok' as const, lastTestedAt: `${hh}:${mm}` }
        : c,
    );
    onUpdateSettings(
      { ...settings, mcpConnections: nextConns },
      'MCP 连接测试通过，7 项调度能力均已就绪。',
    );
  };

  const handleToggleWorkspaceAuth = (connId: string, wsId: string) => {
    const nextConns = settings.mcpConnections.map((c) => {
      if (c.id !== connId) return c;
      const exists = c.allowedWorkspaceIds.includes(wsId);
      return {
        ...c,
        allowedWorkspaceIds: exists
          ? c.allowedWorkspaceIds.filter((id) => id !== wsId)
          : [...c.allowedWorkspaceIds, wsId],
      };
    });
    onUpdateSettings({ ...settings, mcpConnections: nextConns });
  };

  const handleCopyMcpSnippet = async (
    connId: string,
    transport: 'stdio' | 'http',
    endpoint: string,
  ) => {
    const snippet =
      transport === 'stdio'
        ? JSON.stringify(
            {
              mcpServers: {
                'dsh-superagent': {
                  command: 'npx',
                  args: ['-y', '@missher/dsh-superagent-mcp', '--stdio'],
                },
              },
            },
            null,
            2,
          )
        : JSON.stringify(
            {
              mcpServers: {
                'dsh-superagent': {
                  type: 'streamable-http',
                  url: endpoint,
                },
              },
            },
            null,
            2,
          );
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedId(connId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSavePrompt = () => {
    const nextVersionNum =
      Number(selectedPrompt.version.replace(/^v/, '').split('.')[1] ?? 0) + 1;
    const nextVersion = `v1.${nextVersionNum}.0`;
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const nextPrompts = settings.prompts.map((p) => {
      if (p.id !== selectedPrompt.id) return p;
      return {
        ...p,
        version: nextVersion,
        updatedAt: stamp,
        content: currentPromptDraft,
        history: [
          {
            version: p.version,
            updatedAt: p.updatedAt,
            note: '保存前自动归档',
            content: p.content,
          },
          ...p.history,
        ],
      };
    });

    onUpdateSettings(
      { ...settings, prompts: nextPrompts },
      `已保存「${selectedPrompt.roleName}」提示词（${nextVersion}）。`,
    );
  };

  const handleResetPrompt = () => {
    setPromptDrafts((prev) => ({
      ...prev,
      [selectedPrompt.id]: selectedPrompt.defaultContent,
    }));
  };

  const effortShortLabels: Record<'low' | 'medium' | 'high', string> = {
    low: '低 · 快速',
    medium: '中 · 均衡',
    high: '高 · 深度',
  };

  return (
    <main className="flex-1 studio-page-scroll studio-scroll studio-canvas-bg">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {/* Frosted Page Header + Primary Section Switch + Compact Module Links */}
        <header className={`${GLASS_CARD_CLASS} px-5 py-4 space-y-3.5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-slate-950 dark:text-white tracking-tight">
                执行约定与系统设置
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                统一管理所有受管项目的默认执行规范、系统运行参数、外部 MCP 接入与角色提示词。
              </p>
            </div>

            <div
              role="tablist"
              aria-label="设置分组"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 self-start sm:self-auto shrink-0"
            >
              {(
                [
                  { id: 'general', label: '执行与参数', icon: SlidersHorizontal },
                  { id: 'mcp', label: 'MCP 服务', icon: Plug },
                  { id: 'prompts', label: '角色提示词', icon: FileText },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = section === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSection(tab.id)}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs leading-none font-medium transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-white/60 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {onNavigate && (
            <div
              aria-label="全局管理模块快捷入口"
              className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="text-xs leading-none text-slate-400 dark:text-slate-500">
                工作台关联模块
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-600 dark:text-slate-300 bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-900 transition-all whitespace-nowrap"
                >
                  <BarChart3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>任务看板与统计</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('workspaces')}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-600 dark:text-slate-300 bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-900 transition-all whitespace-nowrap"
                >
                  <FolderGit2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>工作区管理</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('help')}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-600 dark:text-slate-300 bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-900 transition-all whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>使用帮助</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </header>

        {/* SECTION 1: Two Structured Frosted Cards — 『执行约定』 & 『系统参数』 */}
        {section === 'general' && (
          <div className="space-y-5 studio-pop-in">
            {/* Card 1: 执行约定 (Execution Conventions) */}
            <section
              aria-label="执行约定"
              data-testid="settings-card-conventions"
              className={GLASS_CARD_CLASS}
            >
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/55 dark:bg-slate-900/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/70 dark:border-blue-900/70 inline-flex items-center justify-center shrink-0">
                    <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold leading-none text-slate-950 dark:text-white">
                      执行约定
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      新建团队与外部派单默认继承的模型、思考强度、隔离模式与授权边界
                    </p>
                  </div>
                </div>
                <span className="text-xs leading-none text-slate-400 dark:text-slate-500 numeric-text shrink-0 hidden sm:inline">
                  4 项默认策略
                </span>
              </div>

              <div className="divide-y divide-slate-100/90 dark:divide-slate-800/80">
                <SettingRow
                  title="默认任务模型"
                  description="总指挥与实施节点创建时默认沿用的推理模型，可在成员会话中按需覆盖。"
                >
                  <FrostedSelect
                    ariaLabel="默认任务模型"
                    value={settings.defaultModel.modelId}
                    onChange={(modelId) =>
                      onUpdateSettings(
                        {
                          ...settings,
                          defaultModel: { ...settings.defaultModel, modelId },
                        },
                        '已更新默认任务模型',
                      )
                    }
                  >
                    {MODEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </FrostedSelect>
                </SettingRow>

                <SettingRow
                  title="默认思考强度"
                  description="调节模型在拆解方案与排查问题时的推理预算，随时可在具体会话中覆盖。"
                >
                  <div
                    role="radiogroup"
                    aria-label="默认思考强度"
                    className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 dark:bg-slate-950/80 border border-slate-200/85 dark:border-slate-800"
                  >
                    {EFFORT_OPTIONS.map((opt) => {
                      const active = settings.defaultModel.effort === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() =>
                            onUpdateSettings(
                              {
                                ...settings,
                                defaultModel: {
                                  ...settings.defaultModel,
                                  effort: opt.id as 'low' | 'medium' | 'high',
                                },
                              },
                              '已更新默认思考强度',
                            )
                          }
                          className={`h-7 px-3 rounded-lg text-xs leading-none font-medium transition-all whitespace-nowrap ${
                            active
                              ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-900/60'
                          }`}
                        >
                          {effortShortLabels[opt.id as 'low' | 'medium' | 'high'] ?? opt.label}
                        </button>
                      );
                    })}
                  </div>
                </SettingRow>

                <SettingRow
                  title="默认团队执行方式"
                  description="Git 独立并行可为每位成员隔离独立 worktree，避免多人并发修改冲突。"
                >
                  <div
                    role="radiogroup"
                    aria-label="默认团队执行方式"
                    className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 dark:bg-slate-950/80 border border-slate-200/85 dark:border-slate-800"
                  >
                    {(
                      [
                        { id: 'git_parallel', label: 'Git 独立并行' },
                        { id: 'serial_shared', label: '同目录串行' },
                      ] as const
                    ).map((opt) => {
                      const active = settings.defaultExecutionMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() =>
                            onUpdateSettings(
                              {
                                ...settings,
                                defaultExecutionMode: opt.id as WorkspaceExecutionMode,
                              },
                              '已更新默认团队执行方式',
                            )
                          }
                          className={`h-7 px-3 rounded-lg text-xs leading-none font-medium transition-all whitespace-nowrap ${
                            active
                              ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-900/60'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </SettingRow>

                <SettingRow
                  title="默认执行权限"
                  description="团队成员继承任务权限；Git 推送、远端发布等高危操作均需明确授权。"
                >
                  <FrostedSelect
                    ariaLabel="默认执行权限"
                    value={settings.defaultPermission}
                    onChange={(val) =>
                      onUpdateSettings(
                        {
                          ...settings,
                          defaultPermission: val as PermissionMode,
                        },
                        '已更新默认执行权限',
                      )
                    }
                  >
                    {PERMISSION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </FrostedSelect>
                </SettingRow>
              </div>
            </section>

            {/* Card 2: 系统参数 (System Parameters) */}
            <section
              aria-label="系统参数"
              data-testid="settings-card-system"
              className={GLASS_CARD_CLASS}
            >
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/55 dark:bg-slate-900/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 inline-flex items-center justify-center shrink-0">
                    <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold leading-none text-slate-950 dark:text-white">
                      系统参数
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      本机并发席位、返工保护阈值与本地工作区根目录配置
                    </p>
                  </div>
                </div>
                <span className="text-xs leading-none text-slate-400 dark:text-slate-500 numeric-text shrink-0 hidden sm:inline">
                  4 项运行参数
                </span>
              </div>

              <div className="divide-y divide-slate-100/90 dark:divide-slate-800/80">
                <SettingRow
                  title="同时执行并发数"
                  description="控制并行 worktree 成员与多任务同时运行的席位上限（范围 1 – 8）。"
                >
                  <NumericStepper
                    ariaLabel="同时执行并发数"
                    value={settings.maxWorkers}
                    min={1}
                    max={8}
                    unit="席位"
                    onChange={(maxWorkers) =>
                      onUpdateSettings({ ...settings, maxWorkers }, '已更新并发席位数')
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="默认最大返工轮次"
                  description="独立审查触发局部返工的轮次上限，达到后自动暂停并提示人工补充（范围 1 – 6）。"
                >
                  <NumericStepper
                    ariaLabel="默认最大返工轮次"
                    value={settings.maxReworkRounds}
                    min={1}
                    max={6}
                    unit="轮上限"
                    onChange={(maxReworkRounds) =>
                      onUpdateSettings({ ...settings, maxReworkRounds }, '已更新默认返工上限')
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="任务工作区根目录"
                  description="创建独立任务时自动在此目录下初始化受管子文件夹。"
                >
                  <div className="relative w-full sm:w-80">
                    <FolderOpen
                      className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      aria-label="任务工作区根目录"
                      value={settings.taskRootDir}
                      onChange={(e) =>
                        onUpdateSettings({ ...settings, taskRootDir: e.target.value })
                      }
                      className={`${INPUT_BASE_CLASS} w-full pl-9`}
                    />
                  </div>
                </SettingRow>

                <SettingRow
                  title="原生子代理安全拦截"
                  description="阻止宿主绕过 Superagent 编排链路启动原生子代理，确保全流程可审计。"
                >
                  <SettingsSwitch
                    ariaLabel="拦截原生子代理"
                    checked={settings.blockNativeSubagents}
                    onChange={(blockNativeSubagents) =>
                      onUpdateSettings(
                        { ...settings, blockNativeSubagents },
                        '已更新原生子代理拦截策略',
                      )
                    }
                  />
                </SettingRow>
              </div>
            </section>
          </div>
        )}

        {/* SECTION 2: MCP Services & Source Connectors */}
        {section === 'mcp' && (
          <div className="grid md:grid-cols-[216px_1fr] gap-5 items-start studio-pop-in">
            <nav
              aria-label="接入来源"
              className={`${GLASS_CARD_CLASS} p-1.5 flex md:flex-col gap-1 overflow-x-auto`}
            >
              {(
                [
                  { id: 'mcp', label: 'MCP 接入', sub: 'stdio · HTTP', icon: Terminal },
                  { id: 'github', label: 'GitHub', sub: 'PR 与 Issue', icon: GitBranch },
                  { id: 'feishu', label: '飞书', sub: '群聊与工单卡片', icon: MessageSquare },
                  { id: 'policy', label: '派单规则', sub: '安全与拦截策略', icon: Shield },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = mcpTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMcpTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`px-3 py-2.5 rounded-xl text-left transition-all shrink-0 flex items-center gap-2.5 ${
                      active
                        ? 'bg-blue-50/90 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs leading-none font-semibold">{item.label}</div>
                      <div className="text-[11px] leading-none text-slate-400 dark:text-slate-500 mt-1">
                        {item.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className="space-y-4 min-w-0">
              {mcpTab === 'mcp' && (
                <>
                  {/* 7 Core MCP Operations */}
                  <section className={GLASS_CARD_CLASS}>
                    <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/55 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold leading-none text-slate-950 dark:text-white">
                        已开放的 7 项 MCP 调度能力
                      </h2>
                      <span className="text-xs leading-none text-slate-500 dark:text-slate-400">
                        支持本机 stdio 与 Streamable HTTP
                      </span>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-slate-100/90 dark:bg-slate-800/80">
                      {MCP_OPERATIONS.map((op) => (
                        <div
                          key={op.name}
                          className="p-3.5 bg-white/95 dark:bg-slate-900/95 hover:bg-slate-50/90 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {op.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            {op.desc}
                          </div>
                        </div>
                      ))}
                      <div className="p-3.5 sm:col-span-1 lg:col-span-2 bg-slate-50/75 dark:bg-slate-950/60 flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                        <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                        <span className="leading-relaxed">
                          全部调度操作均严格受下方已授权工作区白名单与执行权限边界约束，外部接入与本机编排保持一致。
                        </span>
                      </div>
                    </div>
                  </section>

                  {/* MCP Connections */}
                  {settings.mcpConnections.map((conn) => (
                    <section key={conn.id} className={`${GLASS_CARD_CLASS} p-5 space-y-4`}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-sm font-semibold leading-none text-slate-950 dark:text-white flex items-center gap-2">
                            <Terminal
                              className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{conn.name}</span>
                          </div>
                          <div className="text-xs leading-none text-slate-500 dark:text-slate-400 numeric-text">
                            传输协议：{conn.transport === 'stdio' ? '本机 stdio' : 'Streamable HTTP'}
                            {conn.lastTestedAt ? ` · 上次测试 ${conn.lastTestedAt}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {conn.testStatus === 'ok' && (
                            <span className="inline-flex items-center gap-1.5 text-xs leading-none font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>连接正常</span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleTestMcp(conn.id)}
                            className="h-8 px-3 rounded-xl text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                          >
                            测试连接
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyMcpSnippet(conn.id, conn.transport, conn.endpoint)
                            }
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs leading-none font-medium bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 transition-colors shadow-xs"
                          >
                            {copiedId === conn.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>已复制配置</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 shrink-0" />
                                <span>复制配置</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800 text-xs code-block text-slate-700 dark:text-slate-300 overflow-x-auto">
                        {conn.endpoint}
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          已授权工作区
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {projectWorkspaces.map((ws) => {
                            const checked = conn.allowedWorkspaceIds.includes(ws.id);
                            return (
                              <button
                                key={ws.id}
                                type="button"
                                role="checkbox"
                                aria-checked={checked}
                                onClick={() => handleToggleWorkspaceAuth(conn.id, ws.id)}
                                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs leading-none font-medium border transition-all ${
                                  checked
                                    ? 'bg-blue-50/90 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/75'
                                    : 'bg-slate-50/80 dark:bg-slate-950/70 border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-900'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`w-3.5 h-3.5 rounded flex items-center justify-center border transition-colors ${
                                    checked
                                      ? 'bg-blue-600 border-blue-600 text-white'
                                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                                  }`}
                                >
                                  {checked && <Check className="w-2.5 h-2.5" />}
                                </span>
                                <span>{ws.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  ))}
                </>
              )}

              {(mcpTab === 'github' || mcpTab === 'feishu') && (
                <div className={`${GLASS_CARD_CLASS} divide-y divide-slate-100 dark:divide-slate-800`}>
                  {settings.connectors
                    .filter((c) => c.id === mcpTab)
                    .map((connector) => (
                      <div key={connector.id}>
                        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/55 dark:bg-slate-900/50 flex items-center justify-between gap-3">
                          <div className="space-y-1">
                            <h2 className="text-sm font-semibold leading-none text-slate-950 dark:text-white">
                              {connector.name} 外部来源配置
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              绑定目标：{connector.bindingTarget}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs leading-none font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{connector.enabled ? '已连接' : '已停用'}</span>
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100/90 dark:divide-slate-800/80">
                          <SettingRow
                            title="默认协作方式"
                            description="设为团队协作后，新派单自动进入总指挥与独立审查流程。"
                          >
                            <div
                              role="radiogroup"
                              aria-label={`${connector.name} 协作方式`}
                              className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 dark:bg-slate-950/80 border border-slate-200/85 dark:border-slate-800"
                            >
                              {(
                                [
                                  { id: 'team', label: '团队协作' },
                                  { id: 'single', label: '单成员执行' },
                                ] as const
                              ).map((opt) => {
                                const active = connector.collaborationMode === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    onClick={() => {
                                      const nextConnectors = settings.connectors.map((c) =>
                                        c.id === connector.id
                                          ? { ...c, collaborationMode: opt.id }
                                          : c,
                                      );
                                      onUpdateSettings(
                                        { ...settings, connectors: nextConnectors },
                                        `已更新 ${connector.name} 协作方式`,
                                      );
                                    }}
                                    className={`h-7 px-3 rounded-lg text-xs leading-none font-medium transition-all whitespace-nowrap ${
                                      active
                                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-900/60'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </SettingRow>

                          <SettingRow
                            title="自动接单"
                            description="收到授权账号派单消息时自动创建任务并保留原工单回传位置。"
                          >
                            <SettingsSwitch
                              ariaLabel={`${connector.name} 自动接单`}
                              checked={connector.autoAccept}
                              onChange={(autoAccept) => {
                                const nextConnectors = settings.connectors.map((c) =>
                                  c.id === connector.id ? { ...c, autoAccept } : c,
                                );
                                onUpdateSettings(
                                  { ...settings, connectors: nextConnectors },
                                  `已更新 ${connector.name} 自动接单开关`,
                                );
                              }}
                            />
                          </SettingRow>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {mcpTab === 'policy' && (
                <section className={GLASS_CARD_CLASS}>
                  <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/55 dark:bg-slate-900/50 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                    <h2 className="text-sm font-semibold leading-none text-slate-950 dark:text-white">
                      派单安全与恢复策略
                    </h2>
                  </div>

                  <div className="divide-y divide-slate-100/90 dark:divide-slate-800/80">
                    <SettingRow
                      title="拦截 DSH 原生子代理与原生团队"
                      description="确保总指挥、策划、实施与审查统一走 Superagent 编排与交付验收链路，插件重载时自动恢复限制。"
                    >
                      <SettingsSwitch
                        ariaLabel="拦截原生子代理"
                        checked={settings.blockNativeSubagents}
                        onChange={(blockNativeSubagents) =>
                          onUpdateSettings(
                            { ...settings, blockNativeSubagents },
                            '已更新原生子代理拦截策略',
                          )
                        }
                      />
                    </SettingRow>

                    <SettingRow
                      title="来源重载短暂未注册时等待恢复"
                      description="宿主或插件重载时不把短暂离线误判为撤权；仅在明确撤销授权或变更目录权限时停止团队。"
                    >
                      <SettingsSwitch
                        ariaLabel="临时派发错误自动重试"
                        checked={settings.autoRetryTransient}
                        onChange={(autoRetryTransient) =>
                          onUpdateSettings(
                            { ...settings, autoRetryTransient },
                            '已更新来源恢复策略',
                          )
                        }
                      />
                    </SettingRow>

                    <SettingRow
                      title="默认最大返工轮次"
                      description="达到上限后自动暂停并显示「补充并继续」入口。"
                    >
                      <NumericStepper
                        ariaLabel="默认最大返工轮次"
                        value={settings.maxReworkRounds}
                        min={1}
                        max={6}
                        unit="轮上限"
                        onChange={(maxReworkRounds) =>
                          onUpdateSettings({ ...settings, maxReworkRounds }, '已更新默认返工上限')
                        }
                      />
                    </SettingRow>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {/* SECTION 3: Prompts Editor with Version History & Sticky Save Bar */}
        {section === 'prompts' && selectedPrompt && (
          <div className="grid md:grid-cols-[216px_1fr] gap-5 items-start studio-pop-in">
            <nav
              aria-label="角色提示词列表"
              className={`${GLASS_CARD_CLASS} p-1.5 flex md:flex-col gap-1 overflow-x-auto`}
            >
              {settings.prompts.map((p) => {
                const dirty =
                  promptDrafts[p.id] !== undefined && promptDrafts[p.id] !== p.content;
                const active = p.id === selectedPrompt.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPromptId(p.id);
                      setShowHistory(false);
                    }}
                    className={`px-3 py-2.5 rounded-xl text-left transition-all shrink-0 ${
                      active
                        ? 'bg-blue-50/90 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <div className="text-xs leading-none font-semibold flex items-center justify-between gap-2">
                      <span>{p.roleName}</span>
                      {dirty && (
                        <span className="text-[11px] leading-none font-normal text-amber-600 dark:text-amber-400">
                          未保存
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text mt-1">
                      {p.version}
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className={`${GLASS_CARD_CLASS} flex flex-col`}>
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/55 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold leading-none text-slate-950 dark:text-white">
                    {selectedPrompt.roleName} 提示词
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedPrompt.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs leading-none font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                >
                  <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>历史版本</span>
                  <span className="text-xs leading-none text-slate-400 dark:text-slate-500 numeric-text">
                    {selectedPrompt.history.length}
                  </span>
                </button>
              </div>

              {showHistory ? (
                <div className="p-5 space-y-3 max-h-80 overflow-y-auto studio-scroll">
                  {selectedPrompt.history.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      当前角色暂无历史修订记录。
                    </p>
                  ) : (
                    selectedPrompt.history.map((item) => (
                      <div
                        key={item.version}
                        className="p-3.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs leading-none">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 numeric-text">
                            {item.version} · {item.updatedAt}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setPromptDrafts((prev) => ({
                                ...prev,
                                [selectedPrompt.id]: item.content,
                              }));
                              setShowHistory(false);
                            }}
                            className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                          >
                            载入此版本到草稿
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.note}
                        </p>
                        <pre className="text-xs whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                          {item.content}
                        </pre>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="p-5">
                  <textarea
                    rows={10}
                    aria-label={`${selectedPrompt.roleName}提示词正文`}
                    value={currentPromptDraft}
                    onChange={(e) =>
                      setPromptDrafts((prev) => ({
                        ...prev,
                        [selectedPrompt.id]: e.target.value,
                      }))
                    }
                    className="w-full p-3.5 text-[13px] leading-relaxed rounded-xl bg-slate-50/85 dark:bg-slate-950/75 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all resize-y"
                  />
                </div>
              )}

              {/* Bottom Save Bar */}
              <div className="px-5 py-3 border-t border-slate-200/80 dark:border-slate-800/90 bg-slate-50/60 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs leading-none text-slate-500 dark:text-slate-400 numeric-text">
                  当前生效版本：{selectedPrompt.version} · 更新于 {selectedPrompt.updatedAt}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetPrompt}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs leading-none font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>恢复默认</span>
                  </button>
                  <button
                    type="button"
                    disabled={!promptDirty}
                    onClick={handleSavePrompt}
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl text-xs leading-none font-medium bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs"
                  >
                    <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>保存生效</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
