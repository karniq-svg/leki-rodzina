import { describe, expect, test } from 'vitest'
import { planNotifications, type FamilyTickData } from '@domain/reminders.ts'
import type { DoseEvent, Medication, Member, NotifyPrefs, Schedule } from '@domain/types.ts'

const med = (id: string, name: string, dose: string, childId = 'c1'): Medication => ({
  id, childId, name, kind: 'lek', dose, note: null, cabinetItemId: null, isPrn: false,
  minIntervalMinutes: null, maxPerDay: null, endedAt: null,
})
const daily = (medicationId: string, time: string): Schedule => ({
  id: `s-${medicationId}`, medicationId, times: [time], weekdays: null, startDate: '2026-12-01', endDate: null,
  validFrom: '2026-11-30T23:00:00.000Z', validTo: null,
})
const given = (medicationId: string, scheduledFor: string, at: string, by = 'mama', status: 'given' | 'skipped' = 'given'): DoseEvent =>
  ({ id: `e-${medicationId}`, medicationId, scheduledFor, status, byMemberId: by, at })

const T = '2026-12-18T13:00:00.000Z' // 14:00 in Warsaw
const family = (o: Partial<FamilyTickData> = {}): FamilyTickData => ({
  familyId: 'F',
  members: [{ id: 'mama', userId: 'u1', displayName: 'Mama' }, { id: 'tata', userId: 'u2', displayName: 'Tata' }],
  children: [{ id: 'c1', name: 'Zosia', color: '#2B8FD6' }],
  medications: [med('m1', 'Antybiotyk', '5 ml'), med('m2', 'Witamina D', '1 kropla')],
  schedules: [daily('m1', '14:00'), daily('m2', '14:00')],
  events: [], prnDoses: [], cabinetItems: [],
  ...o,
})
const at = (iso: string) => new Date(iso)

