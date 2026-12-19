// @vitest-environment node
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { asUser, createUser, db, resetDb, seedFamily, type Seeded } from './helpers.ts'

let c: pg.Client
let A: Seeded
let tataId: string, tataUser: string

beforeAll(async () => { c = await db() })
afterAll(async () => { await c.end() })
beforeEach(async () => {
  await resetDb(c)
  A = await seedFamily(c, 'a@example.com', 'Mama')
  tataUser = await createUser(c, 't@example.com')
  tataId = (await c.query('insert into members (family_id, user_id, display_name) values ($1, $2, $3) returning id', [A.familyId, tataUser, 'Tata'])).rows[0].id
})

describe('notification preferences', () => {
  test('new member starts with everything on', async () => {
    const r = (await c.query('select muted_child_ids, notify_due, notify_given, notify_expiry from members where id = $1', [tataId])).rows[0]
    expect(r).toEqual({ muted_child_ids: [], notify_due: true, notify_given: true, notify_expiry: true })
  })

  test('a member can change own notification prefs', async () => {
    await asUser(c, A.userId, (cl) => cl.query(
      'update members set muted_child_ids = $1, notify_due = false, notify_given = false, notify_expiry = false where id = $2', [[A.childId], A.memberId]))
    const r = (await c.query('select muted_child_ids, notify_due, notify_given, notify_expiry from members where id = $1', [A.memberId])).rows[0]
    expect(r).toEqual({ muted_child_ids: [A.childId], notify_due: false, notify_given: false, notify_expiry: false })
  })

  test("a member cannot change someone else's prefs", async () => {
    const res = await asUser(c, A.userId, (cl) => cl.query('update members set notify_due = false where id = $1', [tataId]))
    expect(res.rowCount).toBe(0)
    expect((await c.query('select notify_due from members where id = $1', [tataId])).rows[0].notify_due).toBe(true)
  })
})
