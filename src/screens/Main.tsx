import { useEffect, useState } from 'react'
import { carriedOverDoses, plannedDosesForDate } from '@domain/schedule.ts'
import { findEvent, lateCount } from '@domain/status.ts'
import { localDate } from '@domain/time.ts'
import type { Api } from '../data/api.ts'
import { useFamilyData } from '../data/useFamilyData.ts'
import { useOnline } from '../data/useOnline.ts'
import { Banner } from '../components/Banner.tsx'
import { TabBar } from '../components/TabBar.tsx'
import { resyncPush } from '../lib/push.ts'
import { useRoute } from '../lib/route.ts'
import { Cabinet } from './Cabinet.tsx'
import { Calendar } from './Calendar.tsx'
import { Settings } from './Settings.tsx'
import { Medications } from './Medications.tsx'
import { Today } from './Today.tsx'

const CLOCK_MS = 30_000
const realNow = () => new Date()

/** Signed-in part of the app: one screen per tab. `now` is injectable for tests. */
export function Main({ api, now = realNow, onSignedOut = () => {} }: { api: Api; now?: () => Date; onSignedOut?: () => void }) {
  const route = useRoute()
  const { snap, live, error, reload } = useFamilyData(api)
  const online = useOnline(live)
  const [clock, setClock] = useState(now)
  useEffect(() => {
    const t = setInterval(() => setClock(now()), CLOCK_MS)
    return () => clearInterval(t)
  }, [now])
  const current = now() > clock ? now() : clock

  // Re-register this phone for reminders on every start, in case the server lost its subscription.
  useEffect(() => { resyncPush(api).catch(() => {}) }, [api])

  // Number on the app icon: doses already late today and not marked.
  useEffect(() => {
    if (!snap) return
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    const carried = carriedOverDoses(current, snap.medications, snap.schedules).filter((d) => !findEvent(d, snap.events))
    const n = carried.length + lateCount(plannedDosesForDate(localDate(current), snap.medications, snap.schedules), snap.events, current)
    if (n > 0) nav.setAppBadge?.(n).catch(() => {})
    else nav.clearAppBadge?.().catch(() => {})
  }, [snap, current])

  if (!snap && error) return (
    <main>
      <Banner kind="error">Nie udało się wczytać danych. Sprawdź połączenie z internetem.</Banner>
      <button type="button" onClick={() => void reload()}>Spróbuj ponownie</button>
    </main>
  )
  if (!snap) return <main><p className="muted">Wczytywanie…</p></main>
  return (
    <>
      {route === 'dzis' && <Today snap={snap} api={api} online={online} now={current} reload={reload} />}
      {route === 'kalendarz' && <Calendar snap={snap} now={current} />}
      {route === 'apteczka' && <Cabinet snap={snap} api={api} now={current} reload={reload} />}
      {route === 'leki' && <Medications snap={snap} api={api} now={current} reload={reload} />}
      {route === 'ustawienia' && <Settings snap={snap} api={api} reload={reload} onSignedOut={onSignedOut} />}
      <TabBar current={route} />
    </>
  )
}
