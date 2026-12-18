import { useState } from 'react'
import { TAG_SUGGESTIONS } from '@domain/expiry.ts'

type Props = { value: string[]; onChange: (tags: string[]) => void; suggestions?: string[] }

/** Chosen tags (tap ✕ to remove), a free-text field (Enter or „Dodaj”) and suggested tags not yet chosen. */
export function TagInput({ value, onChange, suggestions = TAG_SUGGESTIONS }: Props) {
  const [text, setText] = useState('')
  const add = (t: string) => {
    const tag = t.trim().toLocaleLowerCase('pl')
    if (tag && !value.includes(tag)) onChange([...value, tag])
    setText('')
  }
  const rest = [...new Set(suggestions)].filter((s) => !value.includes(s))
  return (
    <fieldset className="tag-input">
      <legend>Tagi</legend>
      {value.length > 0 && (
        <div className="chips">
          {value.map((t) => (
            <span key={t} className="chip selected tag">
              {t}
              <button type="button" className="tag-remove" aria-label={`Usuń tag ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>✕</button>
            </span>
          ))}
        </div>
      )}
      <div className="row">
        <input className="grow" aria-label="Nowy tag" value={text} placeholder="np. gorączka"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text) } }} />
        <button type="button" className="secondary" onClick={() => add(text)} disabled={!text.trim()}>Dodaj</button>
      </div>
      {rest.length > 0 && (
        <div className="chips">
          {rest.map((s) => <button key={s} type="button" className="chip" onClick={() => add(s)}>+ {s}</button>)}
        </div>
      )}
    </fieldset>
  )
}
