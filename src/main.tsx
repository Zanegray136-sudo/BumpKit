import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import Hub from './components/Hub'
import GlobalSearch from './components/GlobalSearch'
import { tableModules } from './data/modules'
import './index.css'
import { decodeProject } from './utils/shareLink'
import { getSharedView, startSharedView } from './utils/sharedView'
import { setViewShow } from './utils/viewShow'
import { emptyShow } from './utils/show'

/** The hub is the front door: an empty address, or #/hub. Any page of the LED planner goes straight to it. */
const SignalPage = lazy(() => import('./components/SignalPage'))
const LightingPage = lazy(() => import('./components/LightingPage'))
const RackPage = lazy(() => import('./components/RackPage'))
const TablePage = lazy(() => import('./components/TablePage'))
const tableFor = () => tableModules.find((m) => window.location.hash === `#/${m.id}`)
const isSignal = () => window.location.hash === '#/signal'
const isLighting = () => window.location.hash === '#/lighting'
const isRack = () => window.location.hash === '#/rack'
const isHub = () => /^#?\/?(hub)?$/.test(window.location.hash)

function Root({ App }: { App: ComponentType }) {
  const [route, setRoute] = useState(() => (isSignal() ? 'signal' : isLighting() ? 'lighting' : isRack() ? 'rack' : tableFor() ? 'table' : isHub() ? 'hub' : 'app'))
  useEffect(() => {
    const on = () => setRoute(isSignal() ? 'signal' : isLighting() ? 'lighting' : isRack() ? 'rack' : tableFor() ? 'table' : isHub() ? 'hub' : 'app')
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  if (route === 'signal') {
    return (
      <Suspense fallback={null}>
        <SignalPage />
      </Suspense>
    )
  }
  if (route === 'lighting') {
    return (
      <Suspense fallback={null}>
        <LightingPage />
      </Suspense>
    )
  }
  if (route === 'rack') {
    return (
      <Suspense fallback={null}>
        <RackPage />
      </Suspense>
    )
  }
  if (route === 'table') {
    const mod = tableFor()
    if (mod) {
      return (
        <Suspense fallback={null}>
          <TablePage key={mod.id} mod={mod} />
        </Suspense>
      )
    }
  }
  return route === 'hub' ? <Hub /> : <App />
}

/** Opens a shared link (if there is one), then starts the app. */
async function boot() {
  const shared = new URLSearchParams(window.location.search).get('p')
  if (shared) {
    const file = await decodeProject(shared)
    // Take the data out of the address bar so a refresh doesn't ask again.
    window.history.replaceState(null, '', window.location.pathname + window.location.hash)
    if (!file) {
      window.alert("That share link couldn't be read. It may have been cut short when it was copied.")
    } else {
      // Open it for viewing. The project saved in this browser is left alone.
      startSharedView(file)
      // A shared project opens in the planner, not the hub.
      if (isHub()) window.location.hash = '/project'
    }
  }
  // While viewing a shared project, its show data is read from the link and nothing is saved here.
  const viewing = getSharedView()
  if (viewing) setViewShow(viewing.show ?? emptyShow())
  // Loaded after the link is handled, because the app reads the saved project when it starts.
  const { default: App } = await import('./App.tsx')
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root App={App} />
      <GlobalSearch />
    </StrictMode>,
  )
}

void boot()

// Offline support, only in the built site (the dev server would cache stale code).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // If a new version takes over a page that was already open, offer a reload.
  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) window.dispatchEvent(new Event('pixelplan-update'))
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* the app still works online without it */
    })
  })
}
