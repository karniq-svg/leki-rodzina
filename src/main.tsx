import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './theme.css'
import App from './App.tsx'
import { createSupabaseApi } from './data/supabaseApi.ts'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const root = createRoot(document.getElementById('root')!)

if (!url || !key) {
  root.render(<p style={{ padding: 16 }}>Brak konfiguracji aplikacji (adres i klucz Supabase).</p>)
} else {
  root.render(
    <StrictMode>
      <App api={createSupabaseApi(url, key)} />
    </StrictMode>,
  )
}
