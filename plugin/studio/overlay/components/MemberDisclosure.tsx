import { useId, type ReactNode } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'

interface Props {
  title: string
  icon: LucideIcon
  badge?: string
  summary: string
  open: boolean
  onToggle: () => void
  endAction?: ReactNode
  children: ReactNode
  testId?: string
}

export function MemberDisclosure({ title, icon: Icon, badge, summary, open, onToggle, endAction, children, testId }: Props) {
  const panelId = useId()
  return (
    <section aria-label={title} data-testid={testId}
      className="mx-4 mb-2 shrink-0 overflow-hidden rounded-2xl border border-slate-200/85 bg-white/86 shadow-[0_6px_22px_-12px_rgba(15,23,42,0.14)] dark:border-slate-800 dark:bg-slate-900/75">
      <div className="relative flex min-h-8 w-full items-center gap-2 bg-gradient-to-r from-blue-50/85 via-sky-50/70 to-cyan-50/65 px-3 dark:from-blue-950/45 dark:via-sky-950/35 dark:to-cyan-950/30">
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle}
          aria-label={`${open ? '收起' : '展开'}${title}`}
          className="sa-disclosure-toggle inline-flex shrink-0 items-center gap-1.5 text-xs leading-none font-semibold text-slate-900 dark:text-slate-100">
          <Icon className="size-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          {title}
        </button>
        {badge && <span title={badge} className="max-w-[35%] shrink-0 truncate rounded-md bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 px-2 py-0.5 text-[11px] leading-none font-medium text-white">
          {badge}
        </span>}
        <span title={summary} className="min-w-0 flex-1 truncate text-[11px] leading-none text-slate-500 dark:text-slate-400">
          {summary}
        </span>
        <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1 text-[11px] leading-none font-medium text-slate-500 dark:text-slate-400">
          {open ? '收起' : '展开'}
          <ChevronDown className={`size-3 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </span>
        {endAction}
      </div>
      <div id={panelId} hidden={!open} className="border-t border-slate-200/75 dark:border-slate-800/80">
        {open && children}
      </div>
    </section>
  )
}
