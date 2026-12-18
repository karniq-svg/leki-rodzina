import { useCallback, useEffect, useRef, useState } from 'react'
import type { FamilyApi, FamilySnapshot } from './api.ts'
import { loadSnapshot, saveSnapshot } from './snapshotCache.ts'

type FamilyData = { snap: FamilySnapshot | null; live: boolean; error: boolean; reload: () => Promise<void> }

/**
 * Loads the family's data and reloads it whenever anything changes on any phone, whenever the live
 * connection is (re)established, and when the app becomes visible again or the phone gets back online.
 */
export function useFamilyData(api: FamilyApi): FamilyData {
  const [snap, setSnap] = useState<FamilySnapshot | null>(null)
  const [live, setLive] = useState(false)
  const [error, setError] = useState(false)
  const seq = useRef(0) // only the newest load may update the screen
  const active = useRef(true)

  const reload = useCallback(async () => {
    const mine = ++seq.current
    try {
      const s = await api.loadAll()
      if (active.current && mine === seq.current) { setSnap(s); setError(false); saveSnapshot(s) }
    } catch {
      if (active.current && mine === seq.current) {
        setError(true)
        // No connection: fall back to the last downloaded data (shown read-only, as the channel is not live).
        setSnap((cur) => cur ?? loadSnapshot())
      }
    }
  }, [api])

  useEffect(() => {
    active.current = true
    let timer: ReturnType<typeof setTimeout> | null = null
    void reload()
    // A phone waking the app up, or getting its connection back, may have missed realtime events.
    const onVisible = () => { if (document.visibilityState === 'visible') void reload() }
    const onOnline = () => void reload()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    const unsubscribe = api.subscribe(
      () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => void reload(), 300)
      },
      (isLive) => {
        if (!active.current) return
        setLive(isLive)
        // Every (re)connection reloads: changes made before the channel was ready are not replayed.
        if (isLive) void reload()
      },
    )
    return () => {
      active.current = false
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      unsubscribe()
    }
  }, [api, reload])

  return { snap, live, error, reload }
}
