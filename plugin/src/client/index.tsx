/** Browser plugin entry point registering the sidebar icon, main management panel, and Plugin Manager config view. */
import { useCallback, useContext, useEffect, useLayoutEffect, useId, useRef, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type { ConversationSessionHeaderInjected, ConversationSessionHeaderSlotProps, ConversationStore, ConversationStoreState, ViewTab } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PropsRenderSlots, PropsRenderFactories, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { openKnownSession, retainKnownSession, pickWorkspaceDirectory, SessionNavigationError } from '../navigation.ts'
import { SegmentedTabs } from './controls.tsx'
import { MemberChat, type MemberChatRequest } from './provider.tsx'
import { installMemberFrame } from './member-frame.tsx'
import { MemberPressure } from './member-pressure.tsx'
import { MemberSessionPlaceholder } from '../../studio/overlay/components/MemberSessionPlaceholder.tsx'
import { StudioHost } from './studio-host.tsx'
import { App } from './app.tsx'
import { PluginConfig, usePageForm } from './deployment.tsx'
import { en, zh } from './locales.ts'
import type { T } from './text.ts'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap { superagent: unknown }
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'superagent.session': { kind: 'single'; scope: 'session' }
  }
}
type ConversationSeat = PropsRenderSlots<'superagent.session'>
type NativeNavigation = Pick<ConversationSessionHeaderSlotProps, 'useConversationViews' | 'useStore' | 'selectView'> & { t: T }

/** The native header owns its view roster, developer-tools visibility and per-session selection.
 * The host's default body follows the same store, including focus requests from tool calls. */
function NativeConversation({ useConversationViews, useStore, selectView, renderFactorySlot, renderSlot, t }: NativeNavigation & PropsRenderFactories & PropsRenderSlots<'superagent.member.frame'>) {
  const panel = useId()
  const tabs = useConversationViews((items: readonly ViewTab[]) => items) as readonly ViewTab[], preferred = useStore((state: ConversationStoreState) => state.view)
  const selected = tabs.find(tab => tab.id === preferred) ?? tabs.find(tab => tab.id === 'chat')
  const member = useContext(MemberChat), request = member?.request, handled = useRef<MemberChatRequest>()
  useLayoutEffect(() => {
    if (!request || handled.current === request || !tabs.some(tab => tab.id === 'chat')) return
    handled.current = request
    if (preferred !== 'chat') selectView('chat')
  }, [request, tabs, preferred, selectView])
  if (member) return renderSlot('superagent.member.frame', {}, { fallback: renderFactorySlot('conversation.content', { variant: 'embedded', phase: 'active', hero: false }) })
  const navigation = tabs.length > 1 && <SegmentedTabs className="dt-host-view-tabs" label={t('workbenchConversation')} value={selected?.id ?? ''}
    items={tabs.map(tab => ({ value: tab.id, label: tab.label, id: `${panel}-${tab.id}`, panelId: panel }))} onChange={selectView} />
  return <>{navigation}
    <div className="dt-host-view-body" id={panel} role="tabpanel" aria-labelledby={tabs.length > 1 && selected ? `${panel}-${selected.id}` : undefined} aria-label={tabs.length > 1 ? undefined : t('workbenchConversation')}>
      {renderFactorySlot('conversation.content', { variant: 'embedded', phase: 'active', hero: false })}</div></>
}

/** Own a native Session reference only while this embedded transcript is mounted. Native input is adopted by the durable task intake. */
function EmbeddedSession({ ctx, id, seat, t }: { ctx: ClientContext; id: string; seat: ConversationSeat; t: T }) {
  const member = useContext(MemberChat)
  const [reference, setReference] = useState<SessionReference>()
  const [error, setError] = useState<Error>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let retained: SessionReference | undefined
    setReference(undefined); setError(undefined)
    void retainKnownSession(ctx.sessions, id as SessionId, controller.signal).then(ref => {
      if (!ref) return
      if (controller.signal.aborted) { ref.release(); return }
      retained = ref; setReference(ref)
    }, failure => {
      if (!controller.signal.aborted) setError(failure instanceof SessionNavigationError
        ? new Error(t(failure.code === 'not-ready' ? 'sessionListNotReady' : 'sessionNotListed'))
        : failure instanceof Error ? failure : new Error(String(failure)))
    })
    return () => { controller.abort(); retained?.release() }
  }, [ctx, id, t, attempt])
  if (!reference) return <MemberSessionPlaceholder name={member?.name}
    detail={error?.message ?? t('memberSessionOpening')} loading={!error}
    retry={error ? { label: t('retry'), run: () => { setError(undefined); setAttempt(value => value + 1) } } : undefined} />
  const { SessionProvider, renderSlot } = seat
  return <SessionProvider session={reference}><div className="dt-native-transcript" data-superagent-session={id}
    onClick={member ? event => {
      // DSH displays its right sidebar only in the main conversation. The native
      // button has already requested expansion for this member before bubbling here.
      if (event.target instanceof Element && event.target.closest('button[data-sidebar-right-expand]')) {
        ctx.uiWorkspace.openSession(id as SessionId)
      }
    } : undefined}>
    {renderSlot('superagent.session', {})}</div></SessionProvider>
}

type ClientContext = Context & { sessions: ISessions }
const NS = 'dshSuperagent'
const PANEL_ID = 'dsh-superagent' as MainPanelId
const ENTRY = 'dsh-superagent'

