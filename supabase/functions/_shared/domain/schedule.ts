import { addDays, isoWeekday, localDate, zonedInstant } from './time.ts'
import type { ISODate, Medication, PlannedDose, Schedule } from './types.ts'

function scheduleCovers(s: Schedule, date: ISODate): boolean {
  if (date < s.startDate) return false
  if (s.endDate !== null && date > s.endDate) return false
  return s.weekdays === null || s.weekdays.includes(isoWeekday(date))
}

/** Doses planned for one local date, from every non-PRN medication's schedules. */
export function plannedDosesForDate(date: ISODate, meds: Medication[], schedules: Schedule[]): PlannedDose[] {
  const byId = new Map(meds.map((m) => [m.id, m]))
  const doses: PlannedDose[] = []
  const seen = new Set<string>() // two wall-clock times can map to one instant on the spring-forward day
  for (const s of schedules) {
    const med = byId.get(s.medicationId)
    if (!med || med.isPrn || !scheduleCovers(s, date)) continue
    const from = Date.parse(s.validFrom)
    const to = s.validTo === null ? Infinity : Date.parse(s.validTo)
    if (s.anytime) {
      // The version of the plan in force at the end of the day decides that day's dose.
      const at = zonedInstant(date, '00:00').getTime()
      const lastMoment = zonedInstant(addDays(date, 1), '00:00').getTime() - 1
      const key = `${med.id}|${at}`
      if (lastMoment < from || lastMoment >= to || seen.has(key)) continue
      seen.add(key)
      doses.push({ medicationId: med.id, childId: med.childId, scheduledFor: new Date(at).toISOString(), localTime: '00:00', anytime: { remindAt: s.remindAt ?? null } })
      continue
    }
    for (const time of s.times) {
      const at = zonedInstant(date, time).getTime()
      const key = `${med.id}|${at}`
      if (at < from || at >= to || seen.has(key)) continue
      seen.add(key)
      doses.push({ medicationId: med.id, childId: med.childId, scheduledFor: new Date(at).toISOString(), localTime: time })
    }
  }
  return doses.sort((a, b) =>
    a.scheduledFor !== b.scheduledFor ? (a.scheduledFor < b.scheduledFor ? -1 : 1) : a.medicationId < b.medicationId ? -1 : a.medicationId > b.medicationId ? 1 : 0,
  )
}

/** How long after midnight yesterday's doses stay on „Dziś”, so a late-evening dose can still be marked. */
export const CARRY_OVER_HOURS = 4

/** Yesterday's planned doses scheduled within the last CARRY_OVER_HOURS. */
export function carriedOverDoses(now: Date, meds: Medication[], schedules: Schedule[]): PlannedDose[] {
  const yesterday = addDays(localDate(now), -1)
  return plannedDosesForDate(yesterday, meds, schedules)
    .filter((d) => !d.anytime && now.getTime() - Date.parse(d.scheduledFor) <= CARRY_OVER_HOURS * 3_600_000)
}
