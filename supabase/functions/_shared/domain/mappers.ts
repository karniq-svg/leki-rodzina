// Database rows (snake_case, as returned by Supabase) to domain types.
import type { CabinetItem, Child, DoseEvent, Medication, Member, PrnDose, Schedule } from './types.ts'

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>
const iso = (v: string) => new Date(v).toISOString()
const isoOrNull = (v: string | null) => (v === null ? null : iso(v))

export const rowToMember = (r: Row): Member => ({
  id: r.id, userId: r.user_id, displayName: r.display_name,
  ...('notify_due' in r ? {
    prefs: { mutedChildIds: r.muted_child_ids ?? [], due: r.notify_due, given: r.notify_given, expiry: r.notify_expiry },
  } : {}),
})
export const rowToChild = (r: Row): Child => ({ id: r.id, name: r.name, color: r.color })

export const rowToMedication = (r: Row): Medication => ({
  id: r.id, childId: r.child_id, name: r.name, kind: r.kind, dose: r.dose, note: r.note,
  cabinetItemId: r.cabinet_item_id, isPrn: r.is_prn, minIntervalMinutes: r.min_interval_minutes,
  maxPerDay: r.max_per_day, endedAt: isoOrNull(r.ended_at),
})

export const rowToSchedule = (r: Row): Schedule => ({
  id: r.id, medicationId: r.medication_id, times: r.times, weekdays: r.weekdays, startDate: r.start_date,
  endDate: r.end_date, validFrom: iso(r.valid_from), validTo: isoOrNull(r.valid_to),
  ...(r.anytime ? { anytime: true, remindAt: r.remind_at ?? null } : {}),
})

export const rowToEvent = (r: Row): DoseEvent => ({
  id: r.id, medicationId: r.medication_id, scheduledFor: iso(r.scheduled_for), status: r.status,
  byMemberId: r.by_member_id, at: iso(r.at), dose: r.dose ?? null,
})

export const rowToPrn = (r: Row): PrnDose => ({
  id: r.id, childId: r.child_id, medicationId: r.medication_id, cabinetItemId: r.cabinet_item_id, name: r.name,
  dose: r.dose, givenAt: iso(r.given_at), createdAt: iso(r.created_at), byMemberId: r.by_member_id,
})

export const rowToCabinetItem = (r: Row): CabinetItem => ({
  id: r.id, name: r.name, expiresOn: r.expires_on, tags: r.tags ?? [], note: r.note,
})
