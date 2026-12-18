// @vitest-environment node
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { asUser, createUser, db, resetDb, seedFamily, type Seeded } from './helpers.ts'

let c: pg.Client
let A: Seeded
beforeAll(async () => { c = await db() })
afterAll(async () => { await c.end() })
beforeEach(async () => {
  await resetDb(c)
  A = await seedFamily(c, 'a@example.com', 'Mama')
})

const save = (userId: string, endpoint: string) =>
  asUser(c, userId, (cl) => cl.query("select save_push_subscription($1, 'key', 'auth')", [endpoint]))
const owners = async (endpoint: string) =>
  (await c.query('select member_id from push_subscriptions where endpoint = $1', [endpoint])).rows.map((r) => r.member_id)

test('saving the same phone twice keeps one subscription', async () => {
  await save(A.userId, 'https://push/1')
  await save(A.userId, 'https://push/1')
  expect(await owners('https://push/1')).toEqual([A.memberId])
})

test('a phone that switches account moves its subscription to the new member', async () => {
  const B = await seedFamily(c, 'b@example.com', 'B')
  await save(A.userId, 'https://push/1')
  await save(B.userId, 'https://push/1')
  expect(await owners('https://push/1')).toEqual([B.memberId])
})

test('only family members can save a subscription', async () => {
  const u = await createUser(c, 'n@example.com')
  await expect(save(u, 'https://push/1')).rejects.toThrow('not_member')
})
