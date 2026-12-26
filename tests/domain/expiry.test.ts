import { describe, expect, test } from 'vitest'
import { cabinetLastUsed, expiresToday, filterCabinet, isExpired, sortCabinet, TAG_SUGGESTIONS } from '@domain/expiry.ts'
import type { CabinetItem, DoseEvent, Medication, PrnDose } from '@domain/types.ts'

const item = (name: string, expiresOn: string, tags: string[] = []): CabinetItem =>
  ({ id: name, name, expiresOn, tags, note: null })

describe('expiry', () => {
  const nurofen = item('Nurofen', '2026-12-18')
  test('on the expiry day the item is expired and expires today', () => {
    expect(isExpired(nurofen, '2026-12-18')).toBe(true)
    expect(expiresToday(nurofen, '2026-12-18')).toBe(true)
  })
  test('the day before it is neither', () => {
    expect(isExpired(nurofen, '2026-12-17')).toBe(false)
    expect(expiresToday(nurofen, '2026-12-17')).toBe(false)
  })
  test('the day after it is expired but not "today"', () => {
    expect(isExpired(nurofen, '2026-12-19')).toBe(true)
    expect(expiresToday(nurofen, '2026-12-19')).toBe(false)
  })
})

describe('filterCabinet', () => {
  const items = [
    item('Żel na rany', '2027-05-01', ['rany', 'skóra']),
    item('Nurofen Forte', '2027-01-12', ['gorączka', 'ból']),
    item('Witamina D', '2026-12-30', ['witaminy']),
  ]
  test('text search ignores case', () => {
    expect(filterCabinet(items, { text: 'nurofen', tag: null }).map((i) => i.name)).toEqual(['Nurofen Forte'])
  })
  test('text search ignores Polish diacritics', () => {
    expect(filterCabinet(items, { text: 'zel', tag: null }).map((i) => i.name)).toEqual(['Żel na rany'])
  })
  test('ł matches l (not covered by Unicode decomposition)', () => {
    expect(filterCabinet([item('Płyn do nosa', '2027-01-01')], { text: 'plyn', tag: null })).toHaveLength(1)
  })
  test('untagged filter keeps only items without tags, and combines with search', () => {
    const more = [...items, item('Maść', '2027-02-01'), item('Plaster', '2027-03-01')]
    expect(filterCabinet(more, { text: '', tag: null, untagged: true }).map((i) => i.name)).toEqual(['Maść', 'Plaster'])
    expect(filterCabinet(more, { text: 'pla', tag: null, untagged: true }).map((i) => i.name)).toEqual(['Plaster'])
  })
  test('tag filter is exact', () => {
    expect(filterCabinet(items, { text: '', tag: 'ból' }).map((i) => i.name)).toEqual(['Nurofen Forte'])
    expect(filterCabinet(items, { text: '', tag: 'bó' })).toEqual([])
  })
  test('results are sorted by expiry date, soonest first', () => {
    expect(filterCabinet(items, { text: '', tag: null }).map((i) => i.expiresOn)).toEqual(['2026-12-30', '2027-01-12', '2027-05-01'])
  })
  test('suggested tags are the agreed list', () => {
    expect(TAG_SUGGESTIONS).toEqual(['gorączka', 'ból', 'alergia', 'kaszel', 'katar', 'brzuch', 'skóra', 'rany', 'witaminy', 'oczy', 'uszy'])
  })
})

