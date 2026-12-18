import { go, type Route } from '../lib/route.ts'

const TABS: { route: Route; label: string; icon: string }[] = [
  { route: 'dzis', label: 'Dziś', icon: '☀️' },
  { route: 'kalendarz', label: 'Kalendarz', icon: '📅' },
  { route: 'leki', label: 'Leki', icon: '💊' },
  { route: 'apteczka', label: 'Apteczka', icon: '🧰' },
]

export function TabBar({ current }: { current: Route }) {
  return (
    <nav className="tabbar">
      {TABS.map((t) => (
        <button key={t.route} type="button" className={current === t.route ? 'tab active' : 'tab'}
          aria-current={current === t.route ? 'page' : undefined} onClick={() => go(t.route)}>
          <span aria-hidden="true">{t.icon}</span>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
