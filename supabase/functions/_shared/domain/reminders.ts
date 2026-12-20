import { expiresToday } from './expiry.ts'
import { plannedDosesForDate } from './schedule.ts'
import { findEvent, lateCount } from './status.ts'
import { addDays, localDate, localTime, zonedInstant } from './time.ts'
import { DEFAULT_PREFS, type CabinetItem, type Child, type DoseEvent, type Medication, type Member, type NotifyPrefs, type PlannedDose, type PrnDose, type Schedule } from './types.ts'

export type FamilyTickData = {
  familyId: string
  members: Member[]
  children: Child[]
  medications: Medication[]
  schedules: Schedule[]
  // Every event whose scheduledFor is on or after local midnight of YESTERDAY (repeats of a
  // late-evening dose run past midnight) plus every event with `at` in the last 10 minutes.
  events: DoseEvent[]
  prnDoses: PrnDose[] // createdAt in the last 10 min
  cabinetItems: CabinetItem[] // expiresOn === today
}

export type OutgoingNotification = {
  key: string
  familyId: string
  recipientMemberIds: string[]
  payload: { title: string; body: string; url: string; tag: string; badge: number }
}

export const REPEAT_MINUTES = 15
export const MAX_REPEATS = 3
export const SEND_WINDOW_MINUTES = 5
export const EXPIRY_HOUR = '09:00'
const RECENT_MINUTES = 10
const MIN = 60_000

/** Everything the family should be told at `now`. Duplicates are removed later by key. */
export function planNotifications(f: FamilyTickData, now: Date): OutgoingNotification[] {
  const today = localDate(now)
  const t = now.getTime()
  const childName = (id: string) => f.children.find((c) => c.id === id)?.name ?? '—'
  const memberName = (id: string | null) => f.members.find((m) => m.id === id)?.displayName ?? '—'
  const medById = new Map(f.medications.map((m) => [m.id, m]))
  const everyone = f.members.map((m) => m.id)
  const allExcept = (id: string | null) => everyone.filter((m) => m !== id)
  const prefsOf = (id: string): NotifyPrefs => f.members.find((m) => m.id === id)?.prefs ?? DEFAULT_PREFS
  const follows = (memberId: string, childId: string) => !prefsOf(memberId).mutedChildIds.includes(childId)
  const isRecent = (iso: string) => t - Date.parse(iso) >= 0 && t - Date.parse(iso) < RECENT_MINUTES * MIN

  const badge = lateCount(plannedDosesForDate(today, f.medications, f.schedules), f.events, now)
  const out: OutgoingNotification[] = []

  // 1. Reminders for unmarked doses (yesterday's too: a 23:50 dose repeats after midnight).
  const recent = [addDays(today, -1), today].flatMap((d) => plannedDosesForDate(d, f.medications, f.schedules))
  const groups = new Map<string, { n: number; scheduledFor: string; doses: PlannedDose[] }>()
  for (const dose of recent) {
    if (findEvent(dose, f.events)) continue
    // An any-time dose is reminded once, at its reminder hour, and only if it has one.
    if (dose.anytime && !dose.anytime.remindAt) continue
    const remindFor = dose.anytime
      ? zonedInstant(localDate(new Date(dose.scheduledFor)), dose.anytime.remindAt!).toISOString()
      : dose.scheduledFor
    const since = t - Date.parse(remindFor)
    if (since < 0) continue
    const n = Math.floor(since / (REPEAT_MINUTES * MIN))
    if (n > (dose.anytime ? 0 : MAX_REPEATS) || since - n * REPEAT_MINUTES * MIN >= SEND_WINDOW_MINUTES * MIN) continue
    const key = `dose:${f.familyId}:${remindFor}:${n}`
    const g = groups.get(key) ?? { n, scheduledFor: remindFor, doses: [] }
    g.doses.push(dose)
    groups.set(key, g)
  }
  // One notification per person: each sees only the household members they follow.
  for (const [key, g] of groups) {
    const prefix = g.n > 0 ? `Przypomnienie (${g.n}/${MAX_REPEATS}): ` : ''
    for (const memberId of everyone) {
      if (!prefsOf(memberId).due) continue
      // timed doses first, any-time ones after them
      const doses = g.doses.filter((d) => follows(memberId, d.childId)).sort((a, b) => Number(!!a.anytime) - Number(!!b.anytime))
      if (doses.length === 0) continue
      const names = [...new Set(doses.map((d) => childName(d.childId)))].join(', ')
      const body = doses.map((d) => {
        const m = medById.get(d.medicationId)!
        return `${childName(d.childId)}: ${m.name} ${m.dose}${d.anytime ? ' – jeszcze nie podano dziś' : ''}`
      }).join('\n')
      out.push({
        key: `${key}:${memberId}`, familyId: f.familyId, recipientMemberIds: [memberId],
        payload: { title: `${prefix}${localTime(new Date(g.scheduledFor))} · ${names}`, body, url: '#/dzis', tag: `dose-${g.scheduledFor}`, badge },
      })
    }
  }

  // 2. "Given" messages for scheduled doses.
  for (const e of f.events) {
    const m = medById.get(e.medicationId)
    if (e.status !== 'given' || !m || !isRecent(e.at)) continue
    out.push({
      key: `given:${e.id}`, familyId: f.familyId,
      recipientMemberIds: allExcept(e.byMemberId).filter((id) => prefsOf(id).given && follows(id, m.childId)),
      payload: {
        title: `✓ ${childName(m.childId)} · ${m.name} ${e.dose ?? m.dose}`,
        body: `Podane przez: ${memberName(e.byMemberId)}, ${localTime(new Date(e.at))}`,
        url: '#/dzis', tag: `given-${e.id}`, badge,
      },
    })
  }

  // 3. As-needed doses.
  for (const p of f.prnDoses) {
    if (!isRecent(p.createdAt)) continue
    out.push({
      key: `prn:${p.id}`, familyId: f.familyId,
      recipientMemberIds: allExcept(p.byMemberId).filter((id) => prefsOf(id).given && follows(id, p.childId)),
      payload: {
        title: `💊 ${childName(p.childId)} · ${p.name} ${p.dose}`,
        body: `Podane doraźnie przez: ${memberName(p.byMemberId)}, ${localTime(new Date(p.givenAt))}`,
        url: '#/dzis', tag: `prn-${p.id}`, badge,
      },
    })
  }

  // 4. Cabinet items expiring today, from 09:00 local.
  if (localTime(now) >= EXPIRY_HOUR) {
    for (const item of f.cabinetItems) {
      if (!expiresToday(item, today)) continue
      out.push({
        key: `expiry:${item.id}:${item.expiresOn}`, familyId: f.familyId,
        recipientMemberIds: everyone.filter((id) => prefsOf(id).expiry),
        payload: { title: '⚠ Apteczka', body: `${item.name} traci dziś ważność`, url: '#/apteczka', tag: `expiry-${item.id}`, badge },
      })
    }
  }

  return out.filter((n) => n.recipientMemberIds.length > 0)
}
