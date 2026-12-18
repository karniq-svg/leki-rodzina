import { describe, expect, test } from 'vitest'
import { addDays, isoWeekday, localDate, localTime, startOfLocalDay, zonedInstant } from '@domain/time.ts'

describe('zonedInstant', () => {
  test('winter time is UTC+1', () => {
    expect(zonedInstant('2026-12-18', '08:00').toISOString()).toBe('2026-12-18T07:00:00.000Z')
  })
  test('summer time is UTC+2', () => {
    expect(zonedInstant('2027-07-01', '08:00').toISOString()).toBe('2027-07-01T06:00:00.000Z')
  })
  test('spring-forward day keeps normal times correct', () => {
    expect(zonedInstant('2027-03-28', '08:00').toISOString()).toBe('2027-03-28T06:00:00.000Z')
  })
  test('non-existent 02:30 on spring-forward day moves to 03:30 local', () => {
    expect(zonedInstant('2027-03-28', '02:30').toISOString()).toBe('2027-03-28T01:30:00.000Z')
  })
  test('ambiguous 02:30 on fall-back day uses the first occurrence', () => {
    expect(zonedInstant('2027-10-31', '02:30').toISOString()).toBe('2027-10-31T00:30:00.000Z')
  })
})

describe('local date and time', () => {
  test('late UTC evening is already the next local day', () => {
    expect(localDate(new Date('2026-12-18T23:30:00Z'))).toBe('2026-12-19')
    expect(localTime(new Date('2026-12-18T23:30:00Z'))).toBe('00:30')
  })
  test('isoWeekday: Friday 5, Sunday 7', () => {
    expect(isoWeekday('2026-12-18')).toBe(5)
    expect(isoWeekday('2026-12-20')).toBe(7)
  })
  test('addDays crosses the DST change', () => {
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })
  test('startOfLocalDay is local midnight', () => {
    expect(startOfLocalDay('2026-12-18').toISOString()).toBe('2026-12-17T23:00:00.000Z')
  })
})
