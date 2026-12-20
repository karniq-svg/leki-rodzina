import { addDays, isoWeekday, localDate, zonedInstant } from './time.ts'
import type { ISODate, Medication, PlannedDose, Schedule } from './types.ts'

function scheduleCovers(s: Schedule, date: ISODate): boolean {
  if (date < s.startDate) return false
  if (s.endDate !== null && date > s.endDate) return false
  return s.weekdays === null || s.weekdays.includes(isoWeekday(date))
}

/** Doses planned for one local date, from every non-PRN medication's schedules. */
export function plannedDosesForDate(date: ISODate, meds: Medication[], schedules: Schedule[]): PlannedDose[] {
  const dayStart = zonedInstant(date, '00:00').getTime()
  const lastMoment = zonedInstant(addDays(date, 1), '00:00').getTime() - 1
  const inForce = (s: Schedule, t: number) => t >= Date.parse(s.validFrom) && (s.validTo === null || t < Date.parse(s.validTo))
  const doses: PlannedDose[] = []
  for (const med of meds) {
    if (med.isPrn) continue
    const mine = schedules.filter((s) => s.medicationId === med.id)
    const startV = mine.find((s) => inForce(s, dayStart))
    const endV = mine.find((s) => inForce(s, lastMoment))
    // The plan version in force when the day starts decides the day's mode (fixed hours or any
    // time). A switch made during the day takes effect the next day, so a day never gets two doses.
    if ((startV ?? endV)?.anytime) {
      // Any-time reminder hour: the latest any-time version of the day. No version left at the
      // end of the day means the medicine was ended that day.
      const v = endV?.anytime ? endV : startV?.anytime ? startV : undefined
      if (!endV || !v || !scheduleCovers(v, date)) continue
      doses.push({ medicationId: med.id, childId: med.childId, scheduledFor: new Date(dayStart).toISOString(), localTime: '00:00', anytime: { remindAt: v.remindAt ?? null } })
      continue
    }
    const seen = new Set<number>() // two wall-clock times can map to one instant on the spring-forward day
    for (const s of mine) {
      if (s.anytime || !scheduleCovers(s, date)) continue
      for (const time of s.times) {
        const at = zonedInstant(date, time).getTime()
        if (!inForce(s, at) || seen.has(at)) continue
        seen.add(at)
        doses.push({ medicationId: med.id, childId: med.childId, scheduledFor: new Date(at).toISOString(), localTime: time })
      }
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
