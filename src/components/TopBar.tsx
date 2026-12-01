import { ArrowLeft, Plus } from 'lucide-react';
import type { NavPage } from '../types/superagent';
import { SettingsMenuButton } from './SettingsMenuButton';

interface TopBarProps {
  activePage: NavPage;
  darkMode: boolean;
  attentionCount: number;
  onNavigate: (page: NavPage) => void;
  onOpenSettingsSection: (section: 'general' | 'mcp' | 'prompts') => void;
  onToggleDarkMode: () => void;
  onNewTask: () => void;
}

const PAGE_TITLES: Record<NavPage, string> = {
  workbench: '工作台',
  tasks: '任务看板与统计',
  workspaces: '工作区管理',
  settings: '执行设置',
  help: '使用帮助',
};

/**
 * Slim sub-page navigation header (shown only on non-workbench pages;
 * no brand wordmark chrome — workbench runs full-bleed 3-column layout).
 */
export function TopBar({
  activePage,
  darkMode,
  attentionCount,
  onNavigate,
  onOpenSettingsSection,
  onToggleDarkMode,
  onNewTask,
}: TopBarProps) {
  if (activePage === 'workbench') return null;

  return (
    <header className="h-12 shrink-0 px-4 lg:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-4 z-20">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('workbench')}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 -ml-1.5 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>返回工作台</span>
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 leading-none">
          /
        </span>
        <span className="text-xs leading-none font-semibold text-slate-900 dark:text-slate-100 truncate">
          {PAGE_TITLES[activePage]}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onNewTask}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs leading-none font-medium bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 transition-colors whitespace-nowrap shrink-0 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>新建任务</span>
        </button>

        <SettingsMenuButton
          activePage={activePage}
          darkMode={darkMode}
          attentionCount={attentionCount}
          onNavigate={onNavigate}
          onOpenSettingsSection={onOpenSettingsSection}
          onToggleDarkMode={onToggleDarkMode}
        />
      </div>
    </header>
  );
}
