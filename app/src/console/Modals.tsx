import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { ActionPrompt } from '../contract'
import { HELP } from './keys'

export function PromptModal({ prompt, onSubmit, onCancel }: { prompt: ActionPrompt; onSubmit: (text: string) => void; onCancel: () => void }) {
  if (prompt.grid) return <NameGrid prompt={prompt} onSubmit={onSubmit} onCancel={onCancel} />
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
 * Big name cards for picking a person fast while your eyes are on the room:
 * type 2–3 letters (first match is already highlighted) + Enter, or arrows + Enter, or click.
 */
const COLS = 5
function NameGrid({ prompt, onSubmit, onCancel }: { prompt: ActionPrompt; onSubmit: (text: string) => void; onCancel: () => void }) {
  const all = prompt.suggestions ?? []
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const t = q.trim().toLowerCase(); if (!t) return all
    const starts = all.filter((n) => n.toLowerCase().split(/\s+/).some((w) => w.startsWith(t)) || n.toLowerCase().startsWith(t))
    const rest = all.filter((n) => !starts.includes(n) && `${n} ${prompt.sub?.[n] ?? ''}`.toLowerCase().includes(t))
    return [...starts, ...rest]
  }, [q, all, prompt.sub])
  const [sel, setSel] = useState(() => Math.max(-1, prompt.preselect ? all.indexOf(prompt.preselect) : -1))
  const ref = useRef<HTMLInputElement>(null)
  const selRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => { ref.current?.focus() }, [])
  useEffect(() => { selRef.current?.scrollIntoView({ block: 'nearest' }) }, [sel])
  const type = (x: string) => { setQ(x); setSel(x.trim() ? 0 : -1) }
  const submit = () => {
    if (sel >= 0 && list[sel]) return onSubmit(list[sel])
    if (q.trim() && list.length) return onSubmit(list[0])
    if (prompt.optional) onSubmit('')
  }
  const key = (e: React.KeyboardEvent) => {
    const n = list.length; if (e.key === 'Enter') { e.preventDefault(); return submit() }
    if (!n) return
    const move = (d: number) => { e.preventDefault(); setSel((i) => (i < 0 ? 0 : Math.min(n - 1, Math.max(0, i + d)))) }
    if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) move(1)
    if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey)) move(-1)
    if (e.key === 'ArrowDown') move(COLS)
    if (e.key === 'ArrowUp') move(-COLS)
  }
  return (
    <div className="scrim" onMouseDown={onCancel} data-testid="prompt">
      <motion.div className="modal grid-modal" onMouseDown={(e) => e.stopPropagation()} initial={{ y: -30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }}>
        <h3>{prompt.title}</h3>
        <input ref={ref} autoFocus className="input" value={q} placeholder="Type a few letters of the name…" onChange={(e) => type(e.target.value)} onKeyDown={key} data-testid="grid-input" />
        <div className="name-grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {list.map((m, i) => (
            <button key={m} ref={i === sel ? selRef : undefined} className={`name-card ${i === sel ? 'sel' : ''}`} onClick={() => onSubmit(m)} onMouseMove={() => { if (sel !== i) setSel(i) }} data-testid="name-card">
              <b>{m}</b>{prompt.sub?.[m] && <small>{prompt.sub[m]}</small>}
            </button>
          ))}
          {!list.length && <div style={{ gridColumn: '1 / -1', opacity: 0.6, padding: 14 }}>No one matches “{q}”</div>}
        </div>
        <div className="modal-foot"><span>Type → Enter picks the highlighted card · ← ↑ → ↓ move · click works too · Esc cancel{prompt.optional ? ' · empty Enter = random' : ''}</span>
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
