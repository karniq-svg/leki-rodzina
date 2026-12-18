import { useEffect, useState } from 'react'

/** True only when the browser is online AND the live connection to the family data is up. */
export function useOnline(liveFromApi: boolean): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online && liveFromApi
}
