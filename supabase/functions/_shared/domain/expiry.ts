import type { CabinetItem, DoseEvent, ISODate, Medication, PrnDose } from './types.ts'

export const TAG_SUGGESTIONS = ['gorączka', 'ból', 'alergia', 'kaszel', 'katar', 'brzuch', 'skóra', 'rany', 'witaminy', 'oczy', 'uszy']

/** From the expiry day on, the item counts as expired. */
export function isExpired(item: CabinetItem, today: ISODate): boolean {
  return item.expiresOn <= today
}

export function expiresToday(item: CabinetItem, today: ISODate): boolean {
  return item.expiresOn === today
}

/** Lower-case and strip diacritics (ł is not decomposed by NFD, so map it explicitly). */
function fold(s: string): string {
  return s.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l')
}

/** untagged: only items without any tag (the „Pozostałe” chip). */
export function filterCabinet(items: CabinetItem[], q: { text: string; tag: string | null; untagged?: boolean }): CabinetItem[] {
  const text = fold(q.text.trim())
  return items
    .filter((i) => (text === '' || fold(i.name).includes(text)) && (q.tag === null || i.tags.includes(q.tag)) &&
      (!q.untagged || i.tags.length === 0))
    .sort((a, b) => (a.expiresOn < b.expiresOn ? -1 : a.expiresOn > b.expiresOn ? 1 : 0))
}

export type CabinetSort = 'expiry' | 'name' | 'purpose' | 'recent'

const byName = (a: CabinetItem, b: CabinetItem) => a.name.localeCompare(b.name, 'pl')
const byExpiry = (a: CabinetItem, b: CabinetItem) =>
  a.expiresOn < b.expiresOn ? -1 : a.expiresOn > b.expiresOn ? 1 : byName(a, b)
const firstTag = (i: CabinetItem) => [...i.tags].sort((a, b) => a.localeCompare(b, 'pl'))[0]

/**
 * A new array in the chosen order. purpose: by the item's alphabetically first tag, untagged last;
 * recent: latest use first (lastUsed: item id → ISO instant), never used last. Ties by expiry, then name.
 */
export function sortCabinet(items: CabinetItem[], mode: CabinetSort, lastUsed: Map<string, string>): CabinetItem[] {
  const cmp = (a: CabinetItem, b: CabinetItem): number => {
    if (mode === 'name') return byName(a, b) || byExpiry(a, b)
    if (mode === 'purpose') {
      const ta = firstTag(a), tb = firstTag(b)
      if (ta !== tb) return ta === undefined ? 1 : tb === undefined ? -1 : ta.localeCompare(tb, 'pl')
      return byExpiry(a, b)
    }
    if (mode === 'recent') {
      const ua = lastUsed.get(a.id), ub = lastUsed.get(b.id)
      if (ua !== ub) return ua === undefined ? 1 : ub === undefined ? -1 : Date.parse(ub) - Date.parse(ua) || byExpiry(a, b)
      return byExpiry(a, b)
    }
    return byExpiry(a, b)
  }
  return [...items].sort(cmp)
}

/** When each cabinet item was last used: „Podaj teraz” from it, or a given dose of a medicine linked to it now. */
export function cabinetLastUsed(items: CabinetItem[], meds: Medication[], events: DoseEvent[], prnDoses: PrnDose[]): Map<string, string> {
  const ids = new Set(items.map((i) => i.id))
  const itemOfMed = new Map(meds.filter((m) => m.cabinetItemId !== null).map((m) => [m.id, m.cabinetItemId!]))
  const out = new Map<string, string>()
  const note = (itemId: string | null | undefined, at: string) => {
    if (!itemId || !ids.has(itemId)) return
    const prev = out.get(itemId)
    if (prev === undefined || Date.parse(at) > Date.parse(prev)) out.set(itemId, at)
  }
  for (const p of prnDoses) note(p.cabinetItemId ?? (p.medicationId ? itemOfMed.get(p.medicationId) : undefined), p.givenAt)
  for (const e of events) if (e.status === 'given') note(itemOfMed.get(e.medicationId), e.at)
  return out
}