function HammerIcon({ size }: SidebarPanelIconOwnerProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 3.5h9l3.5 1.75v2.5L15 9.5H6a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" /><path d="M10 9.5v10.25a1.75 1.75 0 0 0 3.5 0V9.5" /><path d="M10 15.5h3.5" />
  </svg>
}

/** Mounted panel wrapper; cancels any pending Session navigation when a new one starts or the panel unmounts. */
function Mounted({ ctx, t, seat }: { ctx: ClientContext; t: T; seat: ConversationSeat }) {
  const pending = useRef<AbortController>(undefined)
  useEffect(() => () => { pending.current?.abort() }, [])
  const openSession = useCallback(async (id: string) => {
    pending.current?.abort()
    const request = new AbortController(); pending.current = request
    try {
      await openKnownSession(ctx.sessions, id as SessionId, target => { ctx.uiWorkspace.openSession(target) }, request.signal)
    } catch (error) {
      if (error instanceof SessionNavigationError) throw new Error(t(error.code === 'not-ready' ? 'sessionListNotReady' : 'sessionNotListed'))
      throw error
    }
  }, [ctx, t])
  const openWorkspace = useCallback(async (id: string) => {
    await ctx.uiWorkspace.openWorkspace(id as Parameters<typeof ctx.uiWorkspace.openWorkspace>[0])
  }, [ctx])
  const pickDirectory = useCallback(() => pickWorkspaceDirectory(() => ctx.uiWorkspace.pickDirectory()), [ctx])
  const enableSource = useCallback(async (id: 'github' | 'feishu') => {
    const manager = ctx.get('remote.pluginManager') as {
      listPlugins(): Promise<{ ok: false } | { ok: true; value: { entryId: string; moduleName: string }[] }>
      setPluginEnabled(id: string, enabled: boolean): Promise<{ ok: false } | { ok: true; value: { application: string } }>
    } | undefined
    if (!manager) throw new Error(t('sourceConnectUnavailable'))
    const rows = await manager.listPlugins()
    const entry = rows.ok && rows.value.find(row => row.moduleName === `@missher/dsh-superagent/${id}-watch`)
    if (!entry) throw new Error(t('sourceConnectFailed', { name: t(`source.${id}`) }))
    const result = await manager.setPluginEnabled(entry.entryId, true)
    if (!result.ok) throw new Error(t('sourceConnectFailed', { name: t(`source.${id}`) }))
    if (result.value.application !== 'applied') throw new Error(t('sourceConnectRestart'))
  }, [ctx, t])
  const form = usePageForm(ctx.get('configForms')?.get<Record<string, unknown>>(ENTRY))
  const renderSession = useCallback((id: string) => <EmbeddedSession key={id} ctx={ctx} id={id} seat={seat} t={t} />, [ctx, seat, t])
  const renderPressure = useCallback((id: string, active?: boolean) => <MemberPressure key={id} sessions={ctx.sessions} id={id} active={active} t={t} />, [ctx, t])
  const management = <App renderPressure={renderPressure} t={t} openSession={openSession} renderSession={renderSession} nativeSession enableSource={enableSource} openWorkspace={openWorkspace} pickDirectory={pickDirectory} deploymentForm={form} />
  if (!ctx.sessions?.list?.subscribe) return management
  return <StudioHost sessions={ctx.sessions} renderSession={renderSession} management={management} />
}

export const inject = ['slots', 'locale', 'sessions', 'uiWorkspace', 'remote.pluginManager']
/** Registers the panel, sidebar icon, and Plugin Manager config view; `configForms` is optional (without it, machine settings are read-only). */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-superagent: dictionaries')
  const t = ctx.locale.bind(NS)
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS, inject: () => ({}),
    children: { 'superagent.session': { kind: 'single', scope: 'session' } } },
    (props: { t: T } & ConversationSeat) => <Mounted ctx={ctx} t={props.t} seat={props} />))
  ctx.slots.inject('superagent.session', () => ctx.slots.inject('conversation.session.header.actions', () => {
    const header = ctx.slots.entriesOfSlot('conversation.session.header')[0]
    // The public registry erases entry-specific types. Both seats are strict-session
    // owners of the same declared Conversation store and native header actions.
    const store = header?.store as ConversationStore | undefined
    const bind = header?.inject as ((id: SessionId, actions: PropsStore<ConversationStore>['actions']) => ConversationSessionHeaderInjected) | undefined
    if (!store || !bind) return ctx.slots.register({ name: 'superagent.session' }, ({ renderFactorySlot }: PropsRenderFactories) =>
      renderFactorySlot('conversation.content', { variant: 'embedded', phase: 'active', hero: false }))
    return ctx.slots.register({ name: 'superagent.session', children: { 'superagent.member.frame': { kind: 'single', scope: 'session-maybe' } }, locale: NS, store, inject: (id, actions) => {
      const { hooks, selectView } = bind(id, actions)
      return { hooks: { conversationViews: hooks.conversationViews }, selectView }
    } }, NativeConversation)
  }))
  ctx.slots.inject('superagent.member.frame', () => installMemberFrame(ctx.slots))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 10, label: () => t('panel'), locale: NS }, HammerIcon))
  ctx.slots.inject('plugins.row.config', () => ctx.slots.register({ name: 'plugins.row.config', key: `${ENTRY}#${ENTRY}`, locale: NS },
    (props: PluginConfigViewProps & { t: T }) => <PluginConfig t={props.t} view={props.view} form={props.form} />))
}
