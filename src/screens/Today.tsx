import { useState } from 'react'
import { isExpired } from '@domain/expiry.ts'
import { plannedDosesForDate } from '@domain/schedule.ts'
import { canUndo, doseStatus, findEvent } from '@domain/status.ts'
import { localDate } from '@domain/time.ts'
import { Banner } from '../components/Banner.tsx'
import { DoseRow } from '../components/DoseRow.tsx'
import type { FamilyApi, FamilySnapshot } from '../data/api.ts'
import { fmtDayHeading, fmtTime } from '../lib/format.ts'

type Props = { snap: FamilySnapshot; api: FamilyApi; online: boolean; now: Date; reload: () => Promise<void> }

export function Today({ snap, api, online, now, reload }: Props) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set()) // doses being saved right now
  const busy = (key: string, on: boolean) => setPending((p) => {
    const n = new Set(p)
    if (on) n.add(key)
    else n.delete(key)
    return n
  })
  const today = localDate(now)
  const doses = plannedDosesForDate(today, snap.medications, snap.schedules)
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
                return (
                  <DoseRow key={`${d.medicationId}-${d.scheduledFor}`} time={d.localTime} med={med}
                    status={doseStatus(d, event, now)} event={event} byName={byName}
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

      {expiredItems.map((i) => (
        <Banner key={i.id} kind="warn">⚠ Apteczka: {i.name} – termin ważności minął</Banner>
      ))}
    </main>
  )
}
