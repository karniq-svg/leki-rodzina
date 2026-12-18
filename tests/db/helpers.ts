import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'

const URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/leki_test'
const root = join(import.meta.dirname, '..', '..')

export async function db(): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: URL })
  await c.connect()
  return c
}

/** Fresh schema: Supabase stub plus every migration, in order. */
export async function resetDb(c: pg.Client): Promise<void> {
  await c.query('drop schema if exists public cascade; drop schema if exists auth cascade; create schema public;')
  await c.query(readFileSync(join(root, 'tests/db/supabase-stub.sql'), 'utf8'))
  const dir = join(root, 'supabase/migrations')
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await c.query(readFileSync(join(dir, f), 'utf8'))
  }
}

export async function createUser(c: pg.Client, email: string): Promise<string> {
  const { rows } = await c.query('insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id', [email])
  return rows[0].id
}

/** Runs `fn` inside a transaction as the given signed-in user (role authenticated). */
export async function asUser<T>(c: pg.Client, userId: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  await c.query('begin')
  try {
    await c.query('set local role authenticated')
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [userId])
    const result = await fn(c)
    await c.query('commit')
    return result
  } catch (e) {
    await c.query('rollback')
    throw e
  }
}

export type Seeded = { userId: string; familyId: string; memberId: string; childId: string; medicationId: string }

/** As superuser: a family with one member, one child and one daily medication. */
export async function seedFamily(c: pg.Client, email: string, name: string): Promise<Seeded> {
  const userId = await createUser(c, email)
  const familyId = (await c.query('insert into families default values returning id')).rows[0].id
  const memberId = (await c.query('insert into members (family_id, user_id, display_name) values ($1, $2, $3) returning id', [familyId, userId, name])).rows[0].id
  const childId = (await c.query("insert into children (family_id, name, color) values ($1, 'Zosia', '#2B8FD6') returning id", [familyId])).rows[0].id
  const medicationId = (await c.query("insert into medications (family_id, child_id, name, kind, dose) values ($1, $2, 'Antybiotyk', 'lek', '5 ml') returning id", [familyId, childId])).rows[0].id
  return { userId, familyId, memberId, childId, medicationId }
}
