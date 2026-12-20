// @vitest-environment node
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { asUser, db, resetDb, seedFamily, type Seeded } from './helpers.ts'

let c: pg.Client
let A: Seeded
beforeAll(async () => { c = await db() })
afterAll(async () => { await c.end() })
beforeEach(async () => { await resetDb(c); A = await seedFamily(c, 'a@example.com', 'Mama') })

const plan = (times: string, anytime: boolean, remindAt: string | null) => asUser(c, A.userId, (cl) => cl.query(
  'select replace_schedule($1, $2::text[], null, $3::date, null, $4, $5) as id', [A.medicationId, times, '2026-12-18', anytime, remindAt]))
const current = async () => (await c.query('select times, anytime, remind_at from schedules where medication_id = $1 and valid_to is null', [A.medicationId])).rows[0]

test('an any-time plan has no times and an optional reminder hour', async () => {
  await plan('{}', true, '20:00')
  expect(await current()).toEqual({ times: [], anytime: true, remind_at: '20:00' })
  await plan('{}', true, null)
  expect(await current()).toEqual({ times: [], anytime: true, remind_at: null })
})

test('the old five-argument call still makes a timed plan', async () => {
  await asUser(c, A.userId, (cl) => cl.query("select replace_schedule($1, '{08:00}', null, '2026-12-18', null)", [A.medicationId]))
  expect(await current()).toEqual({ times: ['08:00'], anytime: false, remind_at: null })
})

test('bad combinations are refused', async () => {
  await expect(plan('{}', true, '25:00')).rejects.toThrow('invalid_times')
  await expect(plan('{08:00}', true, null)).rejects.toThrow('invalid_times')
  await expect(plan('{08:00}', false, '20:00')).rejects.toThrow('invalid_times')
  await expect(plan('{}', false, null)).rejects.toThrow('invalid_times')
})
