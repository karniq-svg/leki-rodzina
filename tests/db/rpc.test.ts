// @vitest-environment node
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { asUser, createUser, db, resetDb, seedFamily, type Seeded } from './helpers.ts'

let c: pg.Client
let A: Seeded
beforeAll(async () => { c = await db() })
afterAll(async () => { await c.end() })
beforeEach(async () => {
  await resetDb(c)
  A = await seedFamily(c, 'a@example.com', 'Mama')
})

const q = (userId: string, sql: string, params: unknown[] = []) => asUser(c, userId, (cl) => cl.query(sql, params))
const newMed = async (userId: string) => (await q(userId,
  "insert into medications (child_id, name, kind, dose) values ($1, 'Witamina D', 'suplement', '1 kropla') returning id", [A.childId])).rows[0].id as string
const replace = (userId: string, med: string, times: string[], start = '2026-12-18', end: string | null = null) =>
  q(userId, 'select replace_schedule($1, $2::text[], null, $3::date, $4::date) as id', [med, times, start, end])
const openSchedules = async (med: string) =>
  (await c.query('select * from schedules where medication_id = $1 and valid_to is null', [med])).rows

describe('family and invites', () => {
  test('a user can create only one family', async () => {
    const u = await createUser(c, 'new@example.com')
    const fam = (await q(u, "select create_family('Tata') as id")).rows[0].id
    expect((await c.query('select family_id, display_name from members where user_id = $1', [u])).rows[0])
      .toEqual({ family_id: fam, display_name: 'Tata' })
    await expect(q(u, "select create_family('Tata')")).rejects.toThrow('already_member')
  })

  test('invite code joins the second parent to the same family, once', async () => {
    const invite = (await q(A.userId, 'select * from create_invite()')).rows[0]
    expect(invite.code).toMatch(/^\d{6}$/)
    expect(new Date(invite.expires_at).getTime() - Date.now()).toBeGreaterThan(23.9 * 3600_000)
    const tata = await createUser(c, 't@example.com')
    const fam = (await q(tata, 'select join_family($1, $2) as id', [invite.code, 'Tata'])).rows[0].id
    expect(fam).toBe(A.familyId)
    const kids = (await q(tata, 'select id from children')).rows
    expect(kids.map((r) => r.id)).toEqual([A.childId])
    const other = await createUser(c, 'x@example.com')
    expect((await q(other, 'select join_family($1, $2) as id', [invite.code, 'Ktoś'])).rows[0].id).toBeNull()
  })

  test('expired code is rejected', async () => {
    const { code } = (await q(A.userId, 'select * from create_invite()')).rows[0]
    await c.query("update invites set expires_at = now() - interval '1 minute'")
    const u = await createUser(c, 't@example.com')
    expect((await q(u, 'select join_family($1, $2) as id', [code, 'Tata'])).rows[0].id).toBeNull()
  })

  test('a member of a family cannot join another', async () => {
    const B = await seedFamily(c, 'b@example.com', 'B')
    const { code } = (await q(B.userId, 'select * from create_invite()')).rows[0]
    await expect(q(A.userId, 'select join_family($1, $2)', [code, 'Mama'])).rejects.toThrow('already_member')
  })

  test('guessing codes is locked out after 5 wrong tries in an hour', async () => {
    const { code } = (await q(A.userId, 'select * from create_invite()')).rows[0]
    const u = await createUser(c, 'guess@example.com')
    for (let i = 0; i < 5; i++) {
      const wrong = String((Number(code) + 1 + i) % 1_000_000).padStart(6, '0')
      expect((await q(u, 'select join_family($1, $2) as id', [wrong, 'X'])).rows[0].id).toBeNull()
    }
    await expect(q(u, 'select join_family($1, $2)', [code, 'X'])).rejects.toThrow('too_many_attempts')
  })

  test('a family has only one active invite code at a time', async () => {
    const first = (await q(A.userId, 'select * from create_invite()')).rows[0].code
    const second = (await q(A.userId, 'select * from create_invite()')).rows[0].code
    const u = await createUser(c, 't@example.com')
    if (first !== second) expect((await q(u, 'select join_family($1, $2) as id', [first, 'Tata'])).rows[0].id).toBeNull()
    expect((await q(u, 'select join_family($1, $2) as id', [second, 'Tata'])).rows[0].id).toBe(A.familyId)
  })

  test('a code with spaces around it still works', async () => {
    const { code } = (await q(A.userId, 'select * from create_invite()')).rows[0]
    const u = await createUser(c, 't@example.com')
    expect((await q(u, 'select join_family($1, $2) as id', [` ${code} `, 'Tata'])).rows[0].id).toBe(A.familyId)
  })

  test('only members can create invites', async () => {
    const u = await createUser(c, 'n@example.com')
    await expect(q(u, 'select * from create_invite()')).rejects.toThrow('not_member')
  })

  test("cannot remove a member of another family", async () => {
    const B = await seedFamily(c, 'b@example.com', 'B')
    await expect(q(B.userId, 'select remove_member($1)', [A.memberId])).rejects.toThrow('not_allowed')
  })

  test('can remove a member of own family', async () => {
    const { code } = (await q(A.userId, 'select * from create_invite()')).rows[0]
    const tata = await createUser(c, 't@example.com')
    await q(tata, 'select join_family($1, $2)', [code, 'Tata'])
    const tataMember = (await c.query('select id from members where user_id = $1', [tata])).rows[0].id
    await q(A.userId, 'select remove_member($1)', [tataMember])
    expect((await c.query('select count(*)::int as n from members where family_id = $1', [A.familyId])).rows[0].n).toBe(1)
  })
})

