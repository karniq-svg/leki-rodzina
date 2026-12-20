import { useEffect, useState } from 'react'
import { isExpired } from '@domain/expiry.ts'
import { formatRemaining, prnCheck, sameMedicine } from '@domain/prn.ts'
import { carriedOverDoses, plannedDosesForDate } from '@domain/schedule.ts'
import { canUndo, doseStatus, findEvent } from '@domain/status.ts'
import { localDate } from '@domain/time.ts'
import { Banner } from '../components/Banner.tsx'
import { pushState } from '../lib/push.ts'
import { DoseRow } from '../components/DoseRow.tsx'
import type { FamilyApi, FamilySnapshot } from '../data/api.ts'
import { fmtDayHeading, fmtTime } from '../lib/format.ts'
import { GiveNowSheet } from './GiveNowSheet.tsx'

type Props = { snap: FamilySnapshot; api: FamilyApi; online: boolean; now: Date; reload: () => Promise<void> }

export function Today({ snap, api, online, now, reload }: Props) {
  const [message, setMessage] = useState('')
  const [giving, setGiving] = useState(false)
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set()) // doses being saved right now
  const [pushOff, setPushOff] = useState(false)
  useEffect(() => {
    let alive = true
    pushState().then((s) => { if (alive) setPushOff(s !== 'on') }, () => { if (alive) setPushOff(true) })
    return () => { alive = false }
  }, [])
  const busy = (key: string, on: boolean) => setPending((p) => {
    const n = new Set(p)
    if (on) n.add(key)
    else n.delete(key)
    return n
  })
  const today = localDate(now)
  // Yesterday's late-evening doses stay here for a few hours after midnight, so they can still be marked.
  const carried = new Set(carriedOverDoses(now, snap.medications, snap.schedules).map((d) => `${d.medicationId}-${d.scheduledFor}`))
  const doses = [...carriedOverDoses(now, snap.medications, snap.schedules), ...plannedDosesForDate(today, snap.medications, snap.schedules)]
  const medById = new Map(snap.medications.map((m) => [m.id, m]))
  const byName = (id: string | null) => snap.members.find((m) => m.id === id)?.displayName ?? '—'
  const expiredItems = snap.cabinetItems.filter((i) => isExpired(i, today))
  const expiredIds = new Set(expiredItems.map((i) => i.id))

  async function mark(medicationId: string, scheduledFor: string, status: 'given' | 'skipped') {
    const key = `${medicationId}-${scheduledFor}`
    if (pending.has(key)) return
    busy(key, true)
    setMessage('')
    try {
      const r = await api.markDose(medicationId, scheduledFor, status)
      if (!r.ok) {
        const verb = r.conflict.status === 'given' ? 'podana' : 'pominięta'
        setMessage(`Ta dawka została już ${verb} przez ${byName(r.conflict.byMemberId)} o ${fmtTime(r.conflict.at)}`)
      }
    } catch {
      setMessage('Nie udało się zapisać. Sprawdź połączenie i spróbuj ponownie.')
    }
    await reload()
    busy(key, false)
  }

  async function undo(eventId: string) {
    setMessage('')
    try { await api.undoDose(eventId) } catch { setMessage('Nie udało się cofnąć.') }
    await reload()
  }

  return (
    <main>
      <h2>Dziś, {fmtDayHeading(today)}</h2>
      {pushOff && <Banner kind="info">Powiadomienia są wyłączone na tym telefonie. Włącz je w Ustawieniach.</Banner>}
      {!online && <Banner kind="warn">Brak połączenia – nie można teraz oznaczać dawek</Banner>}
      {message && <Banner kind="error">{message}</Banner>}

      {doses.length === 0 && <p className="muted">Na dziś nie ma zaplanowanych dawek.</p>}
      {snap.children.map((child) => {
        const mine = doses.filter((d) => d.childId === child.id)
        if (mine.length === 0) return null
        return (
          <section key={child.id} className="child-block">
            <h3 className="row"><span className="dot" style={{ background: child.color }} aria-hidden="true" />{child.name}</h3>
            <ul className="plain-list">
              {mine.map((d) => {
                const med = medById.get(d.medicationId)!
                const event = findEvent(d, snap.events)
                const fromYesterday = carried.has(`${d.medicationId}-${d.scheduledFor}`)
                const status = doseStatus(d, event, now)
                return (
                  <DoseRow key={`${d.medicationId}-${d.scheduledFor}`} time={d.anytime ? 'w ciągu dnia' : fromYesterday ? `wczoraj ${d.localTime}` : d.localTime} med={med}
                    status={fromYesterday && status === 'missed' ? 'late' : status} event={event} byName={byName}
                    expiredWarning={med.cabinetItemId !== null && expiredIds.has(med.cabinetItemId)}
                    actions={{
                      online: online && !pending.has(`${d.medicationId}-${d.scheduledFor}`),
                      canUndo: !!event && event.byMemberId === snap.me.id && canUndo(event.at, now),
                      onMark: (s) => void mark(d.medicationId, d.scheduledFor, s),
                      onUndo: () => event && void undo(event.id),
                    }} />
                )
              })}
            </ul>
          </section>
        )
      })}

      <PrnSection snap={snap} now={now} online={online} onUndo={async (id) => {
        try { await api.undoPrn(id) } catch { setMessage('Nie udało się cofnąć.') }
        await reload()
      }} />
      <button type="button" className="give-now" disabled={!online} onClick={() => setGiving(true)}>💊 Podaj teraz</button>
      {giving && <GiveNowSheet snap={snap} api={api} now={now} reload={reload} onClose={() => setGiving(false)} />}

      {expiredItems.map((i) => (
        <Banner key={i.id} kind="warn">⚠ Apteczka: {i.name} – termin ważności minął</Banner>
      ))}
    </main>
  )
}

