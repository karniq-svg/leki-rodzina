import { useState } from 'react'
import type { Child } from '@domain/types.ts'

export const CHILD_COLORS = ['#2B8FD6', '#7CC4F2', '#5B6CD6', '#2EB8A6', '#E8890C', '#D65B9A']

type Props = {
  children: Child[]
  onSave: (c: Omit<Child, 'id'> & { id?: string }) => Promise<void>
}

/** List of children with an inline form to add one or edit name and colour. */
export function ChildrenEditor({ children, onSave }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState(CHILD_COLORS[children.length % CHILD_COLORS.length])
  const [error, setError] = useState('')

  const startEdit = (c: Child) => { setEditing(c.id); setName(c.name); setColor(c.color); setError('') }
  const reset = () => { setEditing(null); setName(''); setColor(CHILD_COLORS[(children.length + 1) % CHILD_COLORS.length]); setError('') }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Podaj imię')
    await onSave({ id: editing ?? undefined, name: name.trim(), color })
    reset()
  }

  return (
    <div className="children-editor">
      <ul className="plain-list">
        {children.map((c) => (
          <li key={c.id} className="card row">
            <span className="dot" style={{ background: c.color }} aria-hidden="true" />
            <span className="grow">{c.name}</span>
            <button type="button" className="secondary" onClick={() => startEdit(c)}>Edytuj</button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="form">
        <label>
          Imię dziecka
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <fieldset className="colors">
          <legend>Kolor</legend>
          {CHILD_COLORS.map((c) => (
            <button key={c} type="button" className={c === color ? 'swatch selected' : 'swatch'} style={{ background: c }}
              aria-label={`Kolor ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} />
          ))}
        </fieldset>
        {error && <p className="error">{error}</p>}
        <button type="submit">{editing ? 'Zapisz dziecko' : 'Dodaj dziecko'}</button>
        {editing && <button type="button" className="secondary" onClick={reset}>Anuluj</button>}
      </form>
    </div>
  )
}