describe('dose reminders', () => {
  test('at dose time: one grouped notification for each person', () => {
    const payload = {
      title: '14:00 · Zosia', body: 'Zosia: Antybiotyk 5 ml\nZosia: Witamina D 1 kropla',
      url: '#/dzis', tag: `dose-${T}`, badge: 2,
    }
    expect(planNotifications(family(), at('2026-12-18T13:00:30Z'))).toEqual([
      { key: `dose:F:${T}:0:mama`, familyId: 'F', recipientMemberIds: ['mama'], payload },
      { key: `dose:F:${T}:0:tata`, familyId: 'F', recipientMemberIds: ['tata'], payload },
    ])
  })

  test('the "given" message shows the amount stored with the dose, not the current medicine dose', () => {
    const f = family({ events: [{ ...given('m1', T, '2026-12-18T13:08:00.000Z'), dose: '4 ml' }] })
    const info = planNotifications(f, at('2026-12-18T13:15:10Z')).find((n) => n.key.startsWith('given:'))!
    expect(info.payload.title).toBe('✓ Zosia · Antybiotyk 4 ml')
  })

  test('after one dose is given: repeat only for the other, and tell the other parent', () => {
    const f = family({ events: [given('m1', T, '2026-12-18T13:08:00.000Z')] })
    const out = planNotifications(f, at('2026-12-18T13:15:10Z'))
    expect(out).toHaveLength(3)
    const repeat = out.find((n) => n.key.startsWith('dose:'))!
    expect(repeat.key).toBe(`dose:F:${T}:1:mama`)
    expect(repeat.payload.title).toBe('Przypomnienie (1/3): 14:00 · Zosia')
    expect(repeat.payload.body).toBe('Zosia: Witamina D 1 kropla')
    expect(repeat.payload.badge).toBe(1)
    const info = out.find((n) => n.key.startsWith('given:'))!
    expect(info).toMatchObject({ key: 'given:e-m1', recipientMemberIds: ['tata'] })
    expect(info.payload).toMatchObject({ title: '✓ Zosia · Antybiotyk 5 ml', body: 'Podane przez: Mama, 14:08', url: '#/dzis' })
  })

  test('skipped dose stops reminders and sends no "given" message', () => {
    const f = family({ events: [given('m1', T, '2026-12-18T13:08:00.000Z', 'mama', 'skipped'), given('m2', T, '2026-12-18T13:08:00.000Z', 'mama', 'skipped')] })
    expect(planNotifications(f, at('2026-12-18T13:15:10Z'))).toEqual([])
  })

  test('outside the 5-minute window nothing is sent', () => {
    expect(planNotifications(family(), at('2026-12-18T13:20:00Z'))).toEqual([])
  })

  test('no fourth repeat', () => {
    expect(planNotifications(family(), at('2026-12-18T13:45:30Z')).map((n) => n.key)).toEqual([`dose:F:${T}:3:mama`, `dose:F:${T}:3:tata`])
    expect(planNotifications(family(), at('2026-12-18T14:00:00Z'))).toEqual([])
  })

  test('resuming after downtime does not send a burst of old reminders', () => {
    expect(planNotifications(family(), at('2026-12-18T13:40:00Z'))).toEqual([])
  })

  test('two children at the same time share one notification', () => {
    const f = family({
      children: [{ id: 'c1', name: 'Zosia', color: '#2B8FD6' }, { id: 'c2', name: 'Kuba', color: '#7CC4F2' }],
      medications: [med('m1', 'Antybiotyk', '5 ml'), med('m3', 'Syrop', '10 ml', 'c2')],
      schedules: [daily('m1', '14:00'), daily('m3', '14:00')],
    })
    const [n] = planNotifications(f, at('2026-12-18T13:01:00Z'))
    expect(n.payload.title).toBe('14:00 · Zosia, Kuba')
    expect(n.payload.body).toBe('Zosia: Antybiotyk 5 ml\nKuba: Syrop 10 ml')
  })

  test('late-evening dose given before midnight gets no repeat after midnight', () => {
    const f = family({
      medications: [med('m1', 'Antybiotyk', '5 ml')], schedules: [daily('m1', '23:50')],
      events: [given('m1', '2026-12-18T22:50:00.000Z', '2026-12-18T22:50:30.000Z')],
    })
    expect(planNotifications(f, at('2026-12-18T23:05:30Z'))).toEqual([])
  })

  test('repeat of a late-evening dose still arrives after midnight', () => {
    const f = family({ medications: [med('m1', 'Antybiotyk', '5 ml')], schedules: [daily('m1', '23:50')] })
    const out = planNotifications(f, at('2026-12-18T23:05:30Z')) // 00:05:30 local on the 19th
    expect(out.map((n) => n.key)).toEqual(['dose:F:2026-12-18T22:50:00.000Z:1:mama', 'dose:F:2026-12-18T22:50:00.000Z:1:tata'])
  })
})

describe('as-needed dose message', () => {
  test('goes to everyone except the parent who gave it', () => {
    const f = family({
      schedules: [],
      prnDoses: [{ id: 'p1', childId: 'c1', medicationId: null, cabinetItemId: 'box', name: 'Nurofen', dose: '5 ml',
        givenAt: '2026-12-18T01:10:00.000Z', createdAt: '2026-12-18T01:12:00.000Z', byMemberId: 'tata' }],
    })
    expect(planNotifications(f, at('2026-12-18T01:14:00Z'))).toEqual([{
      key: 'prn:p1', familyId: 'F', recipientMemberIds: ['mama'],
      payload: { title: '💊 Zosia · Nurofen 5 ml', body: 'Podane doraźnie przez: Tata, 02:10', url: '#/dzis', tag: 'prn-p1', badge: 0 },
    }])
  })
})

describe('expiry message', () => {
  const f = family({ schedules: [], cabinetItems: [{ id: 'i1', name: 'Nurofen (syrop)', expiresOn: '2026-12-18', tags: [], note: null }] })
  test('not before 09:00 local', () => {
    expect(planNotifications(f, at('2026-12-18T07:59:00Z'))).toEqual([])
  })
  test('from 09:00 local, to everyone', () => {
    expect(planNotifications(f, at('2026-12-18T08:00:00Z'))).toEqual([{
      key: 'expiry:i1:2026-12-18', familyId: 'F', recipientMemberIds: ['mama', 'tata'],
      payload: { title: '⚠ Apteczka', body: 'Nurofen (syrop) traci dziś ważność', url: '#/apteczka', tag: 'expiry-i1', badge: 0 },
    }])
  })
})