describe('sortCabinet', () => {
  const items = [
    item('Żel na rany', '2027-05-01', ['skóra', 'rany']),
    item('Nurofen', '2027-01-12', ['gorączka', 'ból']),
    item('Łagodny syrop', '2027-01-12', ['kaszel']),
    item('Maść', '2026-12-30'),
    item('Lek A', '2027-03-01', ['ból']),
  ]
  const names = (xs: CabinetItem[]) => xs.map((i) => i.name)
  const none = new Map<string, string>()

  test('expiry: nearest first, same date by name', () => {
    expect(names(sortCabinet(items, 'expiry', none))).toEqual(['Maść', 'Łagodny syrop', 'Nurofen', 'Lek A', 'Żel na rany'])
  })
  test('A–Z in Polish order (Ł after L, Ż last)', () => {
    expect(names(sortCabinet(items, 'name', none))).toEqual(['Lek A', 'Łagodny syrop', 'Maść', 'Nurofen', 'Żel na rany'])
  })
  test('purpose: by the alphabetically first tag, then expiry; untagged last', () => {
    // Nurofen [gorączka, ból] sorts under "ból"; Żel [skóra, rany] under "rany"
    expect(names(sortCabinet(items, 'purpose', none))).toEqual(['Nurofen', 'Lek A', 'Łagodny syrop', 'Żel na rany', 'Maść'])
  })
  test('recent: latest use first, never used last by expiry', () => {
    const used = new Map([['Lek A', '2026-12-10T08:00:00.000Z'], ['Żel na rany', '2026-12-17T08:00:00.000Z']])
    expect(names(sortCabinet(items, 'recent', used))).toEqual(['Żel na rany', 'Lek A', 'Maść', 'Łagodny syrop', 'Nurofen'])
  })
  test('ties: same last use → by expiry; same name → by expiry', () => {
    const xs = [item('B', '2027-02-01'), item('A', '2027-03-01'), item('C', '2027-01-01')]
    const t = '2026-12-10T08:00:00.000Z'
    expect(names(sortCabinet(xs, 'recent', new Map([['A', t], ['B', t]])))).toEqual(['B', 'A', 'C'])
    const same = [{ ...item('Syrop', '2027-05-01'), id: 's2' }, { ...item('Syrop', '2027-01-01'), id: 's1' }]
    expect(sortCabinet(same, 'name', none).map((i) => i.id)).toEqual(['s1', 's2'])
  })
  test('does not change the input array', () => {
    const copy = [...items]
    sortCabinet(items, 'name', none)
    expect(items).toEqual(copy)
  })
})

describe('cabinetLastUsed', () => {
  const med = (id: string, cabinetItemId: string | null): Medication => ({
    id, childId: 'c1', name: id, kind: 'lek', dose: '5 ml', note: null, cabinetItemId, isPrn: false,
    minIntervalMinutes: null, maxPerDay: null, endedAt: null,
  })
  const ev = (medicationId: string, at: string, status: 'given' | 'skipped' = 'given'): DoseEvent =>
    ({ id: `${medicationId}-${at}`, medicationId, scheduledFor: at, status, byMemberId: 'mama', at })
  const prn = (cabinetItemId: string | null, givenAt: string): PrnDose => ({
    id: `p-${givenAt}`, childId: 'c1', medicationId: null, cabinetItemId, name: 'N', dose: '5 ml', givenAt, createdAt: givenAt, byMemberId: 'mama',
  })

  test('latest of "Podaj teraz" from the item and given doses of medicines linked to it', () => {
    const used = cabinetLastUsed([item('Nurofen', '2027-01-12'), item('Wapno', '2027-02-01'), item('Maść', '2027-03-01')],
      [med('m1', 'Wapno'), med('m2', null)],
      [ev('m1', '2026-12-15T07:00:00.000Z'), ev('m1', '2026-12-16T07:00:00.000Z', 'skipped'), ev('m2', '2026-12-17T07:00:00.000Z')],
      [prn('Nurofen', '2026-12-10T01:00:00.000Z'), prn('Nurofen', '2026-12-12T01:00:00.000Z')])
    expect(Object.fromEntries(used)).toEqual({ Nurofen: '2026-12-12T01:00:00.000Z', Wapno: '2026-12-15T07:00:00.000Z' })
  })

  test('„Podaj teraz” of an as-needed medicine linked to the item counts as a use of the item', () => {
    const p = { ...prn(null, '2026-12-18T06:00:00.000Z'), medicationId: 'm1' }
    const used = cabinetLastUsed([item('Wapno', '2027-02-01')], [med('m1', 'Wapno')], [], [p])
    expect(used.get('Wapno')).toBe('2026-12-18T06:00:00.000Z')
  })

  test('only the current link counts, and unknown items are ignored', () => {
    // m1 used to point elsewhere; now it is linked to Wapno, so its past doses count for Wapno
    const used = cabinetLastUsed([item('Wapno', '2027-02-01')], [med('m1', 'Wapno'), med('m2', 'Gone')],
      [ev('m1', '2026-12-01T07:00:00.000Z'), ev('m2', '2026-12-05T07:00:00.000Z')], [prn('Gone', '2026-12-06T07:00:00.000Z')])
    expect(Object.fromEntries(used)).toEqual({ Wapno: '2026-12-01T07:00:00.000Z' })
  })
})
