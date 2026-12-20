import { localDate, zonedInstant } from './time.ts'
import type { DayStatus, DoseEvent, DoseStatus, ISODate, PlannedDose } from './types.ts'

export const UNDO_MINUTES = 10

export function findEvent(dose: PlannedDose, events: DoseEvent[]): DoseEvent | undefined {
  const t = Date.parse(dose.scheduledFor)
  return events.find((e) => e.medicationId === dose.medicationId && Date.parse(e.scheduledFor) === t)
}

export function doseStatus(dose: PlannedDose, event: DoseEvent | undefined, now: Date): DoseStatus {
  if (event) return event.status
  if (dose.anytime) {
    const day = localDate(new Date(dose.scheduledFor))
    if (day < localDate(now)) return 'missed'
    const remind = dose.anytime.remindAt
    return remind && now >= zonedInstant(day, remind) ? 'late' : 'upcoming'
  }
  const at = new Date(dose.scheduledFor)
  if (now < at) return 'upcoming'
  return localDate(at) < localDate(now) ? 'missed' : 'late'
}

export function dayStatus(_date: ISODate, planned: PlannedDose[], events: DoseEvent[], now: Date): DayStatus {
  if (planned.length === 0) return 'none'
  const statuses = planned.map((d) => doseStatus(d, findEvent(d, events), now))
  if (statuses.some((s) => s === 'skipped' || s === 'missed')) return 'missed'
  if (statuses.every((s) => s === 'given')) return 'ok'
  return 'planned' // some doses are still upcoming or late
}

export function lateCount(planned: PlannedDose[], events: DoseEvent[], now: Date): number {
  return planned.filter((d) => doseStatus(d, findEvent(d, events), now) === 'late').length
}

export function canUndo(atIso: string, now: Date): boolean {
  return now.getTime() - Date.parse(atIso) < UNDO_MINUTES * 60_000
}
