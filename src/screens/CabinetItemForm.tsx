import { useState } from 'react'
import { TAG_SUGGESTIONS } from '@domain/expiry.ts'
import type { CabinetItem } from '@domain/types.ts'
import type { FamilyApi } from '../data/api.ts'
import { TagInput } from '../components/TagInput.tsx'

type Props = {
  api: FamilyApi
  item: CabinetItem | null // null = new
  tagsInUse: string[]
  onDone: () => void
  reload: () => Promise<void>
}

export function CabinetItemForm({ api, item, tagsInUse, onDone, reload }: Props) {
  const [name, setName] = useState(item?.name ?? '')
  const [expiresOn, setExpiresOn] = useState(item?.expiresOn ?? '')
  const [tags, setTags] = useState<string[]>(item?.tags ?? [])
  const [note, setNote] = useState(item?.note ?? '')
  const [errors, setErrors] = useState<string[]>([])
  const [saveError, setSaveError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true)
    setSaveError('')
    try {
      await action()
      await reload()
      onDone()
    } catch {
      setSaveError(failure)
    } finally { setBusy(false) }
  }

  function save() {
    const e: string[] = []
    if (!name.trim()) e.push('Podaj nazwę')
    if (!expiresOn) e.push('Podaj datę ważności')
    setErrors(e)
    if (e.length > 0) return
    void run(() => api.saveCabinetItem({ ...(item ? { id: item.id } : {}), name: name.trim(), expiresOn, tags, note: note.trim() || null }),
      'Nie udało się zapisać. Sprawdź połączenie i spróbuj ponownie.')
  }

  return (
    <main>
      <h2>{item ? 'Edytuj pozycję' : 'Nowa pozycja w apteczce'}</h2>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); save() }}>
        <label>Nazwa
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="np. Nurofen (syrop)" />
        </label>
        <label>Data ważności
          <input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
        </label>
        <TagInput value={tags} onChange={setTags} suggestions={[...TAG_SUGGESTIONS, ...tagsInUse]} />
        <label>Notatka
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="np. otwarte 3.12" />
        </label>
        {errors.map((e) => <p key={e} className="error">{e}</p>)}
        {saveError && <p className="error">{saveError}</p>}
        <button type="submit" disabled={busy}>Zapisz</button>
        <button type="button" className="secondary" onClick={onDone} disabled={busy}>Anuluj</button>
      </form>

      {item && !confirmDelete && (
        <button type="button" className="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>Usuń</button>
      )}
      {item && confirmDelete && (
        <div className="card">
          <p>{`Usunąć ${item.name} z apteczki?`}</p>
          <div className="row">
            <button type="button" className="danger" disabled={busy}
              onClick={() => void run(() => api.deleteCabinetItem(item.id), 'Nie udało się usunąć. Sprawdź połączenie i spróbuj ponownie.')}>Tak, usuń</button>
            <button type="button" className="secondary" onClick={() => setConfirmDelete(false)} disabled={busy}>Anuluj</button>
          </div>
        </div>
      )}
    </main>
  )
}
