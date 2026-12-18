import { describe, expect, test } from 'vitest'
import { formatRemaining, prnCheck, sameMedicine } from '@domain/prn.ts'
import type { PrnDose } from '@domain/types.ts'

const prn = (givenAt: string, o: Partial<PrnDose> = {}): PrnDose => ({
  id: givenAt, childId: 'c1', medicationId: 'nurofen', cabinetItemId: null, name: 'Nurofen', dose: '5 ml',
  givenAt, createdAt: givenAt, byMemberId: 'mama', ...o,
})
const limits = { minIntervalMinutes: 360, maxPerDay: 4 }

describe('prnCheck', () => {
  test('no history means nothing to warn about', () => {
    expect(prnCheck(limits, [], new Date('2026-12-18T04:10:00Z'))).toEqual({
      lastDose: null, tooSoon: false, nextPossibleAt: null, countLast24h: 0, overDailyLimit: false,
    })
  })

  test('too soon before the minimum interval, fine exactly at it', () => {
    const h = [prn('2026-12-18T02:10:00.000Z')]
    const early = prnCheck(limits, h, new Date('2026-12-18T04:10:00Z'))
    expect(early.tooSoon).toBe(true)
    expect(early.nextPossibleAt?.toISOString()).toBe('2026-12-18T08:10:00.000Z')
    expect(prnCheck(limits, h, new Date('2026-12-18T08:10:00Z')).tooSoon).toBe(false)
  })

  test('without an interval there is no next-possible time', () => {
    const r = prnCheck({ minIntervalMinutes: null, maxPerDay: null }, [prn('2026-12-18T02:10:00.000Z')], new Date('2026-12-18T02:20:00Z'))
    expect(r.tooSoon).toBe(false)
    expect(r.nextPossibleAt).toBeNull()
  })

  test('daily limit counts a rolling 24 hours', () => {
    const at = new Date('2026-12-18T12:00:00Z')
    const four = ['2026-12-17T12:30:00.000Z', '2026-12-17T18:00:00.000Z', '2026-12-18T00:00:00.000Z', '2026-12-18T06:00:00.000Z'].map((t) => prn(t))
    expect(prnCheck(limits, four, at).overDailyLimit).toBe(true)
    const oneOld = [prn('2026-12-17T11:59:00.000Z'), ...four.slice(1)]
    const r = prnCheck(limits, oneOld, at)
    expect(r.overDailyLimit).toBe(false)
    expect(r.countLast24h).toBe(3)
  })

  test('last dose is the latest one even in unsorted history', () => {
    const h = [prn('2026-12-18T02:10:00.000Z'), prn('2026-12-18T06:00:00.000Z'), prn('2026-12-17T22:00:00.000Z')]
    expect(prnCheck(limits, h, new Date('2026-12-18T07:00:00Z')).lastDose?.givenAt).toBe('2026-12-18T06:00:00.000Z')
  })
})

describe('sameMedicine', () => {
  test('matches on medication id when given, else on cabinet item', () => {
    expect(sameMedicine(prn('x'), 'nurofen', null)).toBe(true)
    expect(sameMedicine(prn('x'), 'other', null)).toBe(false)
    const fromCabinet = prn('x', { medicationId: null, cabinetItemId: 'box' })
    expect(sameMedicine(fromCabinet, null, 'box')).toBe(true)
    expect(sameMedicine(fromCabinet, null, 'other')).toBe(false)
  })
})

describe('formatRemaining', () => {
  test('hours and minutes in Polish short form', () => {
    expect(formatRemaining(230 * 60000)).toBe('3 h 50 min')
    expect(formatRemaining(45 * 60000)).toBe('45 min')
    expect(formatRemaining(60 * 60000)).toBe('1 h')
  })
  test('rounds up, so a remaining wait never shows as 0 min', () => {
    expect(formatRemaining(30_000)).toBe('1 min')
    expect(formatRemaining(59 * 60000 + 1)).toBe('1 h')
    expect(formatRemaining(0)).toBe('0 min')
  })
})
