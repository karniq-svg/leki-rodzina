import { describe, expect, test } from 'vitest'
import { carriedOverDoses, plannedDosesForDate } from '@domain/schedule.ts'
import { startOfLocalDay } from '@domain/time.ts'
import type { Medication, Schedule } from '@domain/types.ts'

const med = (o: Partial<Medication> = {}): Medication => ({
  id: 'm1', childId: 'c1', name: 'Antybiotyk', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: null,
  isPrn: false, minIntervalMinutes: null, maxPerDay: null, endedAt: null, ...o,
})
const sched = (o: Partial<Schedule> = {}): Schedule => ({
  id: 's1', medicationId: 'm1', times: ['08:00'], weekdays: null, startDate: '2026-12-01', endDate: null,
  validFrom: '2026-11-30T23:00:00.000Z', validTo: null, ...o,
})
const times = (date: string, meds: Medication[], scheds: Schedule[]) =>
  plannedDosesForDate(date, meds, scheds).map((d) => d.localTime)

describe('plannedDosesForDate', () => {
  test('daily 08:00 and 20:00 gives two sorted doses with instants', () => {
    const doses = plannedDosesForDate('2026-12-18', [med()], [sched({ times: ['20:00', '08:00'] })])
    expect(doses).toEqual([
      { medicationId: 'm1', childId: 'c1', scheduledFor: '2026-12-18T07:00:00.000Z', localTime: '08:00' },
      { medicationId: 'm1', childId: 'c1', scheduledFor: '2026-12-18T19:00:00.000Z', localTime: '20:00' },
    ])
  })

  test('weekdays filter: Mon+Wed plan has nothing on Friday, one dose on Monday', () => {
    const s = sched({ weekdays: [1, 3] })
    expect(times('2026-12-18', [med()], [s])).toEqual([])
    expect(times('2026-12-21', [med()], [s])).toEqual(['08:00'])
  })

  test('start and end dates are inclusive', () => {
    const s = sched({ startDate: '2026-12-19', endDate: '2026-12-24' })
    expect(times('2026-12-18', [med()], [s])).toEqual([])
    expect(times('2026-12-19', [med()], [s])).toEqual(['08:00'])
    expect(times('2026-12-24', [med()], [s])).toEqual(['08:00'])
    expect(times('2026-12-25', [med()], [s])).toEqual([])
  })

  test('as-needed medication never has planned doses', () => {
    expect(times('2026-12-18', [med({ isPrn: true })], [sched()])).toEqual([])
  })

  test('mid-day plan change keeps the earlier dose and does not duplicate it', () => {
    const a = sched({ id: 'a', times: ['08:00', '20:00'], validTo: '2026-12-18T12:00:00.000Z' })
    const b = sched({ id: 'b', times: ['08:00', '21:00'], validFrom: '2026-12-18T12:00:00.000Z' })
    expect(times('2026-12-18', [med()], [a, b])).toEqual(['08:00', '21:00'])
    expect(times('2026-12-19', [med()], [a, b])).toEqual(['08:00', '21:00'])
  })

  test('new medication valid from local midnight includes this morning', () => {
    const s = sched({ startDate: '2026-12-18', validFrom: startOfLocalDay('2026-12-18').toISOString() })
    expect(times('2026-12-18', [med()], [s])).toEqual(['08:00'])
  })

  test('midnight dose belongs to its local date', () => {
    const doses = plannedDosesForDate('2026-12-18', [med()], [sched({ times: ['00:00'] })])
    expect(doses[0].scheduledFor).toBe('2026-12-17T23:00:00.000Z')
  })

  test('doses of several medications are sorted by time', () => {
    const m2 = med({ id: 'm2', name: 'Witamina D' })
    const doses = plannedDosesForDate('2026-12-18', [med(), m2], [
      sched({ times: ['20:00'] }), sched({ id: 's2', medicationId: 'm2', times: ['07:00'] }),
    ])
    expect(doses.map((d) => [d.medicationId, d.localTime])).toEqual([['m2', '07:00'], ['m1', '20:00']])
  })

  test('DST days: 08:00 stays 08:00 local on spring-forward and fall-back days', () => {
    expect(plannedDosesForDate('2027-03-28', [med()], [sched()])[0].scheduledFor).toBe('2027-03-28T06:00:00.000Z')
    expect(plannedDosesForDate('2027-10-31', [med()], [sched()])[0].scheduledFor).toBe('2027-10-31T07:00:00.000Z')
  })

  test('23:30 dose belongs to its local date', () => {
    expect(plannedDosesForDate('2026-12-18', [med()], [sched({ times: ['23:30'] })])[0].scheduledFor)
      .toBe('2026-12-18T22:30:00.000Z')
  })

  test('two times collapsing into one instant on spring-forward day give one dose', () => {
    const doses = plannedDosesForDate('2027-03-28', [med()], [sched({ times: ['02:30', '03:30'] })])
    expect(doses).toHaveLength(1)
  })
})

