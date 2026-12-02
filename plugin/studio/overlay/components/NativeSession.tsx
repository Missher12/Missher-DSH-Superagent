import { useLayoutEffect, useRef } from 'react'
import type { TeamMember } from '../types/superagent'
import { MemberSessionPlaceholder } from './MemberSessionPlaceholder'
export function NativeSession({ member }: { member: TeamMember }) {
  const anchor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = anchor.current
    if (!member.sessionId || !node) return
    const ancestors: Element[] = []
    for (let el: Element | null = node; el; el = el.parentElement) ancestors.push(el)
    let frame = 0
    let previous = ''
    const post = (slot: object | null) => parent.postMessage({ type: 'sa.slot', slot }, location.origin)
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    function measure() {
      frame = 0
      if (document.hidden) return
      const r = node!.getBoundingClientRect()
      const visible = r.width > 0 && r.height > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === node
      const slot = visible ? { id: member.sessionId, name: member.name, left: r.x, top: r.y, width: r.width, height: r.height } : null
      const key = JSON.stringify(slot)
      if (previous !== key) {
        previous = key
        post(slot)
      }
      // ResizeObserver does not report the transforms used by the drawer's entrance.
      if (ancestors.some(el => el.getAnimations().some(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity))) schedule()
    }
    const onMotion = (event: Event) => {
      if (event.target instanceof Element && ancestors.includes(event.target)) schedule()
    }
    const size = new ResizeObserver(schedule)
    size.observe(node)
    // Dialogs and previews can cover the native seat without resizing it.
    const layers = new MutationObserver(schedule)
    for (const el of ancestors) layers.observe(el, { childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
    window.addEventListener('resize', schedule)
    document.addEventListener('scroll', schedule, true)
    document.addEventListener('visibilitychange', schedule)
    document.addEventListener('animationstart', onMotion, true)
    document.addEventListener('transitionrun', onMotion, true)
    measure()
    return () => {
      size.disconnect()
      layers.disconnect()
      window.removeEventListener('resize', schedule)
      document.removeEventListener('scroll', schedule, true)
      document.removeEventListener('visibilitychange', schedule)
      document.removeEventListener('animationstart', onMotion, true)
      document.removeEventListener('transitionrun', onMotion, true)
      cancelAnimationFrame(frame)
      post(null)
    }
  }, [member.sessionId, member.name])
  return (
    <div
      ref={anchor}
      className="flex-1 min-h-0 overflow-hidden text-slate-800 dark:text-slate-200"
      data-dsh-member={member.id}
    >
      {!member.sessionId && <MemberSessionPlaceholder name={member.name} detail="等待 DSH 建立会话" />}
    </div>
  )
}