describe('replace_schedule', () => {
  test('first plan of a medication starts at local midnight of the start date', async () => {
    const med = await newMed(A.userId)
    await replace(A.userId, med, ['08:00'])
    const [s] = await openSchedules(med)
    expect(s.valid_from.toISOString()).toBe('2026-12-17T23:00:00.000Z')
    expect(s.times).toEqual(['08:00'])
  })

  test('changing the plan mid-day closes the old plan now and keeps recorded doses', async () => {
    const med = await newMed(A.userId)
    await replace(A.userId, med, ['08:00', '20:00'])
    await q(A.userId, "insert into dose_events (medication_id, scheduled_for, status) values ($1, '2026-12-18T07:00:00Z', 'given')", [med])
    const before = Date.now()
    await replace(A.userId, med, ['08:00', '21:00'])
    const open = await openSchedules(med)
    expect(open).toHaveLength(1)
    expect(open[0].times).toEqual(['08:00', '21:00'])
    expect(open[0].valid_from.getTime()).toBeGreaterThanOrEqual(before - 1000)
    const closed = (await c.query('select valid_to from schedules where medication_id = $1 and valid_to is not null', [med])).rows
    expect(closed).toHaveLength(1)
    expect(Math.abs(closed[0].valid_to.getTime() - open[0].valid_from.getTime())).toBeLessThan(1000)
    expect((await c.query('select count(*)::int as n from dose_events where medication_id = $1', [med])).rows[0].n).toBe(1)
  })

  test('invalid times are rejected', async () => {
    const med = await newMed(A.userId)
    await expect(replace(A.userId, med, ['8:00'])).rejects.toThrow('invalid_times')
    await expect(replace(A.userId, med, [])).rejects.toThrow('invalid_times')
    await expect(replace(A.userId, med, ['24:00'])).rejects.toThrow('invalid_times')
  })

  test("cannot change another family's medication", async () => {
    const B = await seedFamily(c, 'b@example.com', 'B')
    await expect(replace(B.userId, A.medicationId, ['08:00'])).rejects.toThrow('not_allowed')
  })

  test('an ended medication cannot get a new plan', async () => {
    const med = await newMed(A.userId)
    await replace(A.userId, med, ['08:00'])
    await q(A.userId, 'select end_medication($1)', [med])
    await expect(replace(A.userId, med, ['09:00'])).rejects.toThrow('not_allowed')
  })

  test('weekdays must be 1..7 and the end date not before the start', async () => {
    const med = await newMed(A.userId)
    await expect(q(A.userId, "select replace_schedule($1, '{08:00}', '{0,8}', '2026-12-18', null)", [med])).rejects.toThrow('invalid_weekdays')
    await expect(q(A.userId, "select replace_schedule($1, '{08:00}', '{}', '2026-12-18', null)", [med])).rejects.toThrow('invalid_weekdays')
    await expect(replace(A.userId, med, ['08:00'], '2026-12-18', '2026-12-17')).rejects.toThrow('invalid_dates')
    await q(A.userId, "select replace_schedule($1, '{08:00}', '{1,3}', '2026-12-18', '2026-12-24')", [med])
    expect((await openSchedules(med))[0].weekdays).toEqual([1, 3])
  })

  test('ending a medication closes its plan', async () => {
    const med = await newMed(A.userId)
    await replace(A.userId, med, ['08:00'])
    await q(A.userId, 'select end_medication($1)', [med])
    expect(await openSchedules(med)).toEqual([])
    expect((await c.query('select ended_at from medications where id = $1', [med])).rows[0].ended_at).not.toBeNull()
  })
})
