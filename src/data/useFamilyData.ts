import { useCallback, useEffect, useRef, useState } from 'react'
import type { FamilyApi, FamilySnapshot } from './api.ts'

type FamilyData = { snap: FamilySnapshot | null; live: boolean; error: boolean; reload: () => Promise<void> }

/**
 * Loads the family's data and reloads it whenever anything changes on any phone,
 * and again after the live connection comes back (changes may have been missed).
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
      if (active.current && mine === seq.current) { setSnap(s); setError(false) }
    } catch {
      if (active.current && mine === seq.current) setError(true)
    }
  }, [api])

  useEffect(() => {
    active.current = true
    let timer: ReturnType<typeof setTimeout> | null = null
    let wasLive: boolean | null = null
    void reload()
    const unsubscribe = api.subscribe(
      () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => void reload(), 300)
      },
      (isLive) => {
        if (!active.current) return
        setLive(isLive)
        if (isLive && wasLive === false) void reload()
        wasLive = isLive
      },
    )
    return () => {
      active.current = false
      if (timer) clearTimeout(timer)
      unsubscribe()
    }
  }, [api, reload])

  return { snap, live, error, reload }
}
