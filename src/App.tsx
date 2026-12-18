import { useCallback, useEffect, useState } from 'react'
import type { Api } from './data/api.ts'
import { go } from './lib/route.ts'
import { isIos, isStandalone } from './lib/platform.ts'
import { InstallGuide } from './screens/InstallGuide.tsx'
import { Login } from './screens/Login.tsx'
import { Main } from './screens/Main.tsx'
import { Onboarding } from './screens/Onboarding.tsx'

type Stage = 'loading' | 'install' | 'login' | 'onboarding' | 'main'

export default function App({ api }: { api: Api }) {
  const [stage, setStage] = useState<Stage>('loading')

  const refresh = useCallback(async () => {
    // iPhone: a home-screen app does not share the login with Safari, so install first.
    if (isIos() && !isStandalone()) return setStage('install')
    if (!(await api.session())) return setStage('login')
    setStage((await api.myMember()) ? 'main' : 'onboarding')
  }, [api])

  useEffect(() => { void refresh() }, [refresh])

  return (
    <div className="app">
      <header className="app-header">
        <h1>Leki dziecka</h1>
        {stage === 'main' && <button type="button" className="icon" aria-label="Ustawienia" onClick={() => go('ustawienia')}>⚙️</button>}
      </header>
      {stage === 'install' && <InstallGuide />}
      {stage === 'login' && <Login api={api} onDone={refresh} />}
      {stage === 'onboarding' && <Onboarding api={api} onDone={refresh} />}
      {stage === 'main' && <Main api={api} />}
    </div>
  )
}
