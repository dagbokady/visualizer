import { lazy, Suspense, useLayoutEffect, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist/wght.css'
import '@xyflow/react/dist/style.css'
import './styles.css'
import { ON_SITE, showsLanding } from './site'

const App = lazy(() => import('./App'))
const Landing = lazy(() => import('./Landing'))

const listen = (fn: () => void) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn) }
function Root() {
  const landing = useSyncExternalStore(listen, () => showsLanding(location.hash, ON_SITE))
  // L'application s'ouvre en haut, même si le bouton cliqué était en bas de la vitrine.
  useLayoutEffect(() => { if (!landing) window.scrollTo(0, 0) }, [landing])
  return <Suspense fallback={null}>{landing ? <Landing /> : <App />}</Suspense>
}
createRoot(document.getElementById('root')!).render(<Root />)
