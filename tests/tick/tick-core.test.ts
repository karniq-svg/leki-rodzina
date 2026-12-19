// @vitest-environment node
import { describe, expect, test, vi } from 'vitest'
import { eventsSince, runTick, type PushSub, type TickDeps } from '../../supabase/functions/_shared/tick-core.ts'
import type { FamilyTickData } from '@domain/reminders.ts'

const T = '2026-12-18T13:00:00.000Z'
const data = (o: Partial<FamilyTickData> = {}): FamilyTickData => ({
  familyId: 'F',
  members: [{ id: 'mama', userId: 'u1', displayName: 'Mama' }, { id: 'tata', userId: 'u2', displayName: 'Tata' }],
  children: [{ id: 'c1', name: 'Zosia', color: '#2B8FD6' }],
  medications: [{ id: 'm1', childId: 'c1', name: 'Antybiotyk', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null, endedAt: null }],
  schedules: [{ id: 's1', medicationId: 'm1', times: ['14:00'], weekdays: null, startDate: '2026-12-01', endDate: null,
    validFrom: '2026-11-30T23:00:00.000Z', validTo: null }],
  events: [], prnDoses: [], cabinetItems: [], ...o,
})
const sub = (id: string, memberId: string): PushSub => ({ id, memberId, endpoint: `https://push/${id}`, p256dh: 'k', auth: 'a' })

function fakeDeps(families: { data: FamilyTickData; subscriptions: PushSub[] }[], opts: { claimed?: Set<string>; gone?: Set<string> } = {}) {
  const claimed = opts.claimed ?? new Set<string>()
  const log = { sent: [] as { sub: string; title: string }[], deleted: [] as string[], prunedBefore: null as Date | null }
  const deps: TickDeps = {
    loadFamilies: async () => families,
    claimKey: async (key) => { if (claimed.has(key)) return false; claimed.add(key); return true },
    sendPush: async (s, p) => { log.sent.push({ sub: s.id, title: p.title }); return opts.gone?.has(s.id) ? 'gone' : 'ok' },
    deleteSubscription: async (id) => { log.deleted.push(id) },
    pruneSent: async (d) => { log.prunedBefore = d },
  }
  return { deps, log, claimed }
}

describe('runTick', () => {
  const now = new Date('2026-12-18T13:00:30Z')

  test('sends a due reminder to every subscription of every recipient', async () => {
    const { deps, log } = fakeDeps([{ data: data(), subscriptions: [sub('s-mama', 'mama'), sub('s-tata', 'tata')] }])
    expect(await runTick(deps, now)).toEqual({ sent: 2, skipped: 0, removed: 0 })
    expect(log.sent.map((s) => s.sub).sort()).toEqual(['s-mama', 's-tata'])
  })

  test('an already-claimed notification is not sent again', async () => {
    const { deps, log } = fakeDeps([{ data: data(), subscriptions: [sub('s-mama', 'mama')] }], { claimed: new Set([`dose:F:${T}:0:mama`]) })
    expect(await runTick(deps, now)).toEqual({ sent: 0, skipped: 1, removed: 0 })
    expect(log.sent).toEqual([])
  })

  test('a subscription the push service no longer knows is removed', async () => {
    const { deps, log } = fakeDeps([{ data: data(), subscriptions: [sub('s-old', 'mama')] }], { gone: new Set(['s-old']) })
    expect(await runTick(deps, now)).toEqual({ sent: 0, skipped: 0, removed: 1 })
    expect(log.deleted).toEqual(['s-old'])
  })

  test('"given" message does not go to the phone of the parent who gave the dose', async () => {
    const f = data({ events: [{ id: 'e1', medicationId: 'm1', scheduledFor: T, status: 'given', byMemberId: 'mama', at: '2026-12-18T13:00:10.000Z' }] })
    const { deps, log } = fakeDeps([{ data: f, subscriptions: [sub('s-mama', 'mama'), sub('s-tata', 'tata')] }])
    await runTick(deps, now)
    expect(log.sent).toEqual([{ sub: 's-tata', title: '✓ Zosia · Antybiotyk 5 ml' }])
  })

  test('old entries of the sent log are pruned after 7 days', async () => {
    const { deps, log } = fakeDeps([])
    await runTick(deps, now)
    expect(log.prunedBefore?.toISOString()).toBe('2026-12-11T13:00:30.000Z')
  })

  test('a push that throws does not stop the other phones of the same notification', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { deps, log } = fakeDeps([{ data: data(), subscriptions: [sub('s-bad', 'mama'), sub('s-tata', 'tata')] }])
    deps.sendPush = async (s, p) => { if (s.id === 's-bad') throw new Error('network'); log.sent.push({ sub: s.id, title: p.title }); return 'ok' }
    expect(await runTick(deps, now)).toEqual({ sent: 1, skipped: 0, removed: 0 })
    expect(log.sent.map((s) => s.sub)).toEqual(['s-tata'])
  })

  test('one failing family does not stop the others', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { deps, log } = fakeDeps([
      { data: data({ familyId: 'BAD', members: [{ id: 'x', userId: 'u', displayName: 'X' }] }), subscriptions: [sub('s-x', 'x')] },
      { data: data(), subscriptions: [sub('s-mama', 'mama')] },
    ])
    deps.sendPush = async (s, p) => { if (s.id === 's-x') throw new Error('boom'); log.sent.push({ sub: s.id, title: p.title }); return 'ok' }
    const r = await runTick(deps, now)
    expect(log.sent.map((s) => s.sub)).toEqual(['s-mama'])
    expect(r.sent).toBe(1)
  })
})

describe('eventsSince (loader contract)', () => {
  test('events are loaded from local midnight of yesterday', () => {
    expect(eventsSince(new Date('2026-12-18T23:05:30Z')).toISOString()).toBe('2026-12-17T23:00:00.000Z')
  })
})