describe('carriedOverDoses', () => {
  const med = { id: 'm1', childId: 'c1', name: 'Syrop', kind: 'lek' as const, dose: '5 ml', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null, endedAt: null }
  const sched = { id: 's1', medicationId: 'm1', times: ['20:00', '23:30'], weekdays: null, startDate: '2026-12-01', endDate: null,
    validFrom: '2026-11-30T23:00:00.000Z', validTo: null }

  test('after midnight keeps yesterday\'s doses from the last 4 hours', () => {
    const now = new Date('2026-12-18T23:05:00Z') // 00:05 on 19.12 in Warsaw
    expect(carriedOverDoses(now, [med], [sched]).map((d) => d.localTime)).toEqual(['23:30'])
  })

  test('drops them once 4 hours have passed', () => {
    expect(carriedOverDoses(new Date('2026-12-19T02:31:00Z'), [med], [sched])).toEqual([])
  })
})

describe('any time of the day', () => {
  const any = (o: Partial<Schedule> = {}) => sched({ times: [], anytime: true, remindAt: null, ...o })

  test('one dose per day at local midnight, flagged with its reminder hour', () => {
    expect(plannedDosesForDate('2026-12-18', [med()], [any({ remindAt: '20:00' })])).toEqual([
      { medicationId: 'm1', childId: 'c1', scheduledFor: '2026-12-17T23:00:00.000Z', localTime: '00:00', anytime: { remindAt: '20:00' } },
    ])
  })

  test('local midnight also on DST days', () => {
    expect(plannedDosesForDate('2027-03-28', [med()], [any()])[0].scheduledFor).toBe('2027-03-27T23:00:00.000Z')
    expect(plannedDosesForDate('2027-10-31', [med()], [any()])[0].scheduledFor).toBe('2027-10-30T22:00:00.000Z')
  })

  test('a plan changed during the day counts with its new version for that day', () => {
    const old = any({ id: 's-old', remindAt: '09:00', validTo: '2026-12-18T10:00:00.000Z' })
    const neu = any({ id: 's-new', remindAt: '20:00', validFrom: '2026-12-18T10:00:00.000Z' })
    expect(plannedDosesForDate('2026-12-18', [med()], [old, neu]).map((d) => d.anytime)).toEqual([{ remindAt: '20:00' }])
    expect(plannedDosesForDate('2026-12-17', [med()], [old, neu]).map((d) => d.anytime)).toEqual([{ remindAt: '09:00' }])
  })

  test('never carried over to the next morning', () => {
    expect(carriedOverDoses(new Date('2026-12-18T23:05:00Z'), [med()], [any({ remindAt: '22:00' })])).toEqual([])
  })
})

describe('switching between fixed hours and any time during a day', () => {
  const at10 = '2026-12-18T09:00:00.000Z' // 10:00 in Warsaw on 18.12
  const timed = sched({ id: 's-timed', times: ['08:00', '20:00'], validTo: at10 })
  const anyAfter = sched({ id: 's-any', times: [], anytime: true, remindAt: '20:00', validFrom: at10 })

  test('fixed → any time: that day keeps only the fixed doses already due, any time starts the next day', () => {
    expect(plannedDosesForDate('2026-12-18', [med()], [timed, anyAfter]).map((d) => d.anytime ? 'any' : d.localTime)).toEqual(['08:00'])
    expect(plannedDosesForDate('2026-12-19', [med()], [timed, anyAfter]).map((d) => d.anytime ? 'any' : d.localTime)).toEqual(['any'])
  })

  test('any time → fixed: that day stays one any-time dose, fixed hours start the next day', () => {
    const anyBefore = sched({ id: 's-any0', times: [], anytime: true, remindAt: '18:00', validTo: at10 })
    const timedAfter = sched({ id: 's-t1', times: ['20:00'], validFrom: at10 })
    expect(plannedDosesForDate('2026-12-18', [med()], [anyBefore, timedAfter])).toEqual([
      { medicationId: 'm1', childId: 'c1', scheduledFor: '2026-12-17T23:00:00.000Z', localTime: '00:00', anytime: { remindAt: '18:00' } },
    ])
    expect(plannedDosesForDate('2026-12-19', [med()], [anyBefore, timedAfter]).map((d) => d.localTime)).toEqual(['20:00'])
  })
})
