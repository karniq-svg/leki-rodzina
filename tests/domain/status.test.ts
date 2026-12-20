import { describe, expect, test } from 'vitest'
import { canUndo, dayStatus, doseStatus, findEvent, lateCount } from '@domain/status.ts'
import type { DoseEvent, PlannedDose } from '@domain/types.ts'

const dose = (scheduledFor: string, medicationId = 'm1'): PlannedDose =>
  ({ medicationId, childId: 'c1', scheduledFor, localTime: '' })
const ev = (scheduledFor: string, status: 'given' | 'skipped' = 'given', medicationId = 'm1'): DoseEvent =>
  ({ id: `e-${medicationId}-${scheduledFor}`, medicationId, scheduledFor, status, byMemberId: 'mama', at: scheduledFor })
const now = new Date('2026-12-18T13:30:00Z') // 14:30 in Warsaw

describe('findEvent', () => {
  test('matches medication and the same instant written differently', () => {
    const e = ev('2026-12-18T13:00:00+00:00')
    expect(findEvent(dose('2026-12-18T13:00:00.000Z'), [e])).toBe(e)
    expect(findEvent(dose('2026-12-18T13:00:00.000Z', 'm2'), [e])).toBeUndefined()
  })
})

describe('doseStatus', () => {
  test('an event decides the status regardless of time', () => {
    expect(doseStatus(dose('2026-12-19T07:00:00.000Z'), ev('2026-12-19T07:00:00.000Z'), now)).toBe('given')
    expect(doseStatus(dose('2026-12-17T07:00:00.000Z'), ev('2026-12-17T07:00:00.000Z', 'skipped'), now)).toBe('skipped')
  })
  test('future dose is upcoming', () => {
    expect(doseStatus(dose('2026-12-18T19:00:00.000Z'), undefined, now)).toBe('upcoming')
  })
  test('past unmarked dose today is late', () => {
    expect(doseStatus(dose('2026-12-18T07:00:00.000Z'), undefined, now)).toBe('late')
  })
  test('unmarked dose from an earlier local day is missed', () => {
    expect(doseStatus(dose('2026-12-17T19:00:00.000Z'), undefined, now)).toBe('missed')
  })
  test('local day boundary, not UTC: 23:30Z on the 17th is 00:30 on the 18th, so still late', () => {
    expect(doseStatus(dose('2026-12-17T23:30:00.000Z'), undefined, now)).toBe('late')
  })
})

describe('dayStatus', () => {
  const past = '2026-12-17'
  const p1 = dose('2026-12-17T07:00:00.000Z'), p2 = dose('2026-12-17T19:00:00.000Z')
  test('no doses → none', () => expect(dayStatus(past, [], [], now)).toBe('none'))
  test('future day → planned', () => {
    expect(dayStatus('2026-12-19', [dose('2026-12-19T07:00:00.000Z')], [], now)).toBe('planned')
  })
  test('past day all given → ok', () => {
    expect(dayStatus(past, [p1, p2], [ev(p1.scheduledFor), ev(p2.scheduledFor)], now)).toBe('ok')
  })
  test('past day with a skipped dose → missed', () => {
    expect(dayStatus(past, [p1, p2], [ev(p1.scheduledFor), ev(p2.scheduledFor, 'skipped')], now)).toBe('missed')
  })
  test('past day with an unmarked dose → missed', () => {
    expect(dayStatus(past, [p1, p2], [ev(p1.scheduledFor)], now)).toBe('missed')
  })
  const t1 = dose('2026-12-18T07:00:00.000Z'), t2 = dose('2026-12-18T13:00:00.000Z'), t3 = dose('2026-12-18T19:00:00.000Z')
  test('today with a late dose and the rest given → planned', () => {
    expect(dayStatus('2026-12-18', [t1, t2], [ev(t1.scheduledFor)], now)).toBe('planned')
  })
  test('today all given → ok', () => {
    expect(dayStatus('2026-12-18', [t1, t2], [ev(t1.scheduledFor), ev(t2.scheduledFor)], now)).toBe('ok')
  })
  test('today with a skipped dose → missed', () => {
    expect(dayStatus('2026-12-18', [t1, t3], [ev(t1.scheduledFor, 'skipped')], now)).toBe('missed')
  })
})

describe('lateCount', () => {
  test('counts only late doses', () => {
    const t1 = dose('2026-12-18T07:00:00.000Z'), t2 = dose('2026-12-18T13:00:00.000Z')
    const t3 = dose('2026-12-18T19:00:00.000Z'), t4 = dose('2026-12-18T09:00:00.000Z', 'm2')
    expect(lateCount([t1, t2, t3, t4], [ev(t1.scheduledFor)], now)).toBe(2)
  })
})

describe('canUndo', () => {
  test('allowed until 10 minutes after marking', () => {
    const at = '2026-12-18T13:00:00.000Z'
    expect(canUndo(at, new Date('2026-12-18T13:09:59.000Z'))).toBe(true)
    expect(canUndo(at, new Date('2026-12-18T13:10:00.000Z'))).toBe(false)
  })
})

describe('any time of the day', () => {
  const anyDose = (remindAt: string | null): PlannedDose =>
    ({ medicationId: 'm1', childId: 'c1', scheduledFor: '2026-12-17T23:00:00.000Z', localTime: '00:00', anytime: { remindAt } })

  test('without a reminder hour it is never late during its day', () => {
    expect(doseStatus(anyDose(null), undefined, new Date('2026-12-18T22:30:00Z'))).toBe('upcoming')
  })
  test('with a reminder hour it is late only from that hour', () => {
    expect(doseStatus(anyDose('20:00'), undefined, new Date('2026-12-18T18:59:00Z'))).toBe('upcoming')
    expect(doseStatus(anyDose('20:00'), undefined, new Date('2026-12-18T19:00:00Z'))).toBe('late')
  })
  test('unmarked by the next day it is missed', () => {
    expect(doseStatus(anyDose(null), undefined, new Date('2026-12-18T23:00:00Z'))).toBe('missed')
  })
})
