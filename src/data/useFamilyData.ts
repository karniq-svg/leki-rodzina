import { useCallback, useEffect, useRef, useState } from 'react'
import type { FamilyApi, FamilySnapshot } from './api.ts'

/** Loads the family's data and reloads it whenever anything changes on any phone. */
export function useFamilyData(api: FamilyApi): { snap: FamilySnapshot | null; live: boolean; reload: () => Promise<void> } {
  const [snap, setSnap] = useState<FamilySnapshot | null>(null)
  const [live, setLive] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const reload = useCallback(async () => {
    setSnap(await api.loadAll())
  }, [api])

  useEffect(() => {
    let active = true
    api.loadAll().then((s) => { if (active) setSnap(s) }).catch(() => {})
    const unsubscribe = api.subscribe(
      () => {
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => { api.loadAll().then((s) => { if (active) setSnap(s) }).catch(() => {}) }, 300)
      },
      (isLive) => { if (active) setLive(isLive) },
    )
    return () => {
      active = false
      if (timer.current) clearTimeout(timer.current)
      unsubscribe()
    }
  }, [api])

  return { snap, live, reload }
}
