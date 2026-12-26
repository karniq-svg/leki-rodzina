import { useEffect, useState } from 'react'
import { filterCabinet, isExpired } from '@domain/expiry.ts'
import { localDate } from '@domain/time.ts'
import type { CabinetItem } from '@domain/types.ts'
import type { FamilyApi, FamilySnapshot } from '../data/api.ts'
import { fmtDate } from '../lib/format.ts'
import { CabinetItemForm } from './CabinetItemForm.tsx'

type Props = { snap: FamilySnapshot; api: FamilyApi; now: Date; reload: () => Promise<void> }

export function Cabinet({ snap, api, now, reload }: Props) {
  const [editing, setEditing] = useState<CabinetItem | 'new' | null>(null)
  const [text, setText] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [other, setOther] = useState(false) // the „Pozostałe” chip: items without tags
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

  const shown = filterCabinet(snap.cabinetItems, {
    text, tag: tag !== null && tagsInUse.includes(tag) ? tag : null, untagged: other && showOther,
  })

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
          {tagsInUse.length > 0 && (
            <div className="chips" role="group" aria-label="Tagi">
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
          {shown.length === 0 && <p className="muted">Nic nie znaleziono.</p>}
          <ul className="plain-list" aria-label="Apteczka">
            {shown.map((i) => {
              const expired = isExpired(i, today)
              return (
                <li key={i.id} className={expired ? 'expired' : undefined}>
                  <button type="button" className="choice item-row" onClick={() => setEditing(i)}>
                    <span className="item-name">{i.name}</span>
                    <span className={expired ? 'item-date bad' : 'item-date muted'}>
                      {expired && <strong>Przeterminowany</strong>}
                      {expired && ' · '}
                      {`ważny do ${fmtDate(i.expiresOn)}`}
                    </span>
                    {i.tags.length > 0 && (
                      <span className="item-tags">{i.tags.map((t) => <span key={t} className="tag-pill">{t}</span>)}</span>
                    )}
                    {i.note && <span className="muted">{i.note}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <button type="button" className="give-now" onClick={() => setEditing('new')}>+ Dodaj do apteczki</button>
    </main>
  )
}
