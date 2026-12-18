// @vitest-environment node
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { asUser, db, resetDb, seedFamily, type Seeded } from './helpers.ts'

let c: pg.Client
let A: Seeded

beforeAll(async () => { c = await db() })
afterAll(async () => { await c.end() })
beforeEach(async () => {
  await resetDb(c)
  A = await seedFamily(c, 'a@example.com', 'Mama')
})

test('a recorded dose keeps the amount it was given with, even after the medicine is edited', async () => {
  await c.query("update medications set dose = '5 ml' where id = $1", [A.medicationId])
  const ev = await asUser(c, A.userId, async (cl) => (await cl.query(
    "insert into dose_events (medication_id, scheduled_for, status) values ($1, '2026-12-18T07:00:00Z', 'given') returning dose", [A.medicationId])).rows[0])
  expect(ev.dose).toBe('5 ml')
  await asUser(c, A.userId, (cl) => cl.query("update medications set dose = '7,5 ml' where id = $1", [A.medicationId]))
  const after = (await c.query('select dose from dose_events')).rows[0]
  expect(after.dose).toBe('5 ml')
})

test('the phone cannot write the stored amount itself', async () => {
  await expect(asUser(c, A.userId, (cl) => cl.query(
    "insert into dose_events (medication_id, scheduled_for, status, dose) values ($1, '2026-12-18T07:00:00Z', 'given', '100 ml')", [A.medicationId])))
    .rejects.toThrow(/permission denied/)
})
