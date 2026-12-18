// @vitest-environment node
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { asUser, db, resetDb, seedFamily, type Seeded } from './helpers.ts'

let c: pg.Client
let A: Seeded, B: Seeded
const T = '2026-12-18T13:00:00Z'

beforeAll(async () => { c = await db() })
afterAll(async () => { await c.end() })
beforeEach(async () => {
  await resetDb(c)
  A = await seedFamily(c, 'a@example.com', 'Mama')
  B = await seedFamily(c, 'b@example.com', 'Tata B')
})

const insertDose = (cl: pg.Client, medicationId: string) =>
  cl.query("insert into dose_events (medication_id, scheduled_for, status) values ($1, $2, 'given') returning *", [medicationId, T])

describe('row level security', () => {
  test('a user sees only their own family', async () => {
    const rows = await asUser(c, A.userId, async (cl) => (await cl.query('select id from children')).rows)
    expect(rows.map((r) => r.id)).toEqual([A.childId])
  })

  test('family and member are filled in automatically', async () => {
    const child = await asUser(c, A.userId, async (cl) =>
      (await cl.query("insert into children (name, color) values ('Kuba', '#7CC4F2') returning family_id")).rows[0])
    expect(child.family_id).toBe(A.familyId)
    const ev = await asUser(c, A.userId, async (cl) => (await insertDose(cl, A.medicationId)).rows[0])
    expect(ev.by_member_id).toBe(A.memberId)
  })

  test("cannot record a dose for another family's medication", async () => {
    await expect(asUser(c, A.userId, (cl) => insertDose(cl, B.medicationId))).rejects.toThrow(/row-level security/)
  })

  test('the same dose can be recorded only once (two parents at once)', async () => {
    await asUser(c, A.userId, (cl) => insertDose(cl, A.medicationId))
    await expect(asUser(c, A.userId, (cl) => insertDose(cl, A.medicationId))).rejects.toMatchObject({ code: '23505' })
  })

  test('own dose can be undone within 10 minutes, not later', async () => {
    const id = (await asUser(c, A.userId, (cl) => insertDose(cl, A.medicationId))).rows[0].id
    const del = await asUser(c, A.userId, (cl) => cl.query('delete from dose_events where id = $1', [id]))
    expect(del.rowCount).toBe(1)
    const old = (await asUser(c, A.userId, (cl) => insertDose(cl, A.medicationId))).rows[0].id
    await c.query("update dose_events set at = now() - interval '11 minutes' where id = $1", [old])
    const late = await asUser(c, A.userId, (cl) => cl.query('delete from dose_events where id = $1', [old]))
    expect(late.rowCount).toBe(0)
  })

  test("another parent's dose cannot be undone", async () => {
    const tata = await c.query("insert into auth.users (id, email) values (gen_random_uuid(), 't@example.com') returning id")
    await c.query("insert into members (family_id, user_id, display_name) values ($1, $2, 'Tata')", [A.familyId, tata.rows[0].id])
    const id = (await asUser(c, A.userId, (cl) => insertDose(cl, A.medicationId))).rows[0].id
    const del = await asUser(c, tata.rows[0].id, (cl) => cl.query('delete from dose_events where id = $1', [id]))
    expect(del.rowCount).toBe(0)
  })

  test('sent notifications log is not readable by users', async () => {
    await expect(asUser(c, A.userId, (cl) => cl.query('select * from sent_notifications'))).rejects.toThrow(/permission denied/)
  })

  test("cannot register a push subscription for someone else's member", async () => {
    await expect(asUser(c, A.userId, (cl) => cl.query(
      "insert into push_subscriptions (member_id, endpoint, p256dh, auth) values ($1, 'https://push/x', 'k', 'a')", [B.memberId],
    ))).rejects.toThrow(/row-level security/)
  })

  test('members can rename themselves but cannot move to another family', async () => {
    await asUser(c, A.userId, (cl) => cl.query("update members set display_name = 'Mamusia' where id = $1", [A.memberId]))
    expect((await c.query('select display_name from members where id = $1', [A.memberId])).rows[0].display_name).toBe('Mamusia')
    await expect(asUser(c, A.userId, (cl) => cl.query('update members set family_id = $1 where id = $2', [B.familyId, A.memberId])))
      .rejects.toThrow(/permission denied/)
  })

  test('schedules cannot be written directly (only through functions)', async () => {
    await expect(asUser(c, A.userId, (cl) => cl.query(
      "insert into schedules (medication_id, times, start_date, valid_from) values ($1, '{08:00}', '2026-12-18', now())", [A.medicationId],
    ))).rejects.toThrow(/permission denied|row-level security/)
  })
})
