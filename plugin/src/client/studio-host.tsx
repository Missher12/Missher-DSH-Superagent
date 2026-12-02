import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { MemberChat } from './provider.tsx'
import { occupancy } from './member-pressure.tsx'

type Placement = { id: string; name: string; left: number; top: number; width: number; height: number }

// Geometry changes during the drawer animation; the retained conversation stays the same.
const Conversation = memo(function Conversation({ id, name, render }: {
  id: string; name: string; render(id: string): ReactNode
}) {
  return <MemberChat.Provider value={{ name }}>{render(id)}</MemberChat.Provider>
})

export function StudioHost({
  sessions,
  renderSession,
  management,
}: {
  sessions: ISessions
  renderSession(id: string): ReactNode
  management: ReactNode
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [slot, setSlot] = useState<Placement | null>(null)
  const [manage, setManage] = useState(false)
  useEffect(() => {
    let watched: SessionId[] = [],
      last = ''
    const send = () => {
      const snapshot = sessions.list.getSnapshot().projectionsBySession
      const pressures = Object.fromEntries(
        watched.map((id) => [id, occupancy(snapshot?.[id]?.values.contextPressure)]),
      )
      const models = Object.fromEntries(watched.map(id => [id, snapshot?.[id]?.values.modelSelection]))
      const json = JSON.stringify([pressures, models])
      if (json !== last) {
        last = json
        frame.current?.contentWindow?.postMessage({ type: 'sa.pressures', pressures, models }, location.origin)
      }
    }
    const refresh = () => {
      for (const id of watched) void sessions.refreshProjections?.(id).catch(() => {})
    }
    const receive = (e: MessageEvent) => {
      if (!frame.current || e.origin !== location.origin || e.source !== frame.current.contentWindow) return
      if (e.data?.type === 'sa.slot') {
        const p = e.data.slot
        if (
          !p ||
          (typeof p.id === 'string' && ['left', 'top', 'width', 'height'].every((k) => Number.isFinite(p[k])))
        )
          setSlot(p || null)
      }
      if (e.data?.type === 'sa.manage') setManage(true)
      if (e.data?.type === 'sa.watch' && Array.isArray(e.data.ids)) {
        watched = e.data.ids.filter((v: unknown) => typeof v === 'string').slice(0, 16)
        last = ''
        send()
        refresh()
      }
    }
    const timer = setInterval(refresh, 10000),
      unsub = sessions.list.subscribe(send)
    window.addEventListener('message', receive)
    return () => {
      clearInterval(timer)
      unsub()
      window.removeEventListener('message', receive)
    }
  }, [sessions])
  return (
    <div
      style={{
        position: 'relative',
        flex: '1 1 auto',
        height: '100%',
        width: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <iframe
        ref={frame}
        title="SuperAgent Studio"
        src="/orchestrator/studio/"
        style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
        onLoad={() => setSlot(null)}
      />
      {slot && !manage && (
        <div
          style={{
            position: 'absolute',
            left: slot.left,
            top: slot.top,
            width: slot.width,
            height: slot.height,
            overflow: 'hidden',
            background: 'var(--dsw-bg, Canvas)',
          }}
        >
          <style>
            {
              '.dt-native-transcript{height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden}.dt-native-transcript>div{min-height:0;flex:1}'
            }
          </style>
          <Conversation id={slot.id} name={slot.name} render={renderSession} />
        </div>
      )}
      {manage && (
        <section
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--dsw-bg, Canvas)',
          }}
        >
          <button type="button" onClick={() => setManage(false)}>
            返回 SuperAgent Studio
          </button>
          {management}
        </section>
      )}
    </div>
  )
}
