import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileCode2,
  Folder,
  FolderGit2,
  FolderOpen,
  GitBranch,
  GitFork,
  Layers,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { TeamProject, WorkspaceItem } from '../types/superagent';
import {
  canRemoveWorkspace,
  deriveWorkspaceBranchStatus,
  filterWorkspaces,
  type WorkspaceBranchState,
} from '../utils/filters';

interface WorkspacesViewProps {
  workspaces: WorkspaceItem[];
  teams: TeamProject[];
  initialAdding?: boolean;
  onAddWorkspace: (title: string, directory: string, isGitRepo: boolean) => void;
  onRemoveWorkspace: (workspaceId: string) => void;
  onDispatchToWorkspace: (workspaceId: string) => void;
}

type WorkspaceTypeFilter = 'all' | 'git' | 'local';

const GLASS_CARD_CLASS =
  'bg-white/86 dark:bg-slate-900/82 backdrop-blur-md rounded-2xl border border-slate-200/85 dark:border-slate-800/90 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.6)]';

const INPUT_BASE_CLASS =
  'h-9 px-3 text-xs rounded-xl bg-slate-50/85 dark:bg-slate-950/75 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all';

function GitBranchStatusLight({
  state,
  label,
  pulse,
}: {
  state: WorkspaceBranchState;
  label: string;
  pulse: boolean;
}) {
  const palette: Record<
    WorkspaceBranchState,
    { dot: string; halo: string; text: string }
  > = {
    active: {
      dot: 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.65)]',
      halo: 'bg-blue-400/55',
      text: 'text-blue-600 dark:text-blue-400',
    },
    attention: {
      dot: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.65)]',
      halo: 'bg-amber-400/55',
      text: 'text-amber-700 dark:text-amber-400',
    },
    clean: {
      dot: 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]',
      halo: 'bg-emerald-400/40',
      text: 'text-emerald-700 dark:text-emerald-400',
    },
    local: {
      dot: 'bg-slate-400 dark:bg-slate-500',
      halo: 'bg-slate-400/30',
      text: 'text-slate-500 dark:text-slate-400',
    },
  };

  const style = palette[state];

  return (
    <span
      data-testid="git-status-indicator"
      data-branch-state={state}
      className={`inline-flex items-center gap-1.5 text-[11px] leading-none font-medium shrink-0 ${style.text}`}
    >
      <span className="relative flex h-2.5 w-2.5 items-center justify-center shrink-0">
        {pulse && (
          <span
            aria-hidden="true"
            className={`absolute inline-flex h-full w-full rounded-full animate-ping ${style.halo}`}
          />
        )}
        <span
          aria-hidden="true"
          className={`relative inline-flex h-2 w-2 rounded-full ${style.dot}`}
        />
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}

