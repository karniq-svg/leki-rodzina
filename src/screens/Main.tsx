import type { Api } from '../data/api.ts'
import { useFamilyData } from '../data/useFamilyData.ts'
import { TabBar } from '../components/TabBar.tsx'
import { useRoute } from '../lib/route.ts'

/** Signed-in part of the app: one screen per tab. */
export function Main({ api }: { api: Api }) {
  const route = useRoute()
  const { snap } = useFamilyData(api)
  return (
    <>
      <main>{snap ? <p className="muted">{route}</p> : <p className="muted">Wczytywanie…</p>}</main>
      <TabBar current={route} />
    </>
  )
}
