import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { ActionPrompt } from '../contract'
import { HELP } from './keys'

export function PromptModal({ prompt, compact, onSubmit, onCancel }: { prompt: ActionPrompt; compact?: boolean; onSubmit: (text: string) => void; onCancel: () => void }) {
  if (prompt.grid) return <NameGrid prompt={prompt} compact={compact} onSubmit={onSubmit} onCancel={onCancel} />
  const [v, setV] = useState(prompt.initial ?? '')
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  // Untouched prefill => show every suggestion; once the host types, narrow them.
  const untouched = v === (prompt.initial ?? '')
  // Everyone is offered (20+ people is normal); the list scrolls. Typing narrows it.
  const matches = (prompt.suggestions ?? []).filter((s) => untouched || (s.toLowerCase().includes(v.toLowerCase()) && s !== v)).slice(0, 60)
  const [sel, setSel] = useState(-1)
  const edit = (x: string) => { setV(x); setSel(-1) }
  // Enter: the highlighted chip (↓/Tab), else the only match left, else exactly what was typed.
  const submit = () => {
    if (sel >= 0 && matches[sel]) return onSubmit(matches[sel])
    if (!untouched && v.trim() && matches.length === 1 && !(prompt.suggestions ?? []).includes(v.trim())) return onSubmit(matches[0])
    if (v.trim() || prompt.optional) onSubmit(v.trim())
  }
  const nav = (e: React.KeyboardEvent) => {
    if (!matches.length) return
    if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); setSel((i) => (i + 1) % matches.length) }
    if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) { e.preventDefault(); setSel((i) => (i <= 0 ? matches.length - 1 : i - 1)) }
  }
  return (
    <div className="scrim" onMouseDown={onCancel} data-testid="prompt">
      <motion.div className="modal" onMouseDown={(e) => e.stopPropagation()} initial={{ y: -30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }}>
        <h3>{prompt.title}</h3>
        {prompt.multiline
          ? <textarea autoFocus ref={ref} className="input" value={v} placeholder={prompt.placeholder} onChange={(e) => edit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit() }} />
          : <input autoFocus ref={ref} className="input" value={v} placeholder={prompt.placeholder} onChange={(e) => edit(e.target.value)} onKeyDown={(e) => { nav(e); if (e.key === 'Enter') submit() }} />}
        {!!matches.length && <div className="chips" style={{ maxHeight: 260, overflowY: 'auto' }}>{matches.map((m, i) => <button key={m} className={`btn ${i === sel ? 'sel' : ''}`} style={i === sel ? { outline: '3px solid #e0a22c' } : undefined} onClick={() => onSubmit(m)}>{m}</button>)}</div>}
        <div className="modal-foot"><span>{prompt.multiline ? 'Ctrl+Enter to save' : '↓/Tab to pick · Enter to confirm'} · Esc to cancel{prompt.optional ? ' · empty = skip' : ''}</span>
          <span style={{ display: 'flex', gap: 10 }}><button className="btn" onClick={onCancel}>Cancel</button><button className="btn" style={{ background: '#e0a22c', color: '#2a1c02' }} onClick={submit}>OK</button></span></div>
      </motion.div>
    </div>
  )
}

/**
 * Pick a person fast while your eyes are on the room:
 *  - type 2–3 letters (first match is already highlighted) + Enter
 *  - or a family's number (1–9) to show just that family, then Enter / arrows
 *  - or arrows (or a clicker's PgDn/PgUp) + Enter (or the clicker's "." button)
 *  - or click a card
 * `compact` (one-laptop present mode): a slim strip at the bottom the crowd can't read, so nothing is spoiled.
 */
