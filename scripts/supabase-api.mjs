// Helpers for the Supabase Management API (https://api.supabase.com). Used by apply-sql.mjs and configure-auth.mjs.

const API = 'https://api.supabase.com/v1/projects'

/** Replaces PROJECT_REF and TICK_SECRET_VALUE (used in supabase/setup/cron.sql) with values from env. */
export function fillPlaceholders(sql, env) {
  const values = { PROJECT_REF: env.SUPABASE_PROJECT_REF, TICK_SECRET_VALUE: env.TICK_SECRET }
  return sql.replace(/\b(PROJECT_REF|TICK_SECRET_VALUE)\b/g, (name) => {
    const v = values[name]
    if (!v) throw new Error(`${name === 'PROJECT_REF' ? 'SUPABASE_PROJECT_REF' : 'TICK_SECRET'} is not set`)
    return v
  })
}

function request(env, fetch, path, method, body) {
  if (!env.SUPABASE_PROJECT_REF || !env.SUPABASE_ACCESS_TOKEN) throw new Error('SUPABASE_PROJECT_REF and SUPABASE_ACCESS_TOKEN must be set')
  return fetch(`${API}/${env.SUPABASE_PROJECT_REF}${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** Runs each SQL file in order; stops at the first error. Returns true when all succeeded. */
export async function applySqlFiles(files, { env, fetch, readFile, log }) {
  for (const file of files) {
    const query = fillPlaceholders(await readFile(file), env)
    const res = await request(env, fetch, '/database/query', 'POST', { query })
    if (!res.ok) {
      log(`ERROR ${file}: ${await res.text()}`)
      return false
    }
    log(`OK    ${file}`)
  }
  return true
}

const EMAIL = `<h2>Leki rodzinne</h2>
<p>Twój kod logowania: {{ .Token }}</p>
<p>Wpisz go w aplikacji. Kod jest ważny 10 minut.</p>
<p>Jeśli to nie Ty prosisz o kod, zignoruj tę wiadomość.</p>`

/** Login by a 6-digit code typed in the app (no links), and the app's address as the site URL. */
export function authConfig(pagesUrl) {
  return {
    site_url: pagesUrl,
    uri_allow_list: `${pagesUrl}**`,
    mailer_otp_exp: 600,
    mailer_subjects_magic_link: 'Kod logowania – Leki rodzinne',
    mailer_templates_magic_link_content: EMAIL,
    mailer_subjects_confirmation: 'Kod logowania – Leki rodzinne',
    mailer_templates_confirmation_content: EMAIL,
  }
}

export async function configureAuth({ env, fetch, log }) {
  if (!env.PAGES_URL) throw new Error('PAGES_URL must be set')
  const res = await request(env, fetch, '/config/auth', 'PATCH', authConfig(env.PAGES_URL))
  log(res.ok ? 'OK    auth config' : `ERROR auth config: ${await res.text()}`)
  return res.ok
}
