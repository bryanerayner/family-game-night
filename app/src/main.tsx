import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/opsz.css'
import '@fontsource/fredoka/latin-400.css'
import '@fontsource/fredoka/latin-600.css'
import '@fontsource/fredoka/latin-700.css'
import '@fontsource/nunito/latin-400.css'
import '@fontsource/nunito/latin-600.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/latin-800.css'
import '@fontsource/nunito/latin-900.css'
import App from './App'
import { ErrorBoundary } from './ErrorBoundary'
import './styles.css'
import { createEngine } from './engine/engine'
import { createFixtureEngine } from './engine/fixtures'
import { loadShow } from './engine/shows'
import { remoteEngine } from './lib/sync'
import { CueSheet } from './console/CueSheet'
import { Helper } from './helper/Helper'

const q = new URLSearchParams(location.search)
const view = q.get('view') === 'stage' ? 'stage' : 'host'
const fixture = q.get('fixture')
const root = createRoot(document.getElementById('root')!)

function Problem({ problems }: { problems: string[] }) {
  return (
    <div style={{ padding: 40, maxWidth: 900, margin: '0 auto', fontFamily: 'var(--font-b)' }}>
      <h1 style={{ fontFamily: 'var(--font-d)' }}>⚠️ The show file has a problem</h1>
      <p>Fix these in <code>shows/</code> or <code>content/library.json</code> and redeploy. (CI would have caught this before it went live.)</p>
      <pre style={{ background: '#101f19', padding: 20, borderRadius: 12, whiteSpace: 'pre-wrap' }}>{problems.join('\n')}</pre>
    </div>
  )
}

if (q.get('view') === 'helper') {
  // Phone helper mode: mounted instead of App so no host hotkeys are registered.
  document.documentElement.classList.add('hp-page')
  const loaded = loadShow(q.get('show'))
  root.render(<StrictMode>{loaded.ok ? <ErrorBoundary><Helper show={loaded.show} /></ErrorBoundary> : <Problem problems={loaded.problems} />}</StrictMode>)
} else if (q.get('print') === 'cues') {
  const loaded = loadShow(q.get('show'))
  root.render(loaded.ok ? <CueSheet show={loaded.show} /> : <Problem problems={loaded.problems} />)
} else if (view === 'stage' && !fixture) {
  root.render(<StrictMode><ErrorBoundary><App engine={remoteEngine()} view="stage" /></ErrorBoundary></StrictMode>)
} else if (fixture) {
  root.render(<StrictMode><ErrorBoundary><App engine={createFixtureEngine(fixture)} view={view} /></ErrorBoundary></StrictMode>)
} else {
  const loaded = loadShow(q.get('show'))
  root.render(
    <StrictMode>
      {loaded.ok ? <ErrorBoundary><App engine={createEngine({ show: loaded.show })} view="host" /></ErrorBoundary> : <Problem problems={loaded.problems} />}
    </StrictMode>,
  )
}

// Offline support: precache the build so the night works with no wifi.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}) })
}
