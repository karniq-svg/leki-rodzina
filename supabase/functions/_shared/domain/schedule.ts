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
  const seen = new Set<string>() // two wall-clock times can map to one instant on the spring-forward day
  for (const s of schedules) {
    const med = byId.get(s.medicationId)
    if (!med || med.isPrn || !scheduleCovers(s, date)) continue
    const from = Date.parse(s.validFrom)
    const to = s.validTo === null ? Infinity : Date.parse(s.validTo)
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
