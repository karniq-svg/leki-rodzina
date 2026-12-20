import { useState } from 'react'
import { plannedDosesForDate } from '@domain/schedule.ts'
import { dayStatus, doseStatus, findEvent } from '@domain/status.ts'
import { isExpired } from '@domain/expiry.ts'
import { addDays, isoWeekday, localDate } from '@domain/time.ts'
import type { ISODate } from '@domain/types.ts'
import type { FamilySnapshot } from '../data/api.ts'
import { DoseRow } from '../components/DoseRow.tsx'
import { fmtDayHeading, fmtTime } from '../lib/format.ts'

type Props = { snap: FamilySnapshot; now: Date }

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień']
const DAY_HEADERS = ['pn', 'wt', 'śr', 'cz', 'pt', 'so', 'nd']

const pad = (n: number) => String(n).padStart(2, '0')

/** All dates of a month: year y, month m (1–12). */
function monthDates(y: number, m: number): ISODate[] {
  const first = `${y}-${pad(m)}-01`
  const out: ISODate[] = []
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) out.push(d)
  return out
}

export function Calendar({ snap, now }: Props) {
  const today = localDate(now)
  const [month, setMonth] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })
  const [selected, setSelected] = useState<ISODate>(today)
  const [childFilter, setChildFilter] = useState<string | null>(null) // null = all children

  const shownChildren = snap.children.filter((c) => childFilter === null || c.id === childFilter)
  const meds = snap.medications.filter((m) => shownChildren.some((c) => c.id === m.childId))
  const planned = (date: ISODate) => plannedDosesForDate(date, meds, snap.schedules)
  const byName = (id: string | null) => snap.members.find((m) => m.id === id)?.displayName ?? '—'

  const dates = monthDates(month.y, month.m)
  const shift = (n: number) => setMonth(({ y, m }) => {
    const i = y * 12 + (m - 1) + n
    return { y: Math.floor(i / 12), m: (i % 12) + 1 }
  })

  // Rows of 7 cells, Monday first; empty cells before the 1st and after the last day.
  const lead = isoWeekday(dates[0]) - 1
  const cells: (ISODate | null)[] = [...Array<null>(lead).fill(null), ...dates]
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))

  const dayDoses = planned(selected)
  const dayPrn = snap.prnDoses
    .filter((p) => localDate(new Date(p.givenAt)) === selected && shownChildren.some((c) => c.id === p.childId))
    .sort((a, b) => a.givenAt.localeCompare(b.givenAt))
  const heading = fmtDayHeading(selected)

  return (
    <main>
      <h2>Kalendarz</h2>
      {snap.children.length > 1 && (
        <div className="chips" role="group" aria-label="Domownik">
          <button type="button" className={`chip${childFilter === null ? ' selected' : ''}`} aria-pressed={childFilter === null}
            onClick={() => setChildFilter(null)}>Wszystkie</button>
          {snap.children.map((c) => (
            <button key={c.id} type="button" className={`chip${childFilter === c.id ? ' selected' : ''}`} aria-pressed={childFilter === c.id}
              onClick={() => setChildFilter(c.id)}>{c.name}</button>
          ))}
        </div>
      )}

      <div className="row month-nav">
        <button type="button" className="secondary" aria-label="Poprzedni miesiąc" onClick={() => shift(-1)}>‹</button>
        <h3 className="grow">{`${MONTHS[month.m - 1]} ${month.y}`}</h3>
        <button type="button" className="secondary" aria-label="Następny miesiąc" onClick={() => shift(1)}>›</button>
      </div>

      <table className="month">
        <thead>
          <tr>{DAY_HEADERS.map((d) => <th key={d} scope="col">{d}</th>)}</tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((date, col) => {
                if (!date) return <td key={col} />
                const status = dayStatus(date, planned(date), snap.events, now)
                return (
                  <td key={col}>
                    <button type="button" data-status={status} data-col={col + 1}
                      className={`day${date === selected ? ' selected' : ''}${date === today ? ' today' : ''}`}
                      aria-pressed={date === selected} onClick={() => setSelected(date)}>
                      {Number(date.slice(8))}
                      <span className={`day-dot ${status}`} aria-hidden="true" />
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <section aria-label={heading}>
        <h3>{heading}</h3>
        {dayDoses.length === 0 && dayPrn.length === 0 && <p className="muted">Brak dawek tego dnia.</p>}
        {shownChildren.map((c) => {
          const doses = dayDoses.filter((d) => d.childId === c.id)
          if (doses.length === 0) return null
          return (
            <div key={c.id}>
              {snap.children.length > 1 && <h3 className="row"><span className="dot" style={{ background: c.color }} aria-hidden="true" /> {c.name}</h3>}
              <ul className="plain-list">
                {doses.map((d) => {
                  const med = snap.medications.find((m) => m.id === d.medicationId)!
                  const event = findEvent(d, snap.events)
                  const item = snap.cabinetItems.find((i) => i.id === med.cabinetItemId)
                  return <DoseRow key={`${d.medicationId}-${d.scheduledFor}`} time={d.anytime ? 'w ciągu dnia' : d.localTime} med={med}
                    status={doseStatus(d, event, now)} event={event} byName={byName}
                    expiredWarning={!!item && isExpired(item, selected)} />
                })}
              </ul>
            </div>
          )
        })}
        {dayPrn.length > 0 && (
          <ul className="plain-list">
            {dayPrn.map((p) => (
              <li key={p.id} className="card prn">
                {snap.children.length > 1 && <span className="muted">{snap.children.find((c) => c.id === p.childId)?.name} · </span>}
                <span>{`${fmtTime(p.givenAt)} ${p.name} ${p.dose} – ${byName(p.byMemberId)} · doraźnie`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
