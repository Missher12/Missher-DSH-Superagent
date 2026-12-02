/** Executor Session tools for reading ticket context, acknowledging requests, managing threads, handing back out-of-scope triggers, and reporting status. */
import { z } from 'zod'
import { liveTicket, type EngineForExecutor, type Ticket } from '../../core/index.ts'
import { workerSessionId } from '../../executor/messages.ts'
import { IM_WORDS } from '../../infra/text.ts'
import { readPullChanges } from '../../sources/github-read.ts'
import { githubPullTarget, claimPull, findTicketPull, readPull } from '../../sources/github-pull.ts'
import type { SourceContext } from '../../sources/host.ts'
import { readResource, type ResourceHost } from '../resources.ts'
import type { Store } from '../store.ts'
import { reportRelay, threadFollowedNotice } from '../notices.ts'
import type { Sessions } from '../sessions.ts'
import { AcknowledgementSchema, readTool, tool, toolValue, type Tool } from './tool.ts'
import { DeliverySchema, TeamReviewSchema, TeamPlanPatchSchema, type DeliveryInput } from '../../teams/contracts.ts'
import type { LocalTeams } from '../../teams/local.ts'

export interface ExecutorToolsHost {
  readonly engine: Pick<EngineForExecutor, 'report' | 'reply' | 'markUnrelated' | 'handback' | 'followForContext'>
  readonly store: Pick<Store, 'tickets' | 'triggers' | 'replyStatus' | 'atomic'>
  readonly sessions: Pick<Sessions, 'relay' | 'notify'>
  readonly resources: ResourceHost
  /** GitHub Source context whose pull-request rules govern claiming a reported PR. */
  readonly github: SourceContext
  sendReplies(): Promise<void>
  commandProofs?: Sessions['commandProofs']
  recordDelivery?(ticket: Ticket, input: DeliveryInput, state: string): void
  readonly teams?: Pick<LocalTeams, 'contextFor' | 'recordReview' | 'revisePlan' | 'sourceTicket' | 'recordWait' | 'recordPullChanges'>
}

const EventWaitSchema = z.object({ thread: z.string().min(1), after: z.string().min(1) }).strict()

