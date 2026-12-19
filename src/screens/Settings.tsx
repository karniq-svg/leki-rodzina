import { useEffect, useState } from 'react'
import { DEFAULT_PREFS, type Member, type NotifyPrefs } from '@domain/types.ts'
import type { FamilyApi, FamilySnapshot } from '../data/api.ts'
import { Banner } from '../components/Banner.tsx'
import { ChildrenEditor } from '../components/ChildrenEditor.tsx'
import { localDate } from '@domain/time.ts'
import { fmtDate, fmtTime } from '../lib/format.ts'
import { enablePush, pushState, type PushState } from '../lib/push.ts'
import { clearSnapshot } from '../data/snapshotCache.ts'

type Props = {
  snap: FamilySnapshot
  api: FamilyApi & { signOut(): Promise<void> }
  reload: () => Promise<void>
  onSignedOut: () => void
  vapidPublicKey?: string
}

const PUSH_TEXT: Record<PushState, string> = {
  on: 'Powiadomienia na tym telefonie: włączone',
  off: 'Powiadomienia na tym telefonie: wyłączone',
  denied: 'Powiadomienia na tym telefonie: zablokowane – włącz je w ustawieniach telefonu',
  unsupported: 'Ten telefon nie obsługuje powiadomień – dodaj aplikację do ekranu początkowego',
}

const FAIL = 'Nie udało się. Sprawdź połączenie i spróbuj ponownie.'

export function Settings({ snap, api, reload, onSignedOut, vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '' }: Props) {
  return (
    <main>
      <h2>Ustawienia</h2>
      <Me snap={snap} api={api} reload={reload} onSignedOut={onSignedOut} />
      <Family snap={snap} api={api} reload={reload} />
      <section aria-labelledby="set-kids">
        <h3 id="set-kids">Domownicy</h3>
        <ChildrenEditor children={snap.children} onSave={async (c) => { await api.saveChild(c); await reload() }} />
      </section>
      <Notifications api={api} vapidPublicKey={vapidPublicKey} />
      <NotifyPrefsEditor snap={snap} api={api} reload={reload} />
      <section aria-labelledby="set-install">
        <h3 id="set-install">Jak dodać do ekranu początkowego</h3>
        <h3>iPhone (Safari)</h3>
        <ol className="steps">
          <li>Otwórz aplikację w <strong>Safari</strong>.</li>
          <li>Stuknij <strong>Udostępnij</strong> <span aria-hidden="true">⬆</span>, potem <strong>„Do ekranu początkowego”</strong> i <strong>Dodaj</strong>.</li>
          <li>Otwieraj aplikację z ikony <strong>Leki</strong> i zaloguj się w niej.</li>
        </ol>
        <h3>Android (Chrome)</h3>
        <ol className="steps">
          <li>Otwórz aplikację w <strong>Chrome</strong>.</li>
          <li>Stuknij menu <strong>⋮</strong>, potem <strong>„Zainstaluj aplikację”</strong> albo <strong>„Dodaj do ekranu głównego”</strong>.</li>
        </ol>
      </section>
    </main>
  )
}

function Me({ snap, api, reload, onSignedOut }: Pick<Props, 'snap' | 'api' | 'reload' | 'onSignedOut'>) {
  const [name, setName] = useState(snap.me.displayName)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function rename() {
    if (!name.trim()) return setMsg('Podaj imię')
    setBusy(true)
    try { await api.renameMe(name.trim()); await reload(); setMsg('Zapisano') } catch { setMsg(FAIL) } finally { setBusy(false) }
  }
  async function signOut() {
    setBusy(true)
    try { await api.signOut(); clearSnapshot(); onSignedOut() } catch { setMsg(FAIL); setBusy(false) }
  }
  return (
    <section aria-labelledby="set-me">
      <h3 id="set-me">Ty</h3>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void rename() }}>
        <label>Twoje imię
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {msg && <p className={msg === 'Zapisano' ? 'muted' : 'error'} role="status">{msg}</p>}
        <button type="submit" disabled={busy}>Zapisz imię</button>
      </form>
      <button type="button" className="secondary" onClick={() => void signOut()} disabled={busy}>Wyloguj</button>
    </section>
  )
}

