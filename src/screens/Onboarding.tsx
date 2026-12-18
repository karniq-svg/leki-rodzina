import { useEffect, useState } from 'react'
import type { Child } from '@domain/types.ts'
import { ChildrenEditor } from '../components/ChildrenEditor.tsx'
import type { Api } from '../data/api.ts'

type Step = 'name' | 'join' | 'children' | 'invite'

const ERRORS: Record<string, string> = {
  invalid_code: 'Kod jest nieprawidłowy albo wygasł.',
  too_many_attempts: 'Zbyt wiele prób. Spróbuj ponownie za godzinę.',
  already_member: 'To konto należy już do rodziny.',
}

export function Onboarding({ api, onDone }: { api: Api; onDone: () => void }) {
  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [children, setChildren] = useState<Child[]>([])
  const [invite, setInvite] = useState<{ code: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(ERRORS[(e as Error).message] ?? 'Coś poszło nie tak. Spróbuj ponownie.') } finally { setBusy(false) }
  }

  useEffect(() => {
    if (step === 'invite' && !invite) void run(async () => setInvite(await api.createInvite()))
  }, [step, invite, api])

  const nameOk = name.trim().length > 0

  if (step === 'name') return (
    <section className="form">
      <h2>Witaj!</h2>
      <label>
        Jak mają Cię widzieć inni? (np. Mama)
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} />
      </label>
      <button type="button" disabled={!nameOk || busy} onClick={() => run(async () => { await api.createFamily(name); setStep('children') })}>
        Załóż rodzinę
      </button>
      <button type="button" className="secondary" disabled={!nameOk || busy} onClick={() => setStep('join')}>Mam kod zaproszenia</button>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )

  if (step === 'join') return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api.joinFamily(code, name); onDone() }) }}>
      <h2>Dołącz do rodziny</h2>
      <label>
        Kod zaproszenia
        <input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      <button type="submit" disabled={busy || code.trim().length !== 6}>Dołącz</button>
      <button type="button" className="secondary" onClick={() => setStep('name')}>Wstecz</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )

  if (step === 'children') return (
    <section>
      <h2>Dzieci</h2>
      <ChildrenEditor children={children} onSave={async (c) => {
        await api.saveChild(c)
        setChildren((await api.loadAll()).children)
      }} />
      <button type="button" disabled={children.length === 0} onClick={() => setStep('invite')}>Dalej</button>
    </section>
  )

  return (
    <section className="form">
      <h2>Zaproś drugiego rodzica</h2>
      {invite && <p className="invite-code">{`Kod dla drugiego rodzica: ${invite.code} (ważny 24 h)`}</p>}
      <p className="muted">Drugi rodzic loguje się swoim e-mailem, wybiera „Mam kod zaproszenia” i wpisuje ten kod. Nowy kod możesz zawsze utworzyć w Ustawieniach.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" onClick={onDone}>Gotowe</button>
    </section>
  )
}
