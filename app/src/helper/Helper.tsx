import { useEffect, useMemo, useRef, useState } from 'react'
import type { ResolvedSegment, ResolvedShow } from '../engine/schema'
import { storageKey } from '../engine/engine'
import './helper.css'

/**
 * Phone "helper mode" (?view=helper): a read-only run sheet for the assistant
 * setting up physical games while the host runs the show. Mounted instead of
 * App (see main.tsx), so none of the host hotkeys exist here.
 */
const LAST = 'gamenight:helper:last'
const FOLLOW = 'gamenight:helper:follow'

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

type Seg = ResolvedSegment & { rules?: string[] }

/** Best-effort live cursor: same-browser only (saved host state + the stage BroadcastChannel). */
function useLiveCursor(show: ResolvedShow): number | null {
  const fromSaved = () => {
    try {
      const txt = read(storageKey(show.id)); if (!txt) return null
      const c = JSON.parse(txt)?.core?.cursor
      return typeof c === 'number' && c >= 0 && c < show.segments.length ? c : null
    } catch { return null }
  }
  const [cur, setCur] = useState<number | null>(fromSaved)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === storageKey(show.id)) setCur(fromSaved()) }
    window.addEventListener('storage', onStorage)
    let ch: BroadcastChannel | null = null
    try { ch = new BroadcastChannel('gn-stage-sync') } catch { /* unsupported */ }
    // Listen only: never send hello/alive, so the host doesn't think a projector joined.
    if (ch) ch.onmessage = (e: MessageEvent<{ t: string; snap?: { segId?: string } }>) => {
      if (e.data?.t !== 'snap' || !e.data.snap?.segId) return
      const i = show.segments.findIndex((s) => s.id === e.data.snap!.segId)
      if (i >= 0) setCur(i)
    }
    return () => { window.removeEventListener('storage', onStorage); ch?.close() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show])
  return cur
}

const isActive = (s: Seg) => s.kind === 'active'

export function Helper({ show }: { show: ResolvedShow }) {
  const segs = show.segments as Seg[]
  const [idx, setIdxRaw] = useState<number | null>(() => {
    const id = read(LAST); const i = id ? segs.findIndex((s) => s.id === id) : -1
    return i >= 0 ? i : null
  })
  const [q, setQ] = useState('')
  const [follow, setFollowRaw] = useState(() => read(FOLLOW) === '1')
  const live = useLiveCursor(show)
  const top = useRef<HTMLDivElement>(null)

  const setIdx = (i: number | null) => {
    setIdxRaw(i)
    if (i !== null) write(LAST, segs[i].id)
    top.current?.scrollIntoView({ block: 'start' })
    window.scrollTo(0, 0)
  }
  const setFollow = (v: boolean) => { setFollowRaw(v); write(FOLLOW, v ? '1' : '0'); if (v && live !== null) setIdx(live) }

  useEffect(() => { if (follow && live !== null) setIdx(live) /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [live, follow])

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase(); if (!t) return []
    return segs.map((s, i) => ({ s, i })).filter(({ s }) => `${s.title} ${s.eyebrow ?? ''} ${s.id}`.toLowerCase().includes(t)).slice(0, 8)
  }, [q, segs])

  const nextActive = (from: number) => { for (let i = from + 1; i < segs.length; i++) if (isActive(segs[i])) return i; return -1 }
  const na = nextActive(idx ?? (live ?? -1))

  // Swipe left/right on the detail card.
  const touch = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY } }
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touch.current || idx === null) return
    const t = e.changedTouches[0]; const dx = t.clientX - touch.current.x; const dy = t.clientY - touch.current.y
    touch.current = null
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0 && idx < segs.length - 1) setIdx(idx + 1)
      if (dx > 0 && idx > 0) setIdx(idx - 1)
    }
  }

  const seg = idx !== null ? segs[idx] : null

  return (
    <div className="hp" ref={top}>
      <header className="hp-head">
        <div className="hp-brand">🎄 Helper · <span>{show.title}</span></div>
        <div className="hp-search">
          <input type="search" placeholder="🔍 Jump to a game…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search segments" />
          {matches.length > 0 && (
            <ul className="hp-results">
              {matches.map(({ s, i }) => (
                <li key={s.id}><button onClick={() => { setQ(''); setIdx(i) }}>{i + 1}. {s.emoji} {s.title}</button></li>
              ))}
            </ul>
          )}
        </div>
        {live !== null && (
          <div className="hp-live">
            <button className="hp-live-now" onClick={() => setIdx(live)}>📍 Now playing: {segs[live].emoji} {segs[live].title}</button>
            <label className="hp-follow"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow live</label>
          </div>
        )}
      </header>

      {seg === null ? (
        <main>
          {na >= 0 && <button className="hp-btn hp-nextgame" onClick={() => setIdx(na)}>⏭ Next game to set up: {segs[na].emoji} {segs[na].title}</button>}
          <ol className="hp-list">
            {segs.map((s, i) => (
              <li key={s.id}>
                <button className={`hp-row${isActive(s) ? ' active' : ''}${live === i ? ' live' : ''}`} onClick={() => setIdx(i)}>
                  <span className="n">{i + 1}</span>
                  <span className="e">{s.emoji ?? '•'}</span>
                  <span className="t">{s.title}{isActive(s) && <small>GAME</small>}</span>
                  <span className="m">{s.minutes ? `${s.minutes}′` : ''}</span>
                </button>
              </li>
            ))}
          </ol>
        </main>
      ) : (
        <main onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <button className="hp-back" onClick={() => setIdx(null)}>☰ All segments</button>
          <article className={`hp-card${isActive(seg) ? ' active' : ''}`}>
            <div className="hp-eyebrow">#{idx! + 1} of {segs.length}{seg.eyebrow ? ` · ${seg.eyebrow}` : ''}{seg.minutes ? ` · ${seg.minutes} min` : ''}{isActive(seg) ? ' · 🏃 GAME' : seg.kind === 'sit' ? ' · 🪑 trivia' : ''}</div>
            <h1>{seg.emoji} {seg.title}</h1>
            {seg.helpers && <section className="big setup"><h2>🛠 SET UP</h2><p>{seg.helpers.replace(/^\s*SET ?UP:?\s*/i, '')}</p></section>}
            {seg.props && <section className="big"><h2>🎁 PROPS</h2><p>{seg.props}</p></section>}
            {seg.who && <section className="big"><h2>👥 WHO PLAYS</h2><p>{seg.who}</p></section>}
            {seg.rules && seg.rules.length > 0 && <section className="big"><h2>📋 RULES</h2><ul>{seg.rules.map((r, i) => <li key={i}>{r}</li>)}</ul></section>}
            {seg.notes && <section className="small"><h2>Host notes</h2><p>{seg.notes}</p></section>}
            {!seg.helpers && !seg.props && !seg.who && !seg.rules?.length && !seg.notes && <p className="hp-empty">Nothing to set up for this one.</p>}
          </article>
          {na >= 0 && <button className="hp-btn hp-nextgame" onClick={() => setIdx(na)}>⏭ Next game to set up: {segs[na].emoji} {segs[na].title}</button>}
          <nav className="hp-nav">
            <button className="hp-btn" disabled={idx === 0} onClick={() => setIdx(idx! - 1)}>◀ Prev</button>
            <button className="hp-btn" disabled={idx === segs.length - 1} onClick={() => setIdx(idx! + 1)}>Next ▶</button>
          </nav>
        </main>
      )}
    </div>
  )
}
