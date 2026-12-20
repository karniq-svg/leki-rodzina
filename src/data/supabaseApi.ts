import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { rowToCabinetItem, rowToChild, rowToEvent, rowToMedication, rowToMember, rowToPrn, rowToSchedule } from '@domain/mappers.ts'
import type { Api, FamilySnapshot } from './api.ts'
import { fetchAllRows } from './fetchAllRows.ts'

const TABLES = ['members', 'children', 'medications', 'schedules', 'dose_events', 'prn_doses', 'cabinet_items'] as const

// The client is untyped (no generated types), so rows are plain records.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>
type Result = { data: unknown; error: { message: string; code?: string } | null }
function must<T = Row>(r: Result): T {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

/** Maps a database error raised by our functions to one of the API error codes. */
function codeOf(message: string): string {
  const known = ['already_member', 'too_many_attempts', 'not_allowed', 'not_member', 'invalid_times', 'invalid_weekdays', 'invalid_dates']
  return known.find((k) => message.includes(k)) ?? message
}

export function createSupabaseApi(url: string, anonKey: string): Api {
  const db: SupabaseClient = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  let cachedMember: { id: string; familyId: string } | null = null

  async function member() {
    if (cachedMember) return cachedMember
    const { data: s } = await db.auth.getSession()
    if (!s.session) throw new Error('not_allowed')
    const row = must<Row | null>(await db.from('members').select('id, family_id').eq('user_id', s.session.user.id).maybeSingle())
    if (!row) throw new Error('not_allowed')
    cachedMember = { id: row.id, familyId: row.family_id }
    return cachedMember
  }
  const rpc = async (fn: string, args: Record<string, unknown> = {}) => {
    const r = await db.rpc(fn, args)
    if (r.error) throw new Error(codeOf(r.error.message))
    return r.data
  }

  return {
    async session() {
      const { data } = await db.auth.getSession()
      return data.session ? { userId: data.session.user.id } : null
    },
    async sendCode(email) {
      const { error } = await db.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } })
      if (error) throw new Error(error.message)
    },
    async verifyCode(email, code) {
      const { error } = await db.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
      if (error) throw new Error('bad_code')
    },
    async signOut() {
      cachedMember = null
      await db.auth.signOut()
    },
    async myMember() {
      const { data: s } = await db.auth.getSession()
      if (!s.session) return null
      const row = must<Row | null>(await db.from('members').select('*').eq('user_id', s.session.user.id).maybeSingle())
      return row ? rowToMember(row) : null
    },
    async createFamily(displayName) {
      await rpc('create_family', { p_display_name: displayName.trim() })
    },
    async joinFamily(code, displayName) {
      const family = await rpc('join_family', { p_code: code.trim(), p_display_name: displayName.trim() })
      if (!family) throw new Error('invalid_code')
    },

    async loadAll(): Promise<FamilySnapshot> {
      const m = await member()
      const since = new Date(Date.now() - 366 * 86_400_000).toISOString()
      const [members, children, meds, schedules, events, prn, cabinet] = await Promise.all([
        db.from('members').select('*').order('created_at'),
        db.from('children').select('*').order('created_at'),
        db.from('medications').select('*').order('created_at'),
        db.from('schedules').select('*'),
        // Paged and newest first: one request is capped at 1000 rows, and today's records must never be the ones cut off.
        fetchAllRows<Row>((a, b) => db.from('dose_events').select('*').gte('scheduled_for', since)
          .order('scheduled_for', { ascending: false }).order('id').range(a, b)).then((data) => ({ data, error: null })),
        fetchAllRows<Row>((a, b) => db.from('prn_doses').select('*').gte('given_at', since)
          .order('given_at', { ascending: false }).order('id').range(a, b)).then((data) => ({ data, error: null })),
        db.from('cabinet_items').select('*'),
      ]).then((rs) => rs.map((r) => must<Row[]>(r)))
      const allMembers = members.map(rowToMember)
      return {
        me: allMembers.find((x) => x.id === m.id)!,
        members: allMembers,
        children: children.map(rowToChild),
        medications: meds.map(rowToMedication),
        schedules: schedules.map(rowToSchedule),
        events: events.map(rowToEvent),
        prnDoses: prn.map(rowToPrn),
        cabinetItems: cabinet.map(rowToCabinetItem),
      }
    },
    subscribe(onChange, onStatus) {
      let channel: ReturnType<SupabaseClient['channel']> | null = null
      let closed = false
      member().then((m) => {
        if (closed) return
        channel = db.channel(`family-${m.familyId}`)
        for (const table of TABLES) {
          // inserts and updates can be filtered by family; deletes cannot (they carry only the id),
          // so every delete triggers a reload — undo on one phone must show up on the other.
          channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `family_id=eq.${m.familyId}` }, () => onChange())
          channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `family_id=eq.${m.familyId}` }, () => onChange())
          channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, () => onChange())
        }
        channel.subscribe((status) => onStatus(status === 'SUBSCRIBED'))
      }).catch(() => onStatus(false))
      return () => {
        closed = true
        if (channel) void db.removeChannel(channel)
      }
    },
    async markDose(medicationId, scheduledFor, status) {
      const r = await db.from('dose_events').insert({ medication_id: medicationId, scheduled_for: scheduledFor, status })
      if (!r.error) return { ok: true }
      if (r.error.code !== '23505') throw new Error(r.error.message)
      const row = must(await db.from('dose_events').select('*').eq('medication_id', medicationId).eq('scheduled_for', scheduledFor).single())
      return { ok: false, conflict: rowToEvent(row) }
    },
    async undoDose(eventId) {
      must(await db.from('dose_events').delete().eq('id', eventId))
    },
    async givePrn(p) {
      must(await db.from('prn_doses').insert({
        child_id: p.childId, medication_id: p.medicationId, cabinet_item_id: p.cabinetItemId, name: p.name, dose: p.dose, given_at: p.givenAt,
      }))
    },
    async undoPrn(id) {
      must(await db.from('prn_doses').delete().eq('id', id))
    },
    async saveMedication({ id, schedule, ...f }) {
      const row = {
        child_id: f.childId, name: f.name.trim(), kind: f.kind, dose: f.dose.trim(), note: f.note, cabinet_item_id: f.cabinetItemId,
        is_prn: f.isPrn, min_interval_minutes: f.minIntervalMinutes, max_per_day: f.maxPerDay,
      }
      const saved = id
        ? must(await db.from('medications').update(row).eq('id', id).select('id').single())
        : must(await db.from('medications').insert(row).select('id').single())
      if (schedule) {
        await rpc('replace_schedule', {
          p_medication_id: saved.id, p_times: schedule.times, p_weekdays: schedule.weekdays,
          p_start_date: schedule.startDate, p_end_date: schedule.endDate,
          p_anytime: !!schedule.anytime, p_remind_at: schedule.anytime ? schedule.remindAt ?? null : null,
        })
      }
      return saved.id as string
    },
    async endMedication(id) {
      await rpc('end_medication', { p_medication_id: id })
    },
    async saveChild({ id, name, color }) {
      if (id) must(await db.from('children').update({ name: name.trim(), color }).eq('id', id))
      else must(await db.from('children').insert({ name: name.trim(), color }))
    },
    async saveCabinetItem({ id, name, expiresOn, tags, note }) {
      const row = { name: name.trim(), expires_on: expiresOn, tags, note }
      if (id) must(await db.from('cabinet_items').update(row).eq('id', id))
      else must(await db.from('cabinet_items').insert(row))
    },
    async deleteCabinetItem(id) {
      must(await db.from('cabinet_items').delete().eq('id', id))
    },
    async createInvite() {
      const rows = (await rpc('create_invite')) as { code: string; expires_at: string }[]
      return { code: rows[0].code, expiresAt: rows[0].expires_at }
    },
    async removeMember(id) {
      await rpc('remove_member', { p_member_id: id })
    },
    async renameMe(displayName) {
      const m = await member()
      must(await db.from('members').update({ display_name: displayName.trim() }).eq('id', m.id))
    },
    async saveMyNotifyPrefs(p) {
      const m = await member()
      must(await db.from('members').update({
        muted_child_ids: p.mutedChildIds, notify_due: p.due, notify_given: p.given, notify_expiry: p.expiry,
      }).eq('id', m.id))
    },
    async savePushSubscription(sub) {
      await rpc('save_push_subscription', { p_endpoint: sub.endpoint, p_p256dh: sub.keys?.p256dh, p_auth: sub.keys?.auth })
    },
    async sendTestPush() {
      const { data, error } = await db.functions.invoke('test-push')
      if (error) throw new Error(error.message)
      return (data as { sent: number }).sent
    },
  }
}
