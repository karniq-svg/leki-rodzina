import { isoWeekday, zonedInstant } from './time.ts'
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
  for (const s of schedules) {
    const med = byId.get(s.medicationId)
    if (!med || med.isPrn || !scheduleCovers(s, date)) continue
    const from = Date.parse(s.validFrom)
    const to = s.validTo === null ? Infinity : Date.parse(s.validTo)
    for (const time of s.times) {
      const at = zonedInstant(date, time).getTime()
      if (at < from || at >= to) continue
      doses.push({ medicationId: med.id, childId: med.childId, scheduledFor: new Date(at).toISOString(), localTime: time })
    }
  }
  return doses.sort((a, b) =>
    a.scheduledFor === b.scheduledFor ? a.medicationId.localeCompare(b.medicationId) : a.scheduledFor < b.scheduledFor ? -1 : 1,
  )
}
