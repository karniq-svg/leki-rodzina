import type { FamilySnapshot } from './api.ts'

// The last downloaded family data, kept on this phone so the app can show it (read-only) without a connection.
const KEY = 'leki.snapshot.v1'

export function saveSnapshot(s: FamilySnapshot): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage full or blocked: not critical */ }
}

export function loadSnapshot(): FamilySnapshot | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as FamilySnapshot) : null
  } catch {
    return null
  }
}

export function clearSnapshot(): void {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
}