export function executorTools(host: ExecutorToolsHost, ticket: Ticket): Tool[] {
  const ticketId = ticket.id
  return [
    ...host.teams ? [tool({
      name: 'orchestrator_team',
      description: 'Read this managed team’s plan, current round token and delivery evidence. The planner may split the authorized goal into managed members, update assignments/dependencies, and remove roles that have not started. Group managers may do this within their own group. New members inherit the team model, workspace and permissions. During rework/final review, send changed members through team_review revise before passing. Keep an independent reviewer after implementation. This never spawns native subagents.',
      schema: z.discriminatedUnion('action', [z.object({ action: z.literal('get') }).strict(),
        TeamPlanPatchSchema.extend({ action: z.literal('revise_plan') })]),
      execute: async args => toolValue(args.action === 'get' ? host.teams!.contextFor(ticketId) ?? { team: null }
        : host.teams!.revisePlan(ticketId, { planVersion: args.planVersion, changes: args.changes, add: args.add, remove: args.remove, interfaceChecks: args.interfaceChecks })),
    })] : [],
    readTool('Read one page of a resource of this ticket that the resource parameter lists. Follow next_offset, and next_resource where a page names one.',
      true, async (resource, offset, limit, signal) => {
        if (resource !== 'checks' || !host.commandProofs) return readResource(host.resources, resource, offset, limit, ticketId, signal)
        const since = host.store.tickets.get(ticketId)?.assignments.at(-1)?.startedAt
        const rows = since ? host.commandProofs(workerSessionId(ticketId), since).reverse() : []
        const end = offset + Math.min(limit ?? 10, 50)
        return toolValue({ items: rows.slice(offset, end).map(({ id, command, state, exitCode }) =>
          ({ toolCallId: id, commandPreview: command.slice(0, 240), state, exitCode })), next_offset: end < rows.length ? end : null })
      }, host.commandProofs ? ', checks (this assignment’s shell call references, newest first)' : ''),
    ...host.teams?.sourceTicket(ticketId) ? [] : [tool({
      name: 'orchestrator_ack',
      description: 'Acknowledge one original human request before substantial work, as the replies section says; it posts as a reply to that message.',
      schema: z.object({
        trigger_id: z.string(),
        text: AcknowledgementSchema.describe(`At most ${IM_WORDS} words; Markdown is supported.`),
      }).strict(),
      execute: async args => {
        if (host.teams?.sourceTicket(ticketId)) throw new Error('团队成员通过 orchestrator_report 汇报，原单回执由总执行统一发送。')
        const reply = host.engine.reply({ purpose: 'acknowledgement', ticketId, triggerId: args.trigger_id, text: args.text })
        if (reply.status !== 'sent') await host.sendReplies()
        return { trigger_id: args.trigger_id, acknowledgement: host.store.replyStatus(reply.id)!, reused: reply.reused }
      },
    })],
    tool({
      name: 'orchestrator_thread_unrelated',
      description: 'Stop following an attached thread that is not about this ticket, as the work section says; its own threads cannot be dropped.',
      schema: z.object({
        thread: z.string().min(1).describe('The thread key, which trigger/<id> of one of its messages shows as thread, such as feishu:<chat>:<root> or github:<number>.'),
        reason: z.string().trim().min(1).max(300).describe('One sentence on why the thread is not about this ticket.'),
      }).strict(),
      execute: async args => { host.engine.markUnrelated(ticketId, args.thread, args.reason); return { removed: true, thread: args.thread } },
    }),
    tool({
      name: 'orchestrator_thread_follow',
      description: 'Follow a related thread, such as an Issue or another PR, for context only.',
      schema: z.object({
        thread: z.string().describe('Thread key, such as github:<number>.'),
        reason: z.string().trim().min(1).max(300).describe('How it relates, in one sentence.'),
      }).strict(),
      execute: async args => host.store.atomic(() => {
        const at = args.thread.indexOf(':')
        if (at < 1 || at === args.thread.length - 1) throw new Error('A thread key is <source>:<id>, such as github:<number>')
        const followed = host.engine.followForContext(ticketId, { source: args.thread.slice(0, at), id: args.thread.slice(at + 1) })
        if (followed) host.sessions.notify(...threadFollowedNotice(ticketId, args.thread, args.reason))
        return { followed, thread: args.thread }
      }),
    }),
    tool({
      name: 'orchestrator_trigger_handback',
      description: 'Hand back a message that asks for work beyond this ticket or for another one, for a fresh assessment; once per message. queued is false while another ticket still decides it, and for a message that was never this ticket\'s to decide, such as a bot\'s, which is assessed without it.',
      schema: z.object({
        trigger_id: z.string().min(1),
        reason: z.string().trim().min(1).max(300).describe('One sentence on what it asks for beyond this ticket.'),
      }).strict(),
      execute: async args => ({ trigger_id: args.trigger_id, queued: host.engine.handback(ticketId, args.trigger_id, args.reason) }),
    }),
    tool({
      name: 'orchestrator_report',
      description: 'Report progress, waiting for an external event, ready, blocked, failed or dropped.' + (host.teams ? ' A managed source team must register wait_for when waiting, then end its turn instead of polling.' : ''),
      schema: z.object({
        state: z.enum(['progress', 'waiting', 'ready', 'blocked', 'failed', 'dropped']),
        summary: z.string().min(1),
        ...(host.teams ? { wait_for: EventWaitSchema.optional()
          .describe('With waiting for a managed source team: thread is its source or bound PR (e.g. github:15); after is source.cursor from the latest orchestrator_team get. Read current status first. Matching later events resume this same member; no polling or new permission.') } : {}),
        human_action: z.string().trim().min(1).max(1000).nullish().describe('One concrete question for a person, also with state=progress; omit to keep the pending one, null to clear it.'),
        question_for_trigger_id: z.string().optional().describe('With human_action: the human message that raised the question, which is asked where that person wrote.'),
        pr_number: z.number().int().positive().nullish().describe('The ticket GitHub PR, only when GitHub is connected. Omit for local tasks.'),
        reply_to_trigger_id: z.string().optional().describe('The explicit human question this report answers; never for ordinary progress.'),
        ...(host.recordDelivery ? { delivery: DeliverySchema.optional().describe('Local workspace delivery: real files and checks. Reference the latest finished call by toolCallId (read checks) or exact command. Include outcomes and unverified items. Omit unavailable evidence rather than inventing it.') } : {}),
        ...(host.teams ? { team_review: TeamReviewSchema.optional().describe('Version-bound review for a managed team. Read orchestrator_team first. In phase=planning, report ready with summary only; OMIT team_review. pass/blocked require targets: []; revise requires affected member IDs. A revise decision returns to the planner; it does not complete the team. If validation rejects the report, correct only its fields and resubmit without repeating completed commands or changes.') } : {}),
      }).strict(),
      execute: async (args, signal) => {
        const review = args.team_review === undefined ? undefined : TeamReviewSchema.parse(args.team_review)
        const wait = args.wait_for === undefined ? undefined : EventWaitSchema.parse(args.wait_for)
        const current = host.store.tickets.get(ticketId)
        if (!current || !liveTicket(current)) throw new Error('Ticket ended (PR was closed or work finished); do not resume it')
        const sourceTicket = host.teams?.sourceTicket(ticketId)
        const context = sourceTicket && args.state === 'ready' ? host.teams?.contextFor(ticketId) : undefined
        const internalHandoff = context && ['briefing', 'planning', 'reviewing', 'reporting'].includes(context.phase)
        const pull = args.pr_number != null ? await readPull(host.github, args.pr_number, signal)
          : args.state === 'ready' && !internalHandoff && review?.decision !== 'revise' ? await findTicketPull(host.github, sourceTicket ?? current, signal) : undefined
        const target = sourceTicket && githubPullTarget(sourceTicket, host.store.triggers.get(sourceTicket.origin.triggerId))
        const number = pull?.number ?? target?.number
        const changes = target && number && review?.decision === 'pass' && context?.memberId === 'coordinator' && context.phase === 'integrating'
          ? await readPullChanges(host.github.commands.withSignal(signal), number) : undefined
        // Claim the PR, record the report, and queue the relay atomically so a rejected PR claim or invalid report leaves no partial state, and a recorded report always reaches the main Session.
        return host.store.atomic(() => {
          const refused = pull && claimPull(host.github, sourceTicket?.id ?? ticketId, pull)
          if (refused) throw new Error(sourceTicket ? `${refused}. Keep the existing PR. Report the conflict to the planner without creating another PR or sending a second reply.` : refused)
          if (args.delivery) host.recordDelivery?.(current, DeliverySchema.parse(args.delivery), review?.decision === 'revise' ? 'progress' : args.state)
          host.teams?.recordReview(current, review, args.state)
          if (changes) host.teams?.recordPullChanges(ticketId, changes)
          host.teams?.recordWait(current, args.state, wait)
          const report = { state: args.state, summary: args.summary, ...(args.human_action !== undefined ? { question: args.human_action } : {}),
            ...(args.question_for_trigger_id ? { askedBy: args.question_for_trigger_id } : {}),
            ...(args.reply_to_trigger_id ? { answers: args.reply_to_trigger_id } : {}) }
          const updated = host.engine.report(ticketId, report)
          const relay = reportRelay(updated, report)
          if (relay) host.sessions.relay(relay.id, relay.text)
          const notification = relay ? 'orchestrator' : 'internal_only'
          return { reported: true, notification, ...(updated.attention ? { attention: updated.attention } : {}) }
        })
      },
    }),
  ]
}
