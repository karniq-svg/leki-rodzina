import { describe, expect, test } from 'vitest'
import { rowToCabinetItem, rowToChild, rowToEvent, rowToMedication, rowToMember, rowToPrn, rowToSchedule } from '@domain/mappers.ts'

describe('database row mappers', () => {
  test('medication: snake_case to camelCase', () => {
    expect(rowToMedication({
      id: 'm', child_id: 'c', name: 'Nurofen', kind: 'lek', dose: '5 ml', note: null, cabinet_item_id: 'i',
      is_prn: true, min_interval_minutes: 360, max_per_day: 4, ended_at: null, family_id: 'f', created_at: 'x',
    })).toEqual({ id: 'm', childId: 'c', name: 'Nurofen', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: 'i',
      isPrn: true, minIntervalMinutes: 360, maxPerDay: 4, endedAt: null })
  })
  test('schedule keeps weekdays null and normalises instants', () => {
    expect(rowToSchedule({ id: 's', medication_id: 'm', times: [], weekdays: null, start_date: '2026-12-18',
      end_date: null, valid_from: '2026-12-17T23:00:00+00:00', valid_to: null, anytime: true, remind_at: '20:00' }))
      .toMatchObject({ times: [], anytime: true, remindAt: '20:00' })
    expect(rowToSchedule({ id: 's', medication_id: 'm', times: ['08:00'], weekdays: null, start_date: '2026-12-18',
      end_date: null, valid_from: '2026-12-17T23:00:00+00:00', valid_to: null })).toEqual({
      id: 's', medicationId: 'm', times: ['08:00'], weekdays: null, startDate: '2026-12-18', endDate: null,
      validFrom: '2026-12-17T23:00:00.000Z', validTo: null })
  })
  test('dose event, prn dose, member, child, cabinet item', () => {
    expect(rowToEvent({ id: 'e', medication_id: 'm', scheduled_for: '2026-12-18T07:00:00+00:00', status: 'given', by_member_id: 'b', at: '2026-12-18T07:05:00+00:00', dose: '5 ml' }))
      .toEqual({ id: 'e', medicationId: 'm', scheduledFor: '2026-12-18T07:00:00.000Z', status: 'given', byMemberId: 'b', at: '2026-12-18T07:05:00.000Z', dose: '5 ml' })
    expect(rowToPrn({ id: 'p', child_id: 'c', medication_id: null, cabinet_item_id: 'i', name: 'N', dose: '5 ml',
      given_at: '2026-12-18T01:10:00+00:00', created_at: '2026-12-18T01:12:00+00:00', by_member_id: null }))
      .toEqual({ id: 'p', childId: 'c', medicationId: null, cabinetItemId: 'i', name: 'N', dose: '5 ml',
        givenAt: '2026-12-18T01:10:00.000Z', createdAt: '2026-12-18T01:12:00.000Z', byMemberId: null })
    expect(rowToMember({ id: 'x', user_id: 'u', display_name: 'Mama', family_id: 'f' })).toEqual({ id: 'x', userId: 'u', displayName: 'Mama' })
    expect(rowToMember({ id: 'x', user_id: 'u', display_name: 'Mama', muted_child_ids: ['c2'], notify_due: true, notify_given: false, notify_expiry: true }))
      .toEqual({ id: 'x', userId: 'u', displayName: 'Mama', prefs: { mutedChildIds: ['c2'], due: true, given: false, expiry: true } })
    expect(rowToChild({ id: 'c', name: 'Zosia', color: '#2B8FD6' })).toEqual({ id: 'c', name: 'Zosia', color: '#2B8FD6' })
    expect(rowToCabinetItem({ id: 'i', name: 'N', expires_on: '2027-01-12', tags: ['ból'], note: null }))
      .toEqual({ id: 'i', name: 'N', expiresOn: '2027-01-12', tags: ['ból'], note: null })
  })
})
