// Orchestration of one reminder run. Pure apart from the injected dependencies,
// so it is shared by the Deno edge function and tested in Vitest.
import { planNotifications, type FamilyTickData, type OutgoingNotification } from './domain/reminders.ts'
import { addDays, localDate, startOfLocalDay } from './domain/time.ts'

export type PushSub = { id: string; memberId: string; endpoint: string; p256dh: string; auth: string }
export type PushPayload = OutgoingNotification['payload']

export type TickDeps = {
  loadFamilies(now: Date): Promise<{ data: FamilyTickData; subscriptions: PushSub[] }[]>
  /** Records the key in sent_notifications; true only for the first caller. */
  claimKey(key: string): Promise<boolean>
  sendPush(sub: PushSub, payload: PushPayload): Promise<'ok' | 'gone' | 'error'>
  deleteSubscription(id: string): Promise<void>
  pruneSent(olderThan: Date): Promise<void>
}

export type TickReport = { sent: number; skipped: number; removed: number }

const SENT_LOG_DAYS = 7

/** Loader contract: dose events are needed from local midnight of yesterday (see FamilyTickData.events). */
export function eventsSince(now: Date): Date {
  return startOfLocalDay(addDays(localDate(now), -1))
}

export async function runTick(deps: TickDeps, now: Date): Promise<TickReport> {
  const report: TickReport = { sent: 0, skipped: 0, removed: 0 }
  const families = await deps.loadFamilies(now)
  for (const { data, subscriptions } of families) {
    try {
      for (const n of planNotifications(data, now)) {
        if (!(await deps.claimKey(n.key))) {
          report.skipped++
          continue
        }
        for (const sub of subscriptions.filter((s) => n.recipientMemberIds.includes(s.memberId))) {
          const result = await deps.sendPush(sub, n.payload).catch((e) => {
            console.error(`tick: push to subscription ${sub.id} failed`, e)
            return 'error' as const
          })
          if (result === 'ok') report.sent++
          else if (result === 'gone') {
            await deps.deleteSubscription(sub.id)
            report.removed++
          }
        }
      }
    } catch (e) {
      console.error(`tick: family ${data.familyId} failed`, e)
    }
  }
  await deps.pruneSent(new Date(now.getTime() - SENT_LOG_DAYS * 86_400_000))
  return report
}
