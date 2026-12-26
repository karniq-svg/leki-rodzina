import { useEffect, useState } from 'react'
import { cabinetLastUsed, filterCabinet, isExpired, sortCabinet, type CabinetSort } from '@domain/expiry.ts'
import { localDate } from '@domain/time.ts'
import type { CabinetItem } from '@domain/types.ts'
import type { FamilyApi, FamilySnapshot } from '../data/api.ts'
import { fmtDate } from '../lib/format.ts'
import { CabinetItemForm } from './CabinetItemForm.tsx'

type Props = { snap: FamilySnapshot; api: FamilyApi; now: Date; reload: () => Promise<void> }

const SORTS: { key: CabinetSort; label: string }[] = [
  { key: 'expiry', label: 'Ważność' },
  { key: 'name', label: 'A–Z' },
  { key: 'purpose', label: 'Przeznaczenie' },
  { key: 'recent', label: 'Ostatnio używane' },
]
const SORT_KEY = 'leki.cabinetSort' // remembered per phone

function storedSort(): CabinetSort {
  try {
    const v = localStorage.getItem(SORT_KEY)
    return SORTS.some((s) => s.key === v) ? (v as CabinetSort) : 'expiry'
  } catch { return 'expiry' }
}

const fmtDayMonth = (iso: string) => fmtDate(localDate(new Date(iso))).slice(0, 5)

export function Cabinet({ snap, api, now, reload }: Props) {
  const [editing, setEditing] = useState<CabinetItem | 'new' | null>(null)
  const [text, setText] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [other, setOther] = useState(false) // the „Pozostałe” chip: items without tags
  const [sort, setSortState] = useState<CabinetSort>(storedSort)
  const setSort = (s: CabinetSort) => {
    setSortState(s)
    try { localStorage.setItem(SORT_KEY, s) } catch { /* private mode: not remembered */ }
  }
  const today = localDate(now)
  const tagsInUse = [...new Set(snap.cabinetItems.flatMap((i) => i.tags))].sort((a, b) => a.localeCompare(b, 'pl'))
  const untaggedCount = snap.cabinetItems.filter((i) => i.tags.length === 0).length
  const showOther = untaggedCount > 0 && tagsInUse.length > 0 // with no tags at all it would just be the whole list
  // Once the chip has gone, its filter is off: a later untagged item must not switch it back on.
  useEffect(() => { if (!showOther) setOther(false) }, [showOther])

  if (editing) {
    return <CabinetItemForm api={api} item={editing === 'new' ? null : editing} tagsInUse={tagsInUse}
      onDone={() => setEditing(null)} reload={reload} />
  }

  const lastUsed = cabinetLastUsed(snap.cabinetItems, snap.medications, snap.events, snap.prnDoses)
  const shown = sortCabinet(filterCabinet(snap.cabinetItems, {
    text, tag: tag !== null && tagsInUse.includes(tag) ? tag : null, untagged: other && showOther,
  }), sort, lastUsed)

  return (
    <main>
      <h2>Apteczka</h2>
      {snap.cabinetItems.length === 0 ? (
        <p className="muted">Apteczka jest pusta. Dodaj pierwszy lek przyciskiem poniżej.</p>
      ) : (
        <>
          <label>Szukaj
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="np. nurofen" />
          </label>
          <label className="sort-row">
            <span aria-hidden="true">Sortuj:</span>
            <select aria-label="Sortuj" value={sort} onChange={(e) => setSort(e.target.value as CabinetSort)}>
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          {shown.length === 0 && <p className="muted">Nic nie znaleziono.</p>}
          <ul className="plain-list" aria-label="Apteczka">
            {shown.map((i) => {
              const expired = isExpired(i, today)
              return (
                <li key={i.id} className={expired ? 'expired' : undefined}>
                  <button type="button" className="choice item-row" onClick={() => setEditing(i)}>
                    <span className="item-line">
                      <span className="item-name">{i.name}</span>
                      <span className={expired ? 'item-date bad' : 'item-date muted'}>
                        {expired && <span className="sr-only">Przeterminowany</span>}
                        {sort === 'recent' && lastUsed.has(i.id) && <span>{`użyty ${fmtDayMonth(lastUsed.get(i.id)!)} · `}</span>}
                        {expired && <span aria-hidden="true">⚠ </span>}
                        <span>{`do ${fmtDate(i.expiresOn)}`}</span>
                      </span>
                    </span>
                    {i.tags.length > 0 && (
                      <span className="item-tags">{i.tags.map((t) => <span key={t} className="tag-pill">{t}</span>)}</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          {tagsInUse.length > 0 && (
            <div className="chips small" role="group" aria-label="Tagi">
              {tagsInUse.map((t) => (
                <button key={t} type="button" className={`chip${tag === t ? ' selected' : ''}`} aria-pressed={tag === t}
                  onClick={() => { setTag(tag === t ? null : t); setOther(false) }}>{t}</button>
              ))}
              {showOther && (
                <button type="button" className={`chip${other ? ' selected' : ''}`} aria-pressed={other}
                  onClick={() => { setOther(!other); setTag(null) }}>{`Pozostałe (${untaggedCount})`}</button>
              )}
            </div>
          )}
        </>
      )}
      <button type="button" className="give-now" onClick={() => setEditing('new')}>+ Dodaj do apteczki</button>
    </main>
  )
}
