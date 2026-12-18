import { TZDate } from '@date-fns/tz'
import type { HHMM, ISODate } from './types.ts'

export const TZ = 'Europe/Warsaw'

const pad = (n: number) => String(n).padStart(2, '0')

function parseDate(date: ISODate): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number)
  return [y, m, d]
}

/** Local (Europe/Warsaw) calendar date of an instant. */
export function localDate(instant: Date): ISODate {
  const z = new TZDate(instant.getTime(), TZ)
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}`
}

/** Local (Europe/Warsaw) wall-clock time of an instant. */
export function localTime(instant: Date): HHMM {
  const z = new TZDate(instant.getTime(), TZ)
  return `${pad(z.getHours())}:${pad(z.getMinutes())}`
}

/**
 * The instant at which the Warsaw wall clock shows `time` on `date`.
 * A non-existent time (spring forward) moves forward by the gap; an ambiguous
 * time (fall back) resolves to its first occurrence.
 */
export function zonedInstant(date: ISODate, time: HHMM): Date {
  const [y, m, d] = parseDate(date)
  const [hh, mm] = time.split(':').map(Number)
  const candidate = new TZDate(y, m - 1, d, hh, mm, TZ).getTime()
  // On the fall-back day the same wall-clock time happens twice; prefer the earlier one.
  const hourEarlier = new Date(candidate - 3_600_000)
  if (localDate(hourEarlier) === date && localTime(hourEarlier) === time) return hourEarlier
  return new Date(candidate)
}

/** ISO weekday of a calendar date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: ISODate): number {
  const [y, m, d] = parseDate(date)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return day === 0 ? 7 : day
}

/** Calendar arithmetic on a date (independent of DST). */
export function addDays(date: ISODate, n: number): ISODate {
  const [y, m, d] = parseDate(date)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** The instant of local midnight at the start of `date`. */
export function startOfLocalDay(date: ISODate): Date {
  return zonedInstant(date, '00:00')
}
