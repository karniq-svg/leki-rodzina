import { expect, test } from 'vitest'
import { applySqlFiles, authConfig, configureAuth, fillPlaceholders } from '../../scripts/supabase-api.mjs'

type Call = { url: string; init: RequestInit }
function fakeFetch(responses: Array<{ status: number; body: string }>) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    const r = responses.shift() ?? { status: 201, body: '[]' }
    return new Response(r.body, { status: r.status })
  }
  return { fetch, calls }
}

const env = { SUPABASE_PROJECT_REF: 'abcdefghijklmnop', SUPABASE_ACCESS_TOKEN: 'sbp_x', TICK_SECRET: 's3cret', PAGES_URL: 'https://example.github.io/leki/' }

test('placeholders in cron.sql are filled from the environment', () => {
  expect(fillPlaceholders("select 'https://PROJECT_REF.supabase.co', 'TICK_SECRET_VALUE'", env))
    .toBe("select 'https://abcdefghijklmnop.supabase.co', 's3cret'")
})

test('a placeholder without a value is an error, not a silent empty secret', () => {
  expect(() => fillPlaceholders("select 'TICK_SECRET_VALUE'", { ...env, TICK_SECRET: '' })).toThrow('TICK_SECRET')
})

test('each SQL file is posted to the Management API in order; the first error stops the run', async () => {
  const { fetch, calls } = fakeFetch([{ status: 201, body: '[]' }, { status: 400, body: '{"message":"relation exists"}' }])
  const log: string[] = []
  const files = { 'a.sql': 'select 1', 'b.sql': 'select 2', 'c.sql': 'select 3' }
  const ok = await applySqlFiles(Object.keys(files), { env, fetch, readFile: async (f: string) => files[f as keyof typeof files], log: (l: string) => log.push(l) })
  expect(ok).toBe(false)
  expect(calls).toHaveLength(2)
  expect(calls[0].url).toBe('https://api.supabase.com/v1/projects/abcdefghijklmnop/database/query')
  expect(calls[0].init.method).toBe('POST')
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer sbp_x')
  expect(JSON.parse(calls[0].init.body as string)).toEqual({ query: 'select 1' })
  expect(log).toEqual(['OK    a.sql', 'ERROR b.sql: {"message":"relation exists"}'])
})

test('auth config sets the site URL and a Polish one-time-code email', () => {
  const c = authConfig(env.PAGES_URL)
  expect(c.site_url).toBe('https://example.github.io/leki/')
  expect(c.uri_allow_list).toBe('https://example.github.io/leki/**')
  expect(c.mailer_subjects_magic_link).toBe('Kod logowania – Leki rodzinne')
  expect(c.mailer_templates_magic_link_content).toContain('Twój kod logowania: {{ .Token }}')
  expect(c.mailer_templates_magic_link_content).not.toContain('ConfirmationURL')
  expect(c.mailer_otp_exp).toBe(600)
  // A first login of a new e-mail address uses the sign-up confirmation template: it must carry the code too.
  expect(c.mailer_subjects_confirmation).toBe('Kod logowania – Leki rodzinne')
  expect(c.mailer_templates_confirmation_content).toContain('{{ .Token }}')
})

test('configureAuth PATCHes the auth config', async () => {
  const { fetch, calls } = fakeFetch([{ status: 200, body: '{}' }])
  expect(await configureAuth({ env, fetch, log: () => {} })).toBe(true)
  expect(calls[0].url).toBe('https://api.supabase.com/v1/projects/abcdefghijklmnop/config/auth')
  expect(calls[0].init.method).toBe('PATCH')
})