describe('notification preferences', () => {
  const ALL: NotifyPrefs = { mutedChildIds: [], due: true, given: true, expiry: true }
  const people = (tata: Partial<NotifyPrefs>): Member[] => [
    { id: 'mama', userId: 'u1', displayName: 'Mama', prefs: ALL },
    { id: 'tata', userId: 'u2', displayName: 'Tata', prefs: { ...ALL, ...tata } },
  ]
  const two = (tata: Partial<NotifyPrefs>) => family({
    members: people(tata),
    children: [{ id: 'c1', name: 'Zosia', color: '#2B8FD6' }, { id: 'c2', name: 'Leon', color: '#7CC4F2' }],
    medications: [med('m1', 'Antybiotyk', '5 ml'), med('m3', 'Probiotyk', '1 kaps.', 'c2')],
    schedules: [daily('m1', '14:00'), daily('m3', '14:00')],
  })
  const forTata = (out: ReturnType<typeof planNotifications>) => out.filter((n) => n.recipientMemberIds.includes('tata'))

  test('dose reminder skips a recipient who turned off "Pora dawki"', () => {
    const out = planNotifications(family({ members: people({ due: false }) }), at('2026-12-18T13:00:30Z'))
    expect(out.map((n) => n.recipientMemberIds)).toEqual([['mama']])
  })

  test('a muted household member is left out of the grouped body and title', () => {
    const out = planNotifications(two({ mutedChildIds: ['c2'] }), at('2026-12-18T13:00:30Z'))
    const [t] = forTata(out)
    expect(t.payload.title).toBe('14:00 · Zosia')
    expect(t.payload.body).toBe('Zosia: Antybiotyk 5 ml')
    const m = out.find((n) => n.recipientMemberIds.includes('mama'))!
    expect(m.payload.body).toBe('Zosia: Antybiotyk 5 ml\nLeon: Probiotyk 1 kaps.')
  })

  test('a recipient who muted every member in the group gets nothing', () => {
    expect(forTata(planNotifications(two({ mutedChildIds: ['c1', 'c2'] }), at('2026-12-18T13:00:30Z')))).toEqual([])
  })

  test('"given" and PRN messages respect "Podane przez inne osoby"', () => {
    const f = family({
      members: people({ given: false }),
      events: [given('m1', T, '2026-12-18T13:08:00.000Z')],
      prnDoses: [{ id: 'p1', childId: 'c1', medicationId: null, cabinetItemId: null, name: 'Nurofen', dose: '5 ml',
        givenAt: '2026-12-18T13:09:00.000Z', createdAt: '2026-12-18T13:09:00.000Z', byMemberId: 'mama' }],
    })
    const keys = planNotifications(f, at('2026-12-18T13:10:00Z')).map((n) => n.key)
    expect(keys.filter((k) => k.startsWith('given:') || k.startsWith('prn:'))).toEqual([])
  })

  test('"given" and PRN messages skip a muted household member', () => {
    const f = two({ mutedChildIds: ['c1'] })
    f.events = [given('m1', T, '2026-12-18T13:08:00.000Z')]
    f.prnDoses = [{ id: 'p1', childId: 'c1', medicationId: null, cabinetItemId: null, name: 'Nurofen', dose: '5 ml',
      givenAt: '2026-12-18T13:09:00.000Z', createdAt: '2026-12-18T13:09:00.000Z', byMemberId: 'mama' }]
    const keys = planNotifications(f, at('2026-12-18T13:10:00Z')).map((n) => n.key)
    expect(keys.filter((k) => k.startsWith('given:') || k.startsWith('prn:'))).toEqual([])
  })

  test('expiry respects "Apteczka – koniec ważności"', () => {
    const f = family({ members: people({ expiry: false }), cabinetItems: [{ id: 'i1', name: 'Nurofen', expiresOn: '2026-12-18', tags: [], note: null }] })
    const out = planNotifications(f, at('2026-12-18T08:00:00Z'))
    expect(out.find((n) => n.key.startsWith('expiry:'))!.recipientMemberIds).toEqual(['mama'])
  })

  test('a member without prefs gets everything, and an unknown muted id changes nothing', () => {
    const f = family({ members: [{ id: 'mama', userId: 'u1', displayName: 'Mama' }, { id: 'tata', userId: 'u2', displayName: 'Tata', prefs: { ...ALL, mutedChildIds: ['gone'] } }] })
    expect(planNotifications(f, at('2026-12-18T13:00:30Z')).map((n) => n.recipientMemberIds)).toEqual([['mama'], ['tata']])
  })
})