const COLS = 5
function NameGrid({ prompt, compact, onSubmit, onCancel }: { prompt: ActionPrompt; compact?: boolean; onSubmit: (text: string) => void; onCancel: () => void }) {
  const all = prompt.suggestions ?? []
  const [q, setQ] = useState('')
  const [fam, setFam] = useState<string | null>(null)
  const famOf = (n: string) => prompt.sub?.[n] ?? ''
  const list = useMemo(() => {
    const pool = fam ? all.filter((n) => famOf(n).includes(fam)) : all
    const t = q.trim().toLowerCase(); if (!t) return pool
    const starts = pool.filter((n) => n.toLowerCase().split(/\s+/).some((w) => w.startsWith(t)) || n.toLowerCase().startsWith(t))
    const rest = pool.filter((n) => !starts.includes(n) && `${n} ${famOf(n)}`.toLowerCase().includes(t))
    return [...starts, ...rest]
  }, [q, fam, all, prompt.sub]) // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState(() => Math.max(-1, prompt.preselect ? all.indexOf(prompt.preselect) : -1))
  const ref = useRef<HTMLInputElement>(null)
  const selRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => { ref.current?.focus() }, [])
  useEffect(() => { selRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [sel])
  const typed = q.trim() !== '' || fam !== null
  const type = (x: string) => { setQ(x); setSel(x.trim() || fam ? 0 : -1) }
  const submit = () => {
    if (sel >= 0 && list[sel]) return onSubmit(list[sel])
    if (typed && list.length) return onSubmit(list[0])
    if (!typed && prompt.optional) onSubmit('')
  }
  const blockedHit = (fam && prompt.blocked?.family === fam) || (q.trim() && prompt.blocked && prompt.blocked.names.some((n) => n.toLowerCase().startsWith(q.trim().toLowerCase())))
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || (e.key === '.' && !q)) { e.preventDefault(); return submit() }
    // A family's number (the same numbers as on screen) narrows to that family.
    if (/^[1-9]$/.test(e.key) && !q && prompt.digits?.[e.key]) {
      e.preventDefault(); const f = prompt.digits[e.key]
      if (prompt.blocked?.family === f) { setFam(f); setSel(-1); return } // shows "can't answer for their own"
      if (prompt.digitSubmits) return onSubmit(`#${f}`)
      setFam(f); setSel(0); return
    }
    if (e.key === 'Backspace' && !q && fam) { e.preventDefault(); setFam(null); setSel(-1); return }
    const n = list.length; if (!n) return
    const move = (d: number) => { e.preventDefault(); setSel((i) => (i < 0 ? 0 : Math.min(n - 1, Math.max(0, i + d)))) }
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === 'Tab' && !e.shiftKey)) move(1)
    if (e.key === 'ArrowLeft' || e.key === 'PageUp' || (e.key === 'Tab' && e.shiftKey)) move(-1)
    if (e.key === 'ArrowDown') move(compact ? 1 : COLS)
    if (e.key === 'ArrowUp') move(compact ? -1 : -COLS)
  }
  const famChip = fam && <span className="grid-fam" onClick={() => { setFam(null); setSel(-1) }}>Family: {fam} ✕</span>
  const empty = !list.length && <div className="grid-empty">{blockedHit ? `The ${prompt.blocked!.family}s can’t answer for their own family` : `No one matches “${q}”`}</div>
  if (compact) {
    return (
      <div className="name-strip" data-testid="prompt" onMouseDown={(e) => e.stopPropagation()}>
        <input ref={ref} autoFocus className="strip-input" value={q} placeholder={prompt.digits ? (prompt.digitSubmits ? "Name… or family number" : "Type a name…") : "Type a name…"} title={prompt.title} onChange={(e) => type(e.target.value)} onKeyDown={key} data-testid="grid-input" />
        {famChip}
        <div className="strip-list">
          {(fam ? list : all).map((m) => { const i = list.indexOf(m); return (
            <button key={m} ref={i === sel && i >= 0 ? selRef : undefined} className={`strip-card ${i === sel && i >= 0 ? 'sel' : ''} ${typed && i < 0 ? 'dim' : ''}`} onClick={() => onSubmit(m)} data-testid="name-card">{(famOf(m).match(/^\S+/) ?? [''])[0]} {m}</button>
          ) })}
          {empty}
        </div>
        <button className="strip-x" onClick={onCancel} title="Esc">✕</button>
      </div>
    )
  }
  return (
    <div className="scrim" onMouseDown={onCancel} data-testid="prompt">
      <motion.div className="modal grid-modal" onMouseDown={(e) => e.stopPropagation()} initial={{ y: -30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }}>
        <h3>{prompt.title}</h3>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input ref={ref} autoFocus className="input" value={q} placeholder={prompt.digits ? 'Type a few letters — or a family number (1–9)…' : 'Type a few letters of the name…'} onChange={(e) => type(e.target.value)} onKeyDown={key} data-testid="grid-input" />
          {famChip}
        </div>
        <div className="name-grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {list.map((m, i) => (
            <button key={m} ref={i === sel ? selRef : undefined} className={`name-card ${i === sel ? 'sel' : ''}`} onClick={() => onSubmit(m)} onMouseMove={() => { if (!typed && sel !== i) setSel(i) }} data-testid="name-card">
              <b>{m}</b>{prompt.sub?.[m] && <small>{prompt.sub[m]}</small>}
            </button>
          ))}
          {empty && <div style={{ gridColumn: '1 / -1' }}>{empty}</div>}
        </div>
        <div className="modal-foot"><span>Letters or a family number → Enter · ← ↑ → ↓ / PgDn PgUp move · click works too · Esc cancel{prompt.optional ? ' · empty Enter = random' : ''}</span>
          <span style={{ display: 'flex', gap: 10 }}><button className="btn" onClick={onCancel}>Cancel</button><button className="btn" style={{ background: '#e0a22c', color: '#2a1c02' }} onClick={submit}>OK</button></span></div>
      </motion.div>
    </div>
  )
}

