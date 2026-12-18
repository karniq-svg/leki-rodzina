import { localTime, TZ } from '@domain/time.ts'
import type { HHMM, ISODate } from '@domain/types.ts'

export const fmtTime = (iso: string): HHMM => localTime(new Date(iso))

const noon = (date: ISODate) => new Date(`${date}T12:00:00Z`)

/** 'czwartek, 18 grudnia' */
export function fmtDayHeading(date: ISODate): string {
  return new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).format(noon(date))
}

/** '12.01.2027' */
export function fmtDate(date: ISODate): string {
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}
