import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './theme.css'
import App from './App.tsx'
import type { Api } from './data/api.ts'
import { createSupabaseApi } from './data/supabaseApi.ts'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const root = createRoot(document.getElementById('root')!)

const show = (api: Api) => root.render(<StrictMode><App api={api} /></StrictMode>)

// `?demo=1` runs on sample data in memory – development builds only (removed from the production bundle).
if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
  void import('./data/demo.ts').then(async ({ createDemoApi }) => show(await createDemoApi()))
} else if (!url || !key) {
  root.render(<p style={{ padding: 16 }}>Brak konfiguracji aplikacji (adres i klucz Supabase).</p>)
} else {
  show(createSupabaseApi(url, key))
}
