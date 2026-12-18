// Usage: SUPABASE_PROJECT_REF=… SUPABASE_ACCESS_TOKEN=… TICK_SECRET=… node scripts/apply-sql.mjs file.sql [...]
import { readFile } from 'node:fs/promises'
import { applySqlFiles } from './supabase-api.mjs'

const ok = await applySqlFiles(process.argv.slice(2), {
  env: process.env, fetch, readFile: (f) => readFile(f, 'utf8'), log: (l) => console.log(l),
})
process.exit(ok ? 0 : 1)
