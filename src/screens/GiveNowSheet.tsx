import { useMemo, useState } from 'react'
import { isExpired } from '@domain/expiry.ts'
import { formatRemaining, prnCheck, sameMedicine } from '@domain/prn.ts'
import { localDate } from '@domain/time.ts'
import type { Child } from '@domain/types.ts'
import type { FamilyApi, FamilySnapshot } from '../data/api.ts'
import { fmtTime } from '../lib/format.ts'

type Props = { snap: FamilySnapshot; api: FamilyApi; now: Date; onClose: () => void; reload: () => Promise<void> }
type Choice = { medicationId: string | null; cabinetItemId: string | null; name: string; dose: string; expired: boolean;
  limits: { minIntervalMinutes: number | null; maxPerDay: number | null } }

const AGO = [{ label: 'Teraz', min: 0 }, { label: '15 min temu', min: 15 }, { label: '30 min temu', min: 30 }, { label: '1 h temu', min: 60 }]

export function GiveNowSheet({ snap, api, now, onClose, reload }: Props) {
  const [child, setChild] = useState<Child | null>(snap.children.length === 1 ? snap.children[0] : null)
  const [choice, setChoice] = useState<Choice | null>(null)
  const [dose, setDose] = useState('')
  const [ago, setAgo] = useState(0)
  const [warnings, setWarnings] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const today = localDate(now)

  const history = (c: Child, ch: Pick<Choice, 'medicationId' | 'cabinetItemId'>) =>
    snap.prnDoses.filter((p) => p.childId === c.id && sameMedicine(p, ch.medicationId, ch.cabinetItemId))

  const choices = useMemo<Choice[]>(() => {
    if (!child) return []
    const prnMeds = snap.medications.filter((m) => m.isPrn && m.childId === child.id && m.endedAt === null)
    // A cabinet item linked to one of these medicines is offered only as that medicine, so its limits always apply.
    const linked = new Set(prnMeds.map((m) => m.cabinetItemId).filter((id) => id !== null))
    const meds = prnMeds.map((m) => {
      const item = snap.cabinetItems.find((i) => i.id === m.cabinetItemId)
      return { medicationId: m.id, cabinetItemId: null, name: m.name, dose: m.dose, expired: !!item && isExpired(item, today),
        limits: { minIntervalMinutes: m.minIntervalMinutes, maxPerDay: m.maxPerDay } }
    })
    const items = snap.cabinetItems.filter((i) => !linked.has(i.id)).sort((a, b) => a.name.localeCompare(b.name, 'pl')).map((i) => ({
      medicationId: null, cabinetItemId: i.id, name: i.name, dose: '', expired: isExpired(i, today),
      limits: { minIntervalMinutes: null, maxPerDay: null },
    }))
    return [...meds, ...items]
  }, [child, snap, today])

  function pick(c: Choice) {
    const last = history(child!, c).sort((a, b) => b.givenAt.localeCompare(a.givenAt))[0]
    setChoice(c)
    setDose(last?.dose ?? c.dose)
    setAgo(0)
    setWarnings(null)
    setError('')
  }

  const givenAt = () => new Date(now.getTime() - ago * 60_000)

  async function save() {
    setBusy(true)
    try {
      await api.givePrn({ childId: child!.id, medicationId: choice!.medicationId, cabinetItemId: choice!.cabinetItemId,
        name: choice!.name, dose: dose.trim(), givenAt: givenAt().toISOString() })
      await reload()
      onClose()
    } catch {
      setError('Nie udało się zapisać. Sprawdź połączenie i spróbuj ponownie.')
    } finally { setBusy(false) }
  }

  async function trySave() {
    if (!dose.trim()) return setError('Podaj dawkę')
    // The screen may have missed an update from the other phone: check against the latest doses.
    setBusy(true)
    setError('')
    let fresh: FamilySnapshot
    try {
      fresh = await api.loadAll()
    } catch {
      setBusy(false)
      return setError('Nie udało się sprawdzić ostatnich dawek. Sprawdź połączenie i spróbuj ponownie.')
    }
    setBusy(false)
    const at = givenAt()
    const latest = fresh.prnDoses.filter((p) => p.childId === child!.id && sameMedicine(p, choice!.medicationId, choice!.cabinetItemId))
    const check = prnCheck(choice!.limits, latest, at)
    const who = (id: string | null) => fresh.members.find((m) => m.id === id)?.displayName ?? '—'
    const w: string[] = []
    if (check.tooSoon && check.lastDose) {
      w.push(`Ostatnia dawka: ${fmtTime(check.lastDose.givenAt)} (${who(check.lastDose.byMemberId)}), ` +
        `${formatRemaining(at.getTime() - Date.parse(check.lastDose.givenAt))} temu. ` +
        `Minimalny odstęp: ${formatRemaining(choice!.limits.minIntervalMinutes! * 60_000)}. Na pewno podać?`)
    }
    if (check.overDailyLimit) {
      w.push(`W ciągu ostatnich 24 h podano już ${check.countLast24h} z ${choice!.limits.maxPerDay} dawek. Na pewno podać?`)
    }
    if (w.length > 0) setWarnings(w)
    else void save()
  }

  return (
    <div className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Podaj teraz">
        <h2>Podaj teraz</h2>
        {!child && (
          <ul className="plain-list">
            {snap.children.map((c) => (
              <li key={c.id}><button type="button" className="choice" onClick={() => setChild(c)}>
                <span className="dot" style={{ background: c.color }} aria-hidden="true" /> {c.name}
              </button></li>
            ))}
          </ul>
        )}
        {child && !choice && (
          <>
            {choices.length === 0 && <p className="muted">Brak leków doraźnych i pozycji w apteczce. Dodaj je w zakładce Leki lub Apteczka.</p>}
            <ul className="plain-list">
              {choices.map((c) => (
                <li key={c.medicationId ?? c.cabinetItemId}>
                  <button type="button" className="choice" onClick={() => pick(c)}>
                    {c.name}{c.expired ? ' · ⚠ Przeterminowany' : ''}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {child && choice && !warnings && (
          <div className="form">
            <p><strong>{child.name}</strong> · {choice.name}{choice.expired && <span className="warn"> · ⚠ Przeterminowany</span>}</p>
            <label>
              Dawka
              <input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="np. 5 ml" />
            </label>
            <fieldset className="chips">
              <legend>Kiedy podano?</legend>
              {AGO.map((a) => (
                <button key={a.min} type="button" className={ago === a.min ? 'chip selected' : 'chip'} aria-pressed={ago === a.min}
                  onClick={() => setAgo(a.min)}>{a.label}</button>
              ))}
            </fieldset>
            {error && <p className="error" role="alert">{error}</p>}
            <button type="button" disabled={busy} onClick={() => void trySave()}>Zapisz</button>
          </div>
        )}
        {warnings && (
          <div className="form">
            {warnings.map((w) => <p key={w} className="banner banner-warn">{w}</p>)}
            {error && <p className="error" role="alert">{error}</p>}
            <button type="button" className="danger" disabled={busy} onClick={() => void save()}>Tak, podaj</button>
          </div>
        )}
        <button type="button" className="secondary" onClick={onClose}>Anuluj</button>
      </div>
    </div>
  )
}
