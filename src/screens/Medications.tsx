import { useState } from 'react'
import { localDate } from '@domain/time.ts'
import type { Medication, Schedule } from '@domain/types.ts'
import type { FamilyApi, FamilySnapshot } from '../data/api.ts'
import { MedicationForm, WEEKDAYS } from './MedicationForm.tsx'

type Props = { snap: FamilySnapshot; api: FamilyApi; now: Date; reload: () => Promise<void> }

const openSchedule = (snap: FamilySnapshot, medId: string): Schedule | null =>
  snap.schedules.find((s) => s.medicationId === medId && s.validTo === null) ?? null

/** 'codziennie 08:00, 20:00', 'pn, śr · 08:00', 'w razie potrzeby'; plus ' · do 24.12' when an end date is set. */
export function planSummary(m: Medication, s: Schedule | null): string {
  if (m.isPrn) return 'w razie potrzeby'
  if (!s) return 'brak planu'
  const days = s.weekdays ? s.weekdays.map((d) => WEEKDAYS[d - 1]).join(', ') : null
  const when = s.anytime ? `w ciągu dnia${s.remindAt ? `, przypomnienie ${s.remindAt}` : ''}` : s.times.join(', ')
  const base = days ? `${days} · ${when}` : s.anytime ? `codziennie · ${when}` : `codziennie ${when}`
  if (!s.endDate) return base
  const [, mm, dd] = s.endDate.split('-')
  return `${base} · do ${dd}.${mm}`
}

export function Medications({ snap, api, now, reload }: Props) {
  const [editing, setEditing] = useState<Medication | 'new' | null>(null)
  const today = localDate(now)

  if (editing) {
    const med = editing === 'new' ? null : editing
    return <MedicationForm snap={snap} api={api} today={today} medication={med}
      schedule={med ? openSchedule(snap, med.id) : null} onDone={() => setEditing(null)} reload={reload} />
  }

  const byName = (a: Medication, b: Medication) => a.name.localeCompare(b.name, 'pl')
  const active = snap.medications.filter((m) => m.endedAt === null).sort(byName)
  const ended = snap.medications.filter((m) => m.endedAt !== null).sort(byName)
  const many = snap.children.length > 1

  const groups = (list: Medication[], clickable: boolean) => snap.children.map((c) => {
    const meds = list.filter((m) => m.childId === c.id)
    if (meds.length === 0) return null
    return (
      <div key={c.id}>
        {many && <h3 className="row"><span className="dot" style={{ background: c.color }} aria-hidden="true" /> {c.name}</h3>}
        <ul className="plain-list">
          {meds.map((m) => {
            const body = (
              <span className="med-row">
                <span className="med-name">{m.name} · {m.dose}</span>
                <span className="muted">{planSummary(m, openSchedule(snap, m.id))}</span>
              </span>
            )
            return (
              <li key={m.id}>
                {clickable
                  ? <button type="button" className="choice" onClick={() => setEditing(m)}>{body}</button>
                  : <div className="card">{body}</div>}
              </li>
            )
          })}
        </ul>
      </div>
    )
  })

  return (
    <main>
      <h2>Leki i suplementy</h2>
      {snap.children.length === 0 && <p className="muted">Najpierw dodaj domownika w Ustawieniach.</p>}
      <section aria-labelledby="meds-active">
        <h3 id="meds-active">Aktualne</h3>
        {active.length === 0 && <p className="muted">Brak leków. Dodaj pierwszy przyciskiem poniżej.</p>}
        {groups(active, true)}
      </section>
      {snap.children.length > 0 && (
        <button type="button" className="give-now" onClick={() => setEditing('new')}>+ Dodaj lek</button>
      )}
      {ended.length > 0 && (
        <section aria-labelledby="meds-ended">
          <h3 id="meds-ended">Zakończone</h3>
          {groups(ended, false)}
        </section>
      )}
    </main>
  )
}
