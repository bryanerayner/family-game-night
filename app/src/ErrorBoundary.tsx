import { Component, type ReactNode } from 'react'

/** If anything in the UI throws mid-party, keep the room's screen alive and let the host recover. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { err?: Error; n: number }> {
  state = { err: undefined as Error | undefined, n: 0 }
  static getDerivedStateFromError(err: Error) { return { err } }
  componentDidCatch(err: Error) { console.error('[ui] render error', err) }
  render() {
    if (!this.state.err) return <div key={this.state.n} style={{ height: '100%' }}>{this.props.children}</div>
    return (
      <div style={{ height: '100%', display: 'grid', placeItems: 'center', textAlign: 'center', padding: 40, background: 'radial-gradient(900px 600px at 50% 30%, #14513a, #07241a)' }}>
        <div>
          <div style={{ fontSize: 96 }}>🎄</div>
          <h1 style={{ fontFamily: 'var(--font-d)', fontSize: 56, margin: '8px 0' }}>One sec, we’re fixing a snowflake…</h1>
          <p style={{ fontSize: 22, opacity: 0.85 }}>Your scores are safe. Press <b>Retry</b> (or reload the page: everything is saved).</p>
          <button className="btn" style={{ marginTop: 24, fontSize: 22, padding: '14px 32px', background: '#e0a22c', color: '#2a1c02' }} onClick={() => this.setState((s) => ({ err: undefined, n: s.n + 1 }))}>Retry</button>
        </div>
      </div>
    )
  }
}