describe('any-time-of-day doses', () => {
  const anySched = (medicationId: string, remindAt: string | null): Schedule => ({
    ...daily(medicationId, '00:00'), times: [], anytime: true, remindAt,
  })
  const R = '2026-12-18T19:00:00.000Z' // 20:00 in Warsaw

  test('one reminder at the chosen hour, with a note that it was not given today', () => {
    const f = family({ medications: [med('m2', 'Witamina D', '1 kr.')], schedules: [anySched('m2', '20:00')] })
    const out = planNotifications(f, at('2026-12-18T19:00:30Z'))
    expect(out.map((n) => n.key)).toEqual([`dose:F:${R}:0:mama`, `dose:F:${R}:0:tata`])
    expect(out[0].payload.title).toBe('20:00 · Zosia')
    expect(out[0].payload.body).toBe('Zosia: Witamina D 1 kr. – jeszcze nie podano dziś')
  })

  test('no repeats and nothing without a reminder hour', () => {
    const f = family({ medications: [med('m2', 'Witamina D', '1 kr.')], schedules: [anySched('m2', '20:00')] })
    expect(planNotifications(f, at('2026-12-18T19:15:30Z'))).toEqual([])
    const g = family({ medications: [med('m2', 'Witamina D', '1 kr.')], schedules: [anySched('m2', null)] })
    expect(planNotifications(g, at('2026-12-17T23:00:30Z'))).toEqual([])
  })

  test('given during the day: no reminder', () => {
    const f = family({ medications: [med('m2', 'Witamina D', '1 kr.')], schedules: [anySched('m2', '20:00')],
      events: [{ ...given('m2', '2026-12-17T23:00:00.000Z', '2026-12-18T08:00:00.000Z'), id: 'e-old' }] })
    expect(planNotifications(f, at('2026-12-18T19:00:30Z'))).toEqual([])
  })

  test('shares a notification with a timed dose at the same minute; only the timed one repeats', () => {
    const f = family({ medications: [med('m1', 'Antybiotyk', '5 ml'), med('m2', 'Witamina D', '1 kr.')],
      schedules: [daily('m1', '20:00'), anySched('m2', '20:00')] })
    const [first] = planNotifications(f, at('2026-12-18T19:00:30Z'))
    expect(first.payload.body).toBe('Zosia: Antybiotyk 5 ml\nZosia: Witamina D 1 kr. – jeszcze nie podano dziś')
    const [repeat] = planNotifications(f, at('2026-12-18T19:15:30Z'))
    expect(repeat.payload.body).toBe('Zosia: Antybiotyk 5 ml')
  })

  test('notification preferences apply', () => {
    const f = family({
      members: [{ id: 'mama', userId: 'u1', displayName: 'Mama' },
        { id: 'tata', userId: 'u2', displayName: 'Tata', prefs: { mutedChildIds: ['c1'], due: true, given: true, expiry: true } }],
      medications: [med('m2', 'Witamina D', '1 kr.')], schedules: [anySched('m2', '20:00')],
    })
    expect(planNotifications(f, at('2026-12-18T19:00:30Z')).map((n) => n.recipientMemberIds)).toEqual([['mama']])
  })
})
