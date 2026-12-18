// Usage: SUPABASE_PROJECT_REF=… SUPABASE_ACCESS_TOKEN=… PAGES_URL=https://<user>.github.io/<repo>/ node scripts/configure-auth.mjs
import { configureAuth } from './supabase-api.mjs'

const ok = await configureAuth({ env: process.env, fetch, log: (l) => console.log(l) })
process.exit(ok ? 0 : 1)
