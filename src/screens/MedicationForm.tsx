import { useState } from 'react'
import type { HHMM, ISODate, Medication, Schedule } from '@domain/types.ts'
import type { FamilyApi, FamilySnapshot, MedicationInput, ScheduleInput } from '../data/api.ts'
import { Banner } from '../components/Banner.tsx'

type Props = {
  snap: FamilySnapshot
  api: FamilyApi
  today: ISODate
  medication: Medication | null // null = new
  schedule: Schedule | null // the open plan of the medication being edited
  onDone: () => void
  reload: () => Promise<void>
}

const UNITS = ['ml', 'tabl.', 'kr.', 'kaps.', 'sasz.'] // short, so all fit one row on a phone
export const WEEKDAYS = ['pn', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'] // index + 1 = ISO weekday

/** Polish decimal input: '6', '1,5' → number; '' → null; anything else → NaN. */
function parseNumber(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (t === '') return null
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

const sameList = <T,>(a: T[] | null, b: T[] | null) => JSON.stringify(a) === JSON.stringify(b)

export function MedicationForm({ snap, api, today, medication: med, schedule: sched, onDone, reload }: Props) {
  const [childId, setChildId] = useState(med?.childId ?? snap.children[0]?.id ?? '')
  const [name, setName] = useState(med?.name ?? '')
  const [kind, setKind] = useState<'lek' | 'suplement'>(med?.kind ?? 'lek')
  const [dose, setDose] = useState(med?.dose ?? '')
  const [isPrn, setIsPrn] = useState(med?.isPrn ?? false)
  const [anytime, setAnytime] = useState(sched?.anytime ?? false)
  const [remindAt, setRemindAt] = useState<string>(sched?.remindAt ?? '')
  const [times, setTimes] = useState<HHMM[]>(sched?.times?.length ? sched.times : [''])
  const [someDays, setSomeDays] = useState(sched?.weekdays != null)
  const [weekdays, setWeekdays] = useState<number[]>(sched?.weekdays ?? [])
  const [startDate, setStartDate] = useState<ISODate>(sched?.startDate ?? today)
  const [endDate, setEndDate] = useState<ISODate>(sched?.endDate ?? '')
  const [interval, setInterval] = useState(med?.minIntervalMinutes != null ? String(med.minIntervalMinutes / 60).replace('.', ',') : '')
  const [maxPerDay, setMaxPerDay] = useState(med?.maxPerDay != null ? String(med.maxPerDay) : '')
  const [note, setNote] = useState(med?.note ?? '')
  const [cabinetItemId, setCabinetItemId] = useState(med?.cabinetItemId ?? '')
  const [errors, setErrors] = useState<string[]>([])
  const [saveError, setSaveError] = useState('')
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [busy, setBusy] = useState(false)

  function validate(): string[] {
    const e: string[] = []
    if (!name.trim()) e.push('Podaj nazwę')
    if (!dose.trim()) e.push('Podaj dawkę')
    if (isPrn) {
      const h = parseNumber(interval)
      if (Number.isNaN(h) || h === 0) e.push('Minimalny odstęp: wpisz liczbę godzin, np. 6')
      const m = parseNumber(maxPerDay)
      if (Number.isNaN(m) || (m !== null && (!Number.isInteger(m) || m < 1))) e.push('Maks. dawek na dobę: wpisz liczbę całkowitą, np. 4')
    } else {
      if (!anytime && !times.some((t) => t)) e.push('Dodaj co najmniej jedną godzinę')
      if (someDays && weekdays.length === 0) e.push('Wybierz co najmniej jeden dzień')
      if (!startDate) e.push('Podaj datę początku')
      if (endDate && startDate && endDate < startDate) e.push('Data końca nie może być przed datą początku')
    }
    return e
  }

  function scheduleInput(): ScheduleInput | null {
    if (isPrn) return null
    const s: ScheduleInput = {
      times: anytime ? [] : [...new Set(times.filter((t) => t))].sort(),
      weekdays: someDays ? [...weekdays].sort((a, b) => a - b) : null,
      startDate, endDate: endDate || null,
      ...(anytime ? { anytime: true, remindAt: remindAt || null } : {}),
    }
    // Unchanged plan of an existing medicine: keep it, so nothing is re-planned.
    const unchanged = sched && sameList(s.times, sched.times) && sameList(s.weekdays, sched.weekdays) &&
      s.startDate === sched.startDate && s.endDate === sched.endDate &&
      !!s.anytime === !!sched.anytime && (s.remindAt ?? null) === (sched.remindAt ?? null)
    return unchanged ? null : s
  }

  async function save() {
    const e = validate()
    setErrors(e)
    if (e.length > 0) return
    const h = isPrn ? parseNumber(interval) : null
    const input: MedicationInput = {
      ...(med ? { id: med.id } : {}),
      childId, name: name.trim(), kind, dose: dose.trim(), note: note.trim() || null,
      cabinetItemId: cabinetItemId || null, isPrn,
      minIntervalMinutes: h === null ? null : Math.round(h * 60),
      maxPerDay: isPrn ? parseNumber(maxPerDay) : null,
      schedule: scheduleInput(),
    }
    setBusy(true)
    setSaveError('')
    try {
      await api.saveMedication(input)
      await reload()
      onDone()
    } catch {
      setSaveError('Nie udało się zapisać. Sprawdź połączenie i spróbuj ponownie.')
    } finally { setBusy(false) }
  }

  async function end() {
    setBusy(true)
    setSaveError('')
    try {
      await api.endMedication(med!.id)
      await reload()
      onDone()
    } catch {
      setSaveError('Nie udało się zakończyć. Sprawdź połączenie i spróbuj ponownie.')
    } finally { setBusy(false) }
  }

  const setTime = (i: number, v: string) => setTimes(times.map((t, j) => (j === i ? v : t)))
  const toggleDay = (d: number) => setWeekdays(weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d])
  const addUnit = (u: string) => setDose(dose.trim() ? `${dose.trim()} ${u}` : u)

  return (
    <main>
      <h2>{med ? 'Edytuj lek' : 'Nowy lek'}</h2>
      {med && !med.isPrn && <Banner kind="info">Zmiana planu obowiązuje od teraz. Historia podanych dawek się nie zmienia.</Banner>}
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
        <label>Dla kogo
          <select value={childId} onChange={(e) => setChildId(e.target.value)}>
            {snap.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Nazwa
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <fieldset className="chips">
          <legend>Rodzaj</legend>
          <label className="check"><input type="radio" name="kind" checked={kind === 'lek'} onChange={() => setKind('lek')} /> Lek</label>
          <label className="check"><input type="radio" name="kind" checked={kind === 'suplement'} onChange={() => setKind('suplement')} /> Suplement</label>
        </fieldset>
        <label>Dawka
          <input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="np. 5 ml" />
        </label>
        <div className="units" role="group" aria-label="Jednostka dawki">
          {UNITS.map((u) => <button key={u} type="button" className="chip" onClick={() => addUnit(u)}>{u}</button>)}
        </div>
        <label className="check">
          <input type="checkbox" checked={isPrn} onChange={(e) => setIsPrn(e.target.checked)} /> W razie potrzeby (doraźnie)
        </label>

        {isPrn ? (
          <>
            <p className="muted">Wartości wpisujesz Ty – aplikacja nie podpowiada dawkowania.</p>
            <label>Minimalny odstęp (godziny)
              <input inputMode="decimal" value={interval} onChange={(e) => setInterval(e.target.value)} />
            </label>
            <label>Maks. dawek na dobę
              <input inputMode="numeric" value={maxPerDay} onChange={(e) => setMaxPerDay(e.target.value)} />
            </label>
          </>
        ) : (
          <>
            <fieldset className="chips">
              <legend>Kiedy:</legend>
              <label className="check"><input type="radio" name="when" checked={!anytime} onChange={() => setAnytime(false)} /> O stałych godzinach</label>
              <label className="check"><input type="radio" name="when" checked={anytime} onChange={() => setAnytime(true)} /> O dowolnej porze dnia</label>
            </fieldset>
            {anytime ? (
              <label>Przypomnij, jeśli nie podano do (opcjonalnie)
                <input type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
              </label>
            ) : (
            <fieldset>
              <legend>Godziny</legend>
              {times.map((t, i) => (
                <div className="row" key={i}>
                  <input type="time" className="grow" aria-label={`Godzina ${i + 1}`} value={t} onChange={(e) => setTime(i, e.target.value)} />
                  {times.length > 1 && (
                    <button type="button" className="chip" aria-label={`Usuń godzinę ${i + 1}`}
                      onClick={() => setTimes(times.filter((_, j) => j !== i))}>✕</button>
                  )}
                </div>
              ))}
              <button type="button" className="chip" onClick={() => setTimes([...times, ''])}>+ Dodaj godzinę</button>
            </fieldset>
            )}
            <fieldset className="chips">
              <legend>Dni</legend>
              <label className="check"><input type="radio" name="days" checked={!someDays} onChange={() => setSomeDays(false)} /> Codziennie</label>
              <label className="check"><input type="radio" name="days" checked={someDays} onChange={() => setSomeDays(true)} /> Wybrane dni</label>
              {someDays && WEEKDAYS.map((d, i) => (
                <label key={d} className="check"><input type="checkbox" checked={weekdays.includes(i + 1)} onChange={() => toggleDay(i + 1)} /> {d}</label>
              ))}
            </fieldset>
            <label>Od
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            <label>Do (opcjonalnie)
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
          </>
        )}

        <label>Notatka
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="np. po jedzeniu" />
        </label>
        <label>Powiązanie z apteczką
          <select value={cabinetItemId} onChange={(e) => setCabinetItemId(e.target.value)}>
            <option value="">— brak —</option>
            {snap.cabinetItems.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </label>

        {errors.map((e) => <p key={e} className="error">{e}</p>)}
        {saveError && <p className="error">{saveError}</p>}
        <button type="submit" disabled={busy}>Zapisz</button>
        <button type="button" className="secondary" onClick={onDone} disabled={busy}>Anuluj</button>
      </form>

      {med && !confirmEnd && (
        <button type="button" className="danger" onClick={() => setConfirmEnd(true)} disabled={busy}>Zakończ przyjmowanie</button>
      )}
      {med && confirmEnd && (
        <div className="card">
          <p>Zakończyć przyjmowanie: {med.name}? Lek zniknie z planu od teraz, historia zostaje.</p>
          <div className="row">
            <button type="button" className="danger" onClick={() => void end()} disabled={busy}>Tak, zakończ</button>
            <button type="button" className="secondary" onClick={() => setConfirmEnd(false)} disabled={busy}>Anuluj</button>
          </div>
        </div>
      )}
    </main>
  )
}
