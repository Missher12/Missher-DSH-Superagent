import { useState } from 'react';
import { BookOpen, Check, Copy, GitFork, Layers, ShieldCheck } from 'lucide-react';

const CHAT_DISPATCH_EXAMPLES = [
  {
    title: '单成员只读分析派单',
    prompt:
      '把这个任务交给 Superagent 后台执行：分析当前项目的登录流程，指出可能的问题，先给结论，不修改文件。',
  },
  {
    title: 'Git 独立并行团队派单',
    prompt:
      '创建 Superagent 团队并行处理：前端重构异常队列表格并严格遵循数字字形规范，后端补齐幂等锁并发测试，最后由独立审查运行测试并汇总交付。',
  },
];

const GLASS_CARD_CLASS =
  'bg-white/86 dark:bg-slate-900/82 backdrop-blur-md rounded-2xl border border-slate-200/85 dark:border-slate-800/90 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.6)]';

export function HelpView() {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <main className="flex-1 studio-page-scroll studio-scroll studio-canvas-bg">
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        <header className={`${GLASS_CARD_CLASS} px-5 py-4 space-y-1`}>
          <h1 className="text-lg font-semibold text-slate-950 dark:text-white tracking-tight">
            使用帮助与协作说明
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            了解 DSH Superagent 团队编排、Git 独立并行 worktree、真实交付验收与聊天派单的标准工作流。
          </p>
        </header>

        {/* 3-Step Workflow Guide */}
        <section className="grid sm:grid-cols-3 gap-4">
          <div className={`${GLASS_CARD_CLASS} p-5 space-y-2.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs leading-none font-semibold text-blue-600 dark:text-blue-400 numeric-text">
                01. 编排与派单
              </span>
              <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/70 dark:border-blue-900 inline-flex items-center justify-center shrink-0">
                <GitFork className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </span>
            </div>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              选择团队模板与执行模式
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              点击侧栏「新建任务」，选择 Git 独立并行或同目录串行。并行模式下每位成员在独立 worktree 开发，不触碰原项目工作树。
            </p>
          </div>

          <div className={`${GLASS_CARD_CLASS} p-5 space-y-2.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs leading-none font-semibold text-emerald-700 dark:text-emerald-400 numeric-text">
                02. 审查与局部返工
              </span>
              <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900 inline-flex items-center justify-center shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </span>
            </div>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              真实命令检验，精准退回缺陷
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              独立审查在汇合工作区实际运行检查命令。若发现问题只退回对应成员返工，保留无关成员已完成工作，避免全量重跑。
            </p>
          </div>

          <div className={`${GLASS_CARD_CLASS} p-5 space-y-2.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs leading-none font-semibold text-slate-700 dark:text-slate-300 numeric-text">
                03. 预览与持续跟进
              </span>
              <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 inline-flex items-center justify-center shrink-0">
                <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </span>
            </div>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              站内预览交付与无缝补充
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              在节点详情底部可直接查看交付摘要与接口校验报告。暂停或完成后可随时补充要求，沿用原团队与权限继续推进。
            </p>
          </div>
        </section>

        {/* Chat Dispatch Examples */}
        <section className={`${GLASS_CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/70 dark:border-blue-900 inline-flex items-center justify-center shrink-0">
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              聊天派单常用示例
            </h2>
          </div>

          <div className="divide-y divide-slate-100/90 dark:divide-slate-800/80">
            {CHAT_DISPATCH_EXAMPLES.map((item, idx) => (
              <div
                key={item.title}
                className="px-5 py-4 hover:bg-slate-50/75 dark:hover:bg-slate-800/35 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100">
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.prompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(idx, item.prompt)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap shrink-0 self-start sm:self-center transition-colors"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>复制示例</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