export function WorkspacesView({
  workspaces,
  teams,
  initialAdding = false,
  onAddWorkspace,
  onRemoveWorkspace,
  onDispatchToWorkspace,
}: WorkspacesViewProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<WorkspaceTypeFilter>('all');
  const [adding, setAdding] = useState(initialAdding);
  const [newTitle, setNewTitle] = useState('');
  const [newDir, setNewDir] = useState('');
  const [newIsGit, setNewIsGit] = useState(true);
  const [addError, setAddError] = useState<string | null>(null);
  const [inspectPath, setInspectPath] = useState<WorkspaceItem | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<WorkspaceItem | null>(null);

  useEffect(() => {
    if (!adding && !inspectPath && !confirmRemove) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAdding(false);
        setInspectPath(null);
        setConfirmRemove(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [adding, inspectPath, confirmRemove]);

  const statusById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof deriveWorkspaceBranchStatus>>();
    for (const ws of workspaces) {
      map.set(ws.id, deriveWorkspaceBranchStatus(ws, teams));
    }
    return map;
  }, [workspaces, teams]);

  const stats = useMemo(() => {
    const gitCount = workspaces.filter((w) => w.isGitRepo).length;
    const localCount = workspaces.length - gitCount;
    let activeSync = 0;
    let attention = 0;
    let clean = 0;
    for (const ws of workspaces) {
      const s = statusById.get(ws.id);
      if (!s) continue;
      if (s.state === 'active') activeSync += 1;
      else if (s.state === 'attention') attention += 1;
      else if (s.state === 'clean') clean += 1;
    }
    return { total: workspaces.length, gitCount, localCount, activeSync, attention, clean };
  }, [workspaces, statusById]);

  const filtered = useMemo(() => {
    const byQuery = filterWorkspaces(workspaces, query);
    if (typeFilter === 'git') return byQuery.filter((w) => w.isGitRepo);
    if (typeFilter === 'local') return byQuery.filter((w) => !w.isGitRepo);
    return byQuery;
  }, [workspaces, query, typeFilter]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dir = newDir.trim();
    if (!dir) {
      setAddError('请填写真实的项目目录路径。');
      return;
    }
    const inferredTitle =
      newTitle.trim() || dir.split('/').filter(Boolean).pop() || '未命名工作区';
    onAddWorkspace(inferredTitle, dir, newIsGit);
    setNewTitle('');
    setNewDir('');
    setAddError(null);
    setAdding(false);
  };

  const handleCopyPath = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <main className="flex-1 studio-page-scroll studio-scroll studio-canvas-bg">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {/* Frosted Header Card Matching SettingsView & Main Workbench */}
        <header className={`${GLASS_CARD_CLASS} px-5 py-4 space-y-3.5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="text-lg font-semibold text-slate-950 dark:text-white tracking-tight">
                  工作空间卡册
                </h1>
                <span className="text-xs leading-none text-slate-400 dark:text-slate-500 numeric-text">
                  共 {stats.total} 个工作区 · 同步 {stats.activeSync} · 待介入 {stats.attention} · 洁净 {stats.clean}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                实时监控各项目目录与 Git 分支工作树状态，点击卡片可直接向对应仓库派发协作任务。
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setAdding(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs leading-none font-medium bg-blue-600 text-white hover:bg-blue-700 shadow-xs transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>添加工作区</span>
            </button>
          </div>

          {/* Integrated Search + Type Filter Bar + Live Status Legend */}
          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="按名称、分支或目录路径搜索工作空间..."
                aria-label="搜索工作区"
                className={`${INPUT_BASE_CLASS} w-full pl-9 pr-3`}
              />
            </div>

            <div
              role="tablist"
              aria-label="按工作区类型筛选"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 self-start sm:self-auto shrink-0"
            >
              {(
                [
                  { id: 'all', label: '全部', count: stats.total },
                  { id: 'git', label: 'Git 仓库', count: stats.gitCount },
                  { id: 'local', label: '本地目录', count: stats.localCount },
                ] as const
              ).map((tab) => {
                const active = typeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTypeFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs leading-none font-medium transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-white/60 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="numeric-text text-xs leading-none font-normal text-slate-400 dark:text-slate-500">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Card-Based Workspace Gallery ("工作空间卡册") */}
        {filtered.length === 0 ? (
          <div className={`${GLASS_CARD_CLASS} p-12 text-center space-y-2.5`}>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              没有匹配的工作空间卡片
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              可调整搜索关键词或切换筛选标签，或点击右上角「添加工作区」登记新的本地目录。
            </p>
          </div>
        ) : (
          <section
            aria-label="工作空间卡册"
            data-testid="workspace-card-gallery"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {filtered.map((ws) => {
              const removeCheck = canRemoveWorkspace(ws, teams);
              const branchStatus =
                statusById.get(ws.id) ?? deriveWorkspaceBranchStatus(ws, teams);

              const cardRingClass =
                branchStatus.state === 'active'
                  ? 'border-blue-300/85 dark:border-blue-700/80 shadow-[0_10px_30px_-14px_rgba(37,99,235,0.22)] hover:border-blue-500/90'
                  : branchStatus.state === 'attention'
                    ? 'border-amber-300/85 dark:border-amber-700/80 shadow-[0_10px_30px_-14px_rgba(245,158,11,0.18)] hover:border-amber-500/90'
                    : 'border-slate-200/85 dark:border-slate-800/90 hover:border-blue-400/75 dark:hover:border-blue-600/75';

              const iconTileClass = ws.isRootTaskDir
                ? 'bg-emerald-50/90 dark:bg-emerald-950/55 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-900/70'
                : branchStatus.state === 'active'
                  ? 'bg-blue-50/90 dark:bg-blue-950/55 text-blue-600 dark:text-blue-400 border-blue-200/80 dark:border-blue-900/70'
                  : branchStatus.state === 'attention'
                    ? 'bg-amber-50/90 dark:bg-amber-950/55 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-900/70'
                    : ws.isGitRepo
                      ? 'bg-slate-100/90 dark:bg-slate-800/85 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/80'
                      : 'bg-slate-100/90 dark:bg-slate-800/85 text-slate-500 dark:text-slate-400 border-slate-200/80 dark:border-slate-700/80';

              return (
                <article
                  key={ws.id}
                  data-testid="workspace-card"
                  className={`group relative flex flex-col bg-white/88 dark:bg-slate-900/84 backdrop-blur-md rounded-2xl border p-4 gap-3.5 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.6)] hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-14px_rgba(37,99,235,0.16)] transition-all duration-200 ${cardRingClass}`}
                >
                  {/* Card Top: Role Icon + Name + Live Git Status Indicator Light */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${iconTileClass}`}
                      >
                        {ws.isGitRepo ? (
                          <FolderGit2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Folder className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2
                          title={ws.title}
                          className="text-sm font-semibold text-slate-950 dark:text-white leading-snug truncate"
                        >
                          {ws.title}
                        </h2>
                        <div className="text-[11px] leading-none text-slate-400 dark:text-slate-500 mt-1 truncate">
                          {ws.isRootTaskDir
                            ? '受管默认根工作区'
                            : ws.isGitRepo
                              ? 'Git 仓库工作空间'
                              : '本地项目目录'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-0.5 shrink-0">
                      <GitBranchStatusLight
                        state={branchStatus.state}
                        label={branchStatus.label}
                        pulse={branchStatus.pulse}
                      />
                    </div>
                  </div>

                  {/* Frosted Branch Telemetry & Path Block */}
                  <div className="rounded-xl bg-slate-50/85 dark:bg-slate-950/65 border border-slate-200/75 dark:border-slate-800/80 px-3 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs leading-none font-medium text-slate-800 dark:text-slate-200 min-w-0">
                        <GitBranch
                          className={`w-3.5 h-3.5 shrink-0 ${
                            branchStatus.state === 'active'
                              ? 'text-blue-600 dark:text-blue-400'
                              : branchStatus.state === 'attention'
                                ? 'text-amber-600 dark:text-amber-400'
                                : branchStatus.state === 'clean'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{branchStatus.branchLabel}</span>
                      </span>

                      {branchStatus.activeWorktrees.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] leading-none font-medium text-blue-600 dark:text-blue-400 numeric-text shrink-0">
                          <GitFork className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{branchStatus.activeWorktrees.length} 工作树</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 truncate">
                      {branchStatus.detail}
                    </p>

                    <button
                      type="button"
                      onClick={() => setInspectPath(ws)}
                      title={`点击查看或复制完整路径：${ws.directory}`}
                      className="w-full pt-1.5 border-t border-slate-200/70 dark:border-slate-800/70 flex items-center gap-1.5 text-[11px] leading-none text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-left transition-colors"
                    >
                      <FolderOpen className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="truncate">{ws.directory}</span>
                    </button>
                  </div>

                  {/* Clean Metadata Readout (Zero-Pill, Unified Icon/Text/Number Scale) */}
                  <div className="flex items-center justify-between gap-2 text-xs leading-none text-slate-500 dark:text-slate-400 px-0.5">
                    <div className="flex items-center gap-2 min-w-0 numeric-text">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span>任务 {branchStatus.totalTasks}</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span>交付 {branchStatus.deliverablesCount}</span>
                      </span>
                    </div>
                    <span className="text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text shrink-0">
                      {ws.lastUsedAt}
                    </span>
                  </div>

                  {/* Pinned Footer Actions */}
                  <div className="mt-auto pt-3 border-t border-slate-100/90 dark:border-slate-800/80 flex items-center gap-2">
                    {!ws.isRootTaskDir ? (
                      <button
                        type="button"
                        onClick={() => onDispatchToWorkspace(ws.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-slate-50/90 dark:bg-slate-950/75 border border-slate-200/90 dark:border-slate-700/80 hover:bg-blue-600 hover:border-blue-600 hover:text-white dark:hover:bg-blue-600 dark:hover:border-blue-600 dark:hover:text-white transition-all whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>派发任务</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setInspectPath(ws)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-slate-50/90 dark:bg-slate-950/75 border border-slate-200/90 dark:border-slate-700/80 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>查看目录路径</span>
                      </button>
                    )}

                    {!ws.isRootTaskDir && (
                      <button
                        type="button"
                        onClick={() => setInspectPath(ws)}
                        title={`查看完整路径：${ws.directory}`}
                        aria-label={`查看工作区 ${ws.title} 完整路径`}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-blue-50/80 dark:hover:bg-blue-950/40 border border-transparent hover:border-blue-200/70 dark:hover:border-blue-900/60 transition-colors shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!removeCheck.allowed}
                      title={removeCheck.reason ?? `移除工作区 ${ws.title}`}
                      aria-label={`移除工作区 ${ws.title}`}
                      onClick={() => setConfirmRemove(ws)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50/90 dark:hover:bg-red-950/40 disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>

      {/* Add Workspace Modal */}
      {adding && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="添加工作区"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdding(false);
          }}
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-studio-overlay"
        >
          <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] studio-pop-in overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                添加已有项目目录
              </h2>
              <button
                type="button"
                onClick={() => setAdding(false)}
                aria-label="关闭添加工作区窗口"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4">
              {addError && (
                <div role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {addError}
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  工作区名称（留空则自动使用目录名）
                </span>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="例如：billing-service"
                  className={`${INPUT_BASE_CLASS} w-full`}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  项目目录路径 <span className="text-red-500">*</span>
                </span>
                <input
                  type="text"
                  value={newDir}
                  onChange={(e) => setNewDir(e.target.value)}
                  placeholder="/Users/missher/Projects/billing-service"
                  className={`${INPUT_BASE_CLASS} w-full`}
                />
              </label>

              <div className="pt-1 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  已初始化 Git 仓库（支持独立并行 worktree）
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={newIsGit}
                  aria-label="已初始化 Git 仓库"
                  onClick={() => setNewIsGit((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-all duration-200 ${
                    newIsGit
                      ? 'bg-blue-600 border-blue-600 hover:bg-blue-700'
                      : 'bg-slate-200/90 dark:bg-slate-800 border-slate-300/80 dark:border-slate-700 hover:bg-slate-300/80'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-[18px] w-[18px] rounded-full bg-white shadow-xs transition-transform duration-200 ${
                      newIsGit ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="h-8 px-3.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 shadow-xs transition-colors"
                >
                  添加工作区
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Path Inspector Modal */}
      {inspectPath && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="查看完整工作区路径"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectPath(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-studio-overlay"
        >
          <div className="w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-5 space-y-4 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] studio-pop-in">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                完整目录路径 · {inspectPath.title}
              </h2>
              <button
                type="button"
                onClick={() => setInspectPath(null)}
                aria-label="关闭路径窗口"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 break-all">
              {inspectPath.directory}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleCopyPath(inspectPath.directory)}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl text-xs leading-none font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                {copiedPath ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                <span>{copiedPath ? '已复制' : '复制路径'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Remove Workspace */}
      {confirmRemove && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认移除工作区"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmRemove(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-studio-overlay"
        >
          <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-5 space-y-4 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] studio-pop-in">
            <h2 className="text-[15px] font-semibold text-slate-950 dark:text-white">
              移除工作区「{confirmRemove.title}」？
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              仅注销工作区登记，磁盘目录与历史任务记录保持不变，后续可随时重新添加。
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemove(null)}
                className="h-8 px-3.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemoveWorkspace(confirmRemove.id);
                  setConfirmRemove(null);
                }}
                className="h-8 px-3.5 rounded-xl text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                确认移除
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
