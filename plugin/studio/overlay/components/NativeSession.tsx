import { useLayoutEffect, useRef } from 'react'
import type { TeamMember } from '../types/superagent'
import { MemberSessionPlaceholder } from './MemberSessionPlaceholder'
export function NativeSession({ member }: { member: TeamMember }) {
  const anchor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!member.sessionId) return
    let raf = 0,
      previous = ''
    const post = (slot: object | null) => parent.postMessage({ type: 'sa.slot', slot }, location.origin)
    const measure = () => {
      const r = anchor.current?.getBoundingClientRect()
      const visible = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === anchor.current
      const slot = visible
        ? { id: member.sessionId, name: member.name, left: r.x, top: r.y, width: r.width, height: r.height }
        : null
      const key = JSON.stringify(slot)
      if (key !== previous) {
        previous = key
        post(slot)
      }
      raf = requestAnimationFrame(measure)
    }
    measure()
    return () => {
      cancelAnimationFrame(raf)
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