function Family({ snap, api, reload }: Pick<Props, 'snap' | 'api' | 'reload'>) {
  const [confirm, setConfirm] = useState<Member | null>(null)
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch { setError(FAIL) } finally { setBusy(false) }
  }
  const expiry = invite ? `${fmtTime(invite.expiresAt)} ${fmtDate(localDate(new Date(invite.expiresAt)))}` : ''
  return (
    <section aria-labelledby="set-family">
      <h3 id="set-family">Rodzina</h3>
      <ul className="plain-list">
        {snap.members.map((m) => (
          <li key={m.id} className="card row">
            <span className="grow">{m.id === snap.me.id ? `${m.displayName} (Ty)` : m.displayName}</span>
            {m.id !== snap.me.id && confirm?.id !== m.id && (
              <button type="button" className="secondary" aria-label={`Usuń ${m.displayName}`} disabled={busy}
                onClick={() => setConfirm(m)}>Usuń</button>
            )}
          </li>
        ))}
      </ul>
      {confirm && (
        <div className="card">
          <p>{`Usunąć ${confirm.displayName} z rodziny? Ta osoba straci dostęp do danych.`}</p>
          <div className="row">
            <button type="button" className="danger" disabled={busy}
              onClick={() => void run(async () => { await api.removeMember(confirm.id); setConfirm(null); await reload() })}>Tak, usuń</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirm(null)}>Anuluj</button>
          </div>
        </div>
      )}
      {invite && <p className="invite-code">{`Kod zaproszenia: ${invite.code} (ważny do ${expiry})`}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={() => void run(async () => setInvite(await api.createInvite()))}>Utwórz kod zaproszenia</button>
    </section>
  )
}

function Notifications({ api, vapidPublicKey }: { api: FamilyApi; vapidPublicKey: string }) {
  const [state, setState] = useState<PushState | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    pushState().then((s) => { if (alive) setState(s) }, () => { if (alive) setState('unsupported') })
    return () => { alive = false }
  }, [])

  async function enable() {
    if (!vapidPublicKey) return setMsg('Brak klucza powiadomień w konfiguracji aplikacji.')
    setBusy(true)
    setMsg('')
    try {
      const r = await enablePush(api, vapidPublicKey)
      setState(r)
      if (r === 'off') setMsg('Nie włączono – zezwól na powiadomienia, gdy telefon zapyta.')
    } catch {
      setMsg(FAIL)
    } finally { setBusy(false) }
  }

  async function test() {
    setBusy(true)
    setMsg('')
    try {
      const n = await api.sendTestPush()
      setMsg(n > 0 ? `Wysłano na ${n} urządzenie(a)` : 'Brak urządzeń z włączonymi powiadomieniami.')
    } catch {
      setMsg(FAIL)
    } finally { setBusy(false) }
  }

  return (
    <section aria-labelledby="set-push">
      <h3 id="set-push">Powiadomienia</h3>
      {state && <Banner kind={state === 'on' ? 'info' : 'warn'}>{PUSH_TEXT[state]}</Banner>}
      {(state === 'off' || state === 'on') && (
        <button type="button" disabled={busy} onClick={() => void enable()}>{state === 'on' ? 'Odśwież powiadomienia' : 'Włącz powiadomienia'}</button>
      )}
      <button type="button" className="secondary" disabled={busy} onClick={() => void test()}>Wyślij próbne powiadomienie</button>
      {msg && <p role="status">{msg}</p>}
    </section>
  )
}

const KINDS: { key: 'due' | 'given' | 'expiry'; label: string }[] = [
  { key: 'due', label: 'Pora dawki (i powtórki co 15 min)' },
  { key: 'given', label: 'Podane przez inne osoby' },
  { key: 'expiry', label: 'Apteczka – koniec ważności' },
]

/** What this person is notified about. Saved at once; a failed save puts the box back. */
function NotifyPrefsEditor({ snap, api, reload }: Pick<Props, 'snap' | 'api' | 'reload'>) {
  const saved = snap.me.prefs ?? DEFAULT_PREFS
  const [prefs, setPrefs] = useState<NotifyPrefs>(saved)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false) // one save at a time, so a failure can always restore the stored state
  const savedKey = JSON.stringify(saved)
  useEffect(() => { setPrefs(JSON.parse(savedKey) as NotifyPrefs) }, [savedKey])

  async function change(next: NotifyPrefs) {
    const before = prefs
    setPrefs(next)
    setError('')
    setBusy(true)
    try {
      await api.saveMyNotifyPrefs(next)
    } catch {
      setPrefs(before)
      setError(FAIL)
      return
    } finally { setBusy(false) }
    await reload().catch(() => {})
  }
  const toggleChild = (id: string) => void change({
    ...prefs,
    mutedChildIds: prefs.mutedChildIds.includes(id) ? prefs.mutedChildIds.filter((x) => x !== id) : [...prefs.mutedChildIds, id],
  })

  return (
    <section aria-label="Ustawienia powiadomień">
      <fieldset disabled={busy}>
        <legend>Powiadamiaj mnie o lekach:</legend>
        {snap.children.map((c) => (
          <label key={c.id} className="check">
            <input type="checkbox" checked={!prefs.mutedChildIds.includes(c.id)} onChange={() => toggleChild(c.id)} /> {c.name}
          </label>
        ))}
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Rodzaje powiadomień:</legend>
        {KINDS.map((k) => (
          <label key={k.key} className="check">
            <input type="checkbox" checked={prefs[k.key]} onChange={() => void change({ ...prefs, [k.key]: !prefs[k.key] })} /> {k.label}
          </label>
        ))}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
