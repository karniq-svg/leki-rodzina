import { useState } from 'react'
import type { AuthApi } from '../data/api.ts'

export function Login({ api, onDone }: { api: AuthApi; onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Podaj poprawny adres e-mail.')
    setBusy(true); setError('')
    try {
      await api.sendCode(email)
      setSent(true)
    } catch {
      setError('Nie udało się wysłać kodu. Spróbuj za chwilę.')
    } finally { setBusy(false) }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await api.verifyCode(email, code)
      onDone()
    } catch {
      setError('Nieprawidłowy kod. Spróbuj ponownie.')
    } finally { setBusy(false) }
  }

  return (
    <section>
      <h2>Logowanie</h2>
      <form onSubmit={send} className="form">
        <label>
          Adres e-mail
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={sent} />
        </label>
        {!sent && <button type="submit" disabled={busy}>Wyślij kod</button>}
      </form>
      {sent && (
        <form onSubmit={verify} className="form">
          <p>Wysłaliśmy kod na {email.trim()}. Wpisz go poniżej.</p>
          <label>
            Kod z e-maila
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button type="submit" disabled={busy || code.trim().length < 6}>Zaloguj</button>
          <button type="button" className="link" onClick={() => { setSent(false); setCode('') }}>Zmień adres e-mail</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
