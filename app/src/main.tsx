import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { createMockEngine } from './engine/mockEngine'
import { remoteEngine } from './lib/sync'
import { createFixtureEngine } from './engine/fixtures'

// Swap `createMockEngine()` for the real engine when it lands (see src/contract.ts).
const view = new URLSearchParams(location.search).get('view') === 'stage' ? 'stage' : 'host'
const fixture = new URLSearchParams(location.search).get('fixture')
const engine = fixture ? createFixtureEngine(fixture) : view === 'stage' ? remoteEngine() : createMockEngine()

createRoot(document.getElementById('root')!).render(
  <StrictMode><App engine={engine} view={view} /></StrictMode>,
)
