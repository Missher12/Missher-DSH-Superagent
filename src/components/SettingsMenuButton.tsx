import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  FolderGit2,
  LayoutGrid,
  Moon,
  Plug,
  Settings,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { NavPage } from '../types/superagent';

export interface SettingsMenuButtonProps {
  activePage: NavPage;
  darkMode: boolean;
  attentionCount: number;
  compact?: boolean;
  onNavigate: (page: NavPage) => void;
  onOpenSettingsSection: (section: 'general' | 'mcp' | 'prompts') => void;
  onToggleDarkMode: () => void;
}

export function SettingsMenuButton({
  activePage,
  darkMode,
  attentionCount,
  compact = false,
  onNavigate,
  onOpenSettingsSection,
  onToggleDarkMode,
}: SettingsMenuButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const navigateAndClose = (page: NavPage) => {
    setMenuOpen(false);
    onNavigate(page);
  };

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        data-testid="theme-toggle-btn"
        onClick={onToggleDarkMode}
        aria-label={darkMode ? '切换为浅色主题' : '切换为深色主题'}
        title={darkMode ? '切换为浅色主题' : '切换为深色主题'}
        className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {darkMode ? (
          <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      <div ref={menuContainerRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="打开设置与功能菜单"
          title="设置与视图切换"
          className={`inline-flex items-center gap-1.5 h-8 rounded-lg text-xs leading-none font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            compact ? 'px-2' : 'px-2.5'
          } ${
            menuOpen || activePage !== 'workbench'
              ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-950 dark:text-white'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Settings className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          {!compact && <span>设置</span>}
          {!compact && (
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${
                menuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          )}
        </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="系统设置与视图菜单"
          className="absolute right-0 mt-2 w-60 rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.24)] dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.65)] p-1.5 z-50 studio-pop-in origin-top-right"
        >
          <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            视图与全局统计
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => navigateAndClose('workbench')}
            className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
              activePage === 'workbench'
                ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <LayoutGrid className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              <span>工作台</span>
            </span>
            {activePage === 'workbench' && (
              <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => navigateAndClose('tasks')}
            className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
              activePage === 'tasks'
                ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <BarChart3 className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              <span>任务看板与统计</span>
            </span>
            <span className="inline-flex items-center gap-1.5 leading-none">
              {attentionCount > 0 && (
                <span className="text-xs leading-none font-medium text-amber-700 dark:text-amber-400 numeric-text">
                  {attentionCount} 待处理
                </span>
              )}
              {activePage === 'tasks' && (
                <Check className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              )}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => navigateAndClose('workspaces')}
            className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
              activePage === 'workspaces'
                ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <FolderGit2 className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              <span>工作区管理</span>
            </span>
            {activePage === 'workspaces' && (
              <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            )}
          </button>

          <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

          <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            执行与接入设置
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onOpenSettingsSection('general');
            }}
            className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
              activePage === 'settings'
                ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              <span>执行设置</span>
            </span>
            {activePage === 'settings' && (
              <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onOpenSettingsSection('mcp');
            }}
            className="w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Plug className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              <span>MCP 接入配置</span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => navigateAndClose('help')}
            className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
              activePage === 'help'
                ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              <span>使用帮助</span>
            </span>
            {activePage === 'help' && (
              <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            )}
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
