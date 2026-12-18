// Called every minute by pg_cron (see supabase/setup/cron.sql). Deployed with --no-verify-jwt;
// protected by the shared secret in the x-tick-secret header instead.
import { createClient } from '@supabase/supabase-js'
import { rowToCabinetItem, rowToChild, rowToEvent, rowToMedication, rowToMember, rowToPrn, rowToSchedule } from '../_shared/domain/mappers.ts'
import type { FamilyTickData } from '../_shared/domain/reminders.ts'
import { localDate } from '../_shared/domain/time.ts'
import { sendWebPush, vapidFromEnv } from '../_shared/push.ts'
import { eventsSince, runTick, type PushSub, type TickDeps } from '../_shared/tick-core.ts'

const RECENT_MS = 10 * 60_000

Deno.serve(async (req) => {
  if (req.headers.get('x-tick-secret') !== Deno.env.get('TICK_SECRET')) return new Response('unauthorized', { status: 401 })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
  const vapid = vapidFromEnv()
  const must = <T>(r: { data: T | null; error: unknown }): T => {
    if (r.error) throw r.error
    return r.data as T
  }

  const deps: TickDeps = {
    async loadFamilies(now) {
      const since = eventsSince(now).toISOString()
      const recent = new Date(now.getTime() - RECENT_MS).toISOString()
      const today = localDate(now)
      // deno-lint-ignore no-explicit-any
      const [members, children, meds, schedules, events, prn, cabinet, subs] = await Promise.all<any>([
        db.from('members').select('*'),
        db.from('children').select('*'),
        db.from('medications').select('*'),
        db.from('schedules').select('*').or(`valid_to.is.null,valid_to.gt.${since}`),
        db.from('dose_events').select('*').or(`scheduled_for.gte.${since},at.gt.${recent}`),
        db.from('prn_doses').select('*').gt('created_at', recent),
        db.from('cabinet_items').select('*').eq('expires_on', today),
        db.from('push_subscriptions').select('*'),
      ].map((q) => q.then(must)))

      const byFamily = new Map<string, { data: FamilyTickData; subscriptions: PushSub[] }>()
      const family = (id: string) => {
        let f = byFamily.get(id)
        if (!f) {
          f = { data: { familyId: id, members: [], children: [], medications: [], schedules: [], events: [], prnDoses: [], cabinetItems: [] }, subscriptions: [] }
          byFamily.set(id, f)
        }
        return f
      }
      for (const r of members) family(r.family_id).data.members.push(rowToMember(r))
      for (const r of children) family(r.family_id).data.children.push(rowToChild(r))
      for (const r of meds) family(r.family_id).data.medications.push(rowToMedication(r))
      for (const r of schedules) family(r.family_id).data.schedules.push(rowToSchedule(r))
      for (const r of events) family(r.family_id).data.events.push(rowToEvent(r))
      for (const r of prn) family(r.family_id).data.prnDoses.push(rowToPrn(r))
      for (const r of cabinet) family(r.family_id).data.cabinetItems.push(rowToCabinetItem(r))
      for (const r of subs) {
        family(r.family_id).subscriptions.push({ id: r.id, memberId: r.member_id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth })
      }
      return [...byFamily.values()].filter((f) => f.subscriptions.length > 0)
    },
    async claimKey(key) {
      const rows = must(await db.from('sent_notifications').upsert({ key }, { onConflict: 'key', ignoreDuplicates: true }).select('key'))
      return (rows as unknown[]).length === 1
    },
    sendPush: (sub, payload) => sendWebPush(sub, payload, vapid),
    async deleteSubscription(id) {
      must(await db.from('push_subscriptions').delete().eq('id', id))
    },
    async pruneSent(olderThan) {
      must(await db.from('sent_notifications').delete().lt('sent_at', olderThan.toISOString()))
    },
  }

  const report = await runTick(deps, new Date())
  return Response.json(report)
})
