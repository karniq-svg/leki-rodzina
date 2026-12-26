import { describe, expect, test } from 'vitest'
import { expiresToday, filterCabinet, isExpired, TAG_SUGGESTIONS } from '@domain/expiry.ts'
import type { CabinetItem } from '@domain/types.ts'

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