export interface PalItem { id: string; label: string; group: string; emoji?: string; run: () => void }

export function Palette({ items, onClose }: { items: PalItem[]; onClose: () => void }) {
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const list = useMemo(() => items.filter((i) => `${i.label} ${i.group}`.toLowerCase().includes(q.toLowerCase())), [items, q])
  useEffect(() => { setSel(0) }, [q])
  const run = (i?: PalItem) => { if (i) { onClose(); i.run() } }
  return (
    <div className="scrim" onMouseDown={onClose} data-testid="palette">
      <motion.div className="modal" onMouseDown={(e) => e.stopPropagation()} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <input autoFocus ref={ref} className="input" placeholder="Jump to a game, or run a command…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(list.length - 1, s + 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
            if (e.key === 'Enter') run(list[sel])
          }} />
        <div className="pal-list">
          {list.map((i, n) => <button key={i.id} className={`pal-item ${n === sel ? 'sel' : ''}`} onMouseEnter={() => setSel(n)} onClick={() => run(i)}><span>{i.emoji}</span>{i.label}<span className="grp">{i.group}</span></button>)}
          {!list.length && <div style={{ padding: 14, opacity: 0.6 }}>Nothing matches “{q}”</div>}
        </div>
      </motion.div>
    </div>
  )
}

export function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="scrim" onMouseDown={onClose} data-testid="help">
      <motion.div className="modal" style={{ width: 'min(900px, 94vw)' }} onMouseDown={(e) => e.stopPropagation()} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h3>⌨️ Host cheat-sheet</h3>
        <div className="help-grid">{HELP.map((h) => <div key={h.what}><span>{h.what}</span><span className="keys">{h.keys.map((k) => <span key={k} className="kbd">{k}</span>)}</span></div>)}</div>
        <div className="modal-foot"><span>One hand is enough: <b>→</b> advances, <b>←</b> undoes. Mouse works for everything too.</span></div>
      </motion.div>
    </div>
  )
}
