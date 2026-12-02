// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import { StudioHost } from '../src/client/studio-host.tsx'

it('moves and resizes the native conversation without rendering it again, and changes the session on selection', async () => {
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  const render = vi.fn((id: string) => <div data-session={id} />)
  const sessions = { list: { subscribe: () => () => {} } } as unknown as ISessions
  try {
    await act(async () => root.render(<StudioHost sessions={sessions} renderSession={render} management={null} />))
    const source = container.querySelector('iframe')!.contentWindow
    async function place(id: string, top: number, height: number) {
      await act(async () => {
        window.dispatchEvent(new MessageEvent('message', { source, origin: location.origin, data: {
          type: 'sa.slot', slot: { id, name: id, left: 0, top, width: 500, height },
        } }))
      })
    }
    await place('review', 20, 600)
    await place('review', 32, 550)
    const seat = container.querySelector<HTMLElement>('[data-session="review"]')?.parentElement
    expect(seat?.style.top).toBe('32px')
    expect(seat?.style.height).toBe('550px')
    expect(render.mock.calls).toEqual([['review']])
    await place('lead', 32, 550)
    expect(container.querySelector('[data-session="lead"]')).toBeTruthy()
    expect(render.mock.calls).toEqual([['review'], ['lead']])
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
