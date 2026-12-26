import type { CabinetItem, ISODate } from './types.ts'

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
