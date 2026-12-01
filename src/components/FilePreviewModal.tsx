import { useEffect, useState } from 'react';
import { Check, Copy, FileCode2, X } from 'lucide-react';
import type { DeliverableFile } from '../types/superagent';

interface FilePreviewModalProps {
  file: DeliverableFile | null;
  onClose: () => void;
}

export function FilePreviewModal({ file, onClose }: FilePreviewModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!file) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [file, onClose]);

  if (!file) return null;

  const lines = file.content.split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted sandboxes
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`预览交付文件 ${file.path}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-studio-overlay"
    >
      <div className="w-full max-w-3xl max-h-[82vh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.32)] flex flex-col overflow-hidden studio-pop-in">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 inline-flex items-center justify-center shrink-0">
              <FileCode2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                {file.path}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 numeric-text">
                交付成员：{file.memberName} · 更新于 {file.updatedAt} · +{file.linesAdded} / -{file.linesRemoved} 行
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制内容</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭文件预览"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Line-Numbered Code Preview */}
        <div className="flex-1 overflow-auto studio-scroll bg-slate-50/80 dark:bg-slate-950 py-3">
          <table className="w-full border-collapse text-xs leading-6">
            <tbody>
              {lines.map((line, idx) => (
                <tr
                  key={idx}
                  className="hover:bg-slate-100/80 dark:hover:bg-slate-900/60"
                >
                  <td className="select-none text-right pr-4 pl-4 text-[11px] text-slate-400 dark:text-slate-600 numeric-text w-12 align-top">
                    {idx + 1}
                  </td>
                  <td className="pr-5 code-block text-slate-800 dark:text-slate-200 whitespace-pre">
                    {line || ' '}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-3">
          <span className="numeric-text">共 {lines.length} 行 · 按 Esc 退出预览</span>
          <span>语言：{file.language}</span>
        </div>
      </div>
    </div>
  );
}
