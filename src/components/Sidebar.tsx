import { useState } from 'react';
import {
  FolderGit2,
  Moon,
  PanelLeftClose,
  Search,
  Sun,
  User,
  Users,
} from 'lucide-react';
import type { TeamProject } from '../types/superagent';
import { getTeamCompletionCounts } from '../utils/filters';
import { PhaseStatusText } from './StatusLabel';

interface SidebarProps {
  teams: TeamProject[];
  selectedTeamId: string;
  onSelectTeam: (id: string) => void;
  onCloseSidebar: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function Sidebar({
  teams,
  selectedTeamId,
  onSelectTeam,
  onCloseSidebar,
  darkMode,
  onToggleDarkMode,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? teams.filter((t) =>
        `${t.name} ${t.workspaceName} ${t.code}`.toLowerCase().includes(normalized),
      )
    : teams;

  const teamItems = filtered.filter((t) => t.kind === 'team');
  const singleItems = filtered.filter((t) => t.kind === 'single');

  return (
    <aside
      aria-label="项目与团队列表"
      className="w-[272px] shrink-0 h-full bg-slate-50/80 dark:bg-slate-900/95 border-r border-slate-200 dark:border-slate-800 flex flex-col"
    >
      {/* Sidebar Header & Search */}
      <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            受管任务与团队
          </span>
          <button
            type="button"
            onClick={onCloseSidebar}
            aria-label="收起项目侧栏"
            title="收起项目侧栏"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索团队或工作区..."
            aria-label="搜索团队或工作区"
            className="w-full h-8 pl-8 pr-3 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>
      </div>

      {/* Scrollable Task List */}
      <div className="flex-1 overflow-y-auto studio-scroll p-2.5 space-y-5">
        {/* Multi-Agent Teams */}
        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">团队协作</span>
            <span className="numeric-text">{teamItems.length}</span>
          </div>
          {teamItems.length === 0 ? (
            <p className="px-2 py-2 text-xs text-slate-400 dark:text-slate-500">
              无匹配团队任务
            </p>
          ) : (
            <ul className="space-y-1">
              {teamItems.map((team) => {
                const selected = team.id === selectedTeamId;
                const counts = getTeamCompletionCounts(team);
                return (
                  <li key={team.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTeam(team.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={`w-full text-left px-2.5 py-2.5 rounded-lg transition-colors ${
                        selected
                          ? 'bg-white dark:bg-slate-800/90 text-slate-950 dark:text-white ring-1 ring-slate-200 dark:ring-slate-700'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-medium leading-snug line-clamp-2">
                          {team.name}
                        </span>
                        <Users
                          className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                            selected
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                      </div>

                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        <FolderGit2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{team.workspaceName}</span>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <PhaseStatusText phase={team.phase} />
                        <span className="text-xs text-slate-500 dark:text-slate-400 numeric-text shrink-0">
                          {counts.done}/{counts.total} · {team.updatedAt}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Single-Member Tasks */}
        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">单成员后台</span>
            <span className="numeric-text">{singleItems.length}</span>
          </div>
          {singleItems.length === 0 ? (
            <p className="px-2 py-2 text-xs text-slate-400 dark:text-slate-500">
              无匹配单成员任务
            </p>
          ) : (
            <ul className="space-y-1">
              {singleItems.map((task) => {
                const selected = task.id === selectedTeamId;
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTeam(task.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={`w-full text-left px-2.5 py-2.5 rounded-lg transition-colors ${
                        selected
                          ? 'bg-white dark:bg-slate-800/90 text-slate-950 dark:text-white ring-1 ring-slate-200 dark:ring-slate-700'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-medium leading-snug line-clamp-2">
                          {task.name}
                        </span>
                        <User
                          className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                            selected
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <PhaseStatusText phase={task.phase} />
                        <span className="text-xs text-slate-500 dark:text-slate-400 numeric-text shrink-0">
                          {task.updatedAt}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Clean Footer Utility: Theme Switcher */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="truncate">本地调度目录已就绪</span>
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? '切换为浅色主题' : '切换为深色主题'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          {darkMode ? (
            <>
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>浅色</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>深色</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