const DAY_MS = 86_400_000

/** As-needed doses of the last 24 hours, newest first, with the wait until the next one where an interval is set. */
function PrnSection({ snap, now, online, onUndo }: { snap: FamilySnapshot; now: Date; online: boolean; onUndo: (id: string) => Promise<void> }) {
  const recent = snap.prnDoses
    .filter((p) => now.getTime() - Date.parse(p.givenAt) < DAY_MS)
    .sort((a, b) => b.givenAt.localeCompare(a.givenAt))
  if (recent.length === 0) return null
  const byName = (id: string | null) => snap.members.find((m) => m.id === id)?.displayName ?? '—'
  const childName = (id: string) => snap.children.find((c) => c.id === id)?.name ?? ''
  const seen = new Set<string>()
  return (
    <section>
      <h3>Podane doraźnie (24 h)</h3>
      <ul className="plain-list">
        {recent.map((p) => {
          const key = `${p.childId}|${p.medicationId ?? p.cabinetItemId}`
          const latest = !seen.has(key)
          seen.add(key)
          const med = snap.medications.find((m) => m.id === p.medicationId)
          let wait: string | null = null
          if (latest && med?.minIntervalMinutes) {
            const history = snap.prnDoses.filter((x) => x.childId === p.childId && sameMedicine(x, p.medicationId, p.cabinetItemId))
            const check = prnCheck(med, history, now)
            wait = check.tooSoon && check.nextPossibleAt
              ? `⏱ następna możliwa za ${formatRemaining(check.nextPossibleAt.getTime() - now.getTime())}`
              : 'można podać'
          }
          const own = p.byMemberId === snap.me.id && now.getTime() - Date.parse(p.createdAt) < 10 * 60_000
          return (
            <li key={p.id} className="card prn">
              {snap.children.length > 1 && <span className="muted">{childName(p.childId)} · </span>}
              <span>{`${fmtTime(p.givenAt)} ${p.name} ${p.dose} – ${byName(p.byMemberId)}`}</span>
              {wait && <p className="wait">{wait}</p>}
              {own && <button type="button" className="link" disabled={!online} onClick={() => void onUndo(p.id)}>Cofnij</button>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
