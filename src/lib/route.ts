import { useEffect, useState } from 'react'

export type Route = 'dzis' | 'kalendarz' | 'leki' | 'apteczka' | 'ustawienia'
const ROUTES: Route[] = ['dzis', 'kalendarz', 'leki', 'apteczka', 'ustawienia']

export function parseRoute(hash: string): Route {
  const r = hash.replace(/^#\/?/, '') as Route
  return ROUTES.includes(r) ? r : 'dzis'
}

export function go(r: Route): void {
  window.location.hash = `#/${r}`
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash))
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
