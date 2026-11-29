import { motion } from 'motion/react'
import { useState } from 'react'
import type { Command, Snapshot } from '../contract'
import { teamStyle } from '../stage/ctx'

/**
 * Game-day roster: add families, put each family on a team, add the people in it.
 * Families are the scoring unit; a one-person family (e.g. a widower) is just a family of one.
 */
export function FamiliesAdmin({ snap, d, onClose }: { snap: Snapshot; d: (c: Command) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [team, setTeam] = useState(snap.show.teams[0].id)
  const [who, setWho] = useState<Record<string, string>>({})
  const [paste, setPaste] = useState('')
  const [armed, setArmed] = useState<string | null>(null)
  const real = snap.families.filter((f) => f.members.length > 0 || !snap.show.teams.some((t) => t.name === f.name))
  const add = () => { const n = name.trim(); if (!n) return; d({ type: 'family', op: 'set', name: n, team }); setName('') }
  const addPerson = (fam: string) => { const n = (who[fam] ?? '').trim(); if (!n) return; n.split(',').map((x) => x.trim()).filter(Boolean).forEach((p) => d({ type: 'person', op: 'add', name: p, family: fam })); setWho((w) => ({ ...w, [fam]: '' })) }
  const other = (t: string) => snap.show.teams.find((x) => x.id !== t)!.id

  return (
    <div className="scrim" onMouseDown={onClose} data-testid="families">
      <motion.div className="modal fam-admin" onMouseDown={(e) => e.stopPropagation()} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <h3>👪 Families &amp; teams</h3>
        <p style={{ color: '#8fb3a1', fontWeight: 700, marginBottom: 12 }}>Families are the scoring unit. Put each family on a team. When a team wins a game, every family on it gets a point. Trivia and Remember Me points go to the family that answered.</p>
        <div className="mini" style={{ marginBottom: 14 }}>
          <input autoFocus className="input" placeholder="New family name (e.g. Miller)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} data-testid="fam-name" />
          {snap.show.teams.map((t) => <button key={t.id} className="btn" style={{ ...teamStyle(t), background: team === t.id ? t.color : undefined }} onClick={() => setTeam(t.id)}>{t.emoji} {t.name}</button>)}
          <button className="btn" style={{ background: '#e0a22c', color: '#2a1c02' }} onClick={add} data-testid="fam-add">Add family</button>
        </div>
        <div className="fam-cols">
          {snap.show.teams.map((t) => (
            <div key={t.id} className="fam-col">
              <h4 style={{ color: t.color }}>{t.emoji} {t.name} · {((n) => `${n} famil${n === 1 ? 'y' : 'ies'}`)(real.filter((f) => f.team === t.id).length)}</h4>
              {real.filter((f) => f.team === t.id).map((f) => (
                <div key={f.name} className="fam-card" data-testid={`fam-${f.name}`}>
                  <header><span style={{ fontSize: 26 }}>{f.emoji}</span><span className="grow">{f.name} <span style={{ color: '#8fb3a1' }}>· {f.points} pts</span></span>
                    <button className="btn" title="Move to the other team" onClick={() => d({ type: 'family', op: 'set', name: f.name, team: other(f.team) })}>⇄ team</button>
                    <button className="btn" title="Remove family" style={armed === f.name ? { background: '#a3242e' } : undefined} onClick={() => { if (armed === f.name) { d({ type: 'family', op: 'remove', name: f.name }); setArmed(null) } else setArmed(f.name) }} data-testid={`remove-${f.name}`}>{armed === f.name ? 'Click again to remove' : '🗑'}</button>
                  </header>
                  <div className="people">{f.members.map((m) => <span key={m} className="person">{m}<button onClick={() => d({ type: 'person', op: 'remove', name: m })}>✕</button></span>)}{!f.members.length && <span style={{ color: '#8fb3a1', fontSize: 13 }}>No people yet</span>}</div>
                  <div className="mini"><input className="input" placeholder="Add people (comma separated)" value={who[f.name] ?? ''} onChange={(e) => setWho((w) => ({ ...w, [f.name]: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') addPerson(f.name) }} data-testid={`add-person-${f.name}`} /><button className="btn" onClick={() => addPerson(f.name)}>Add</button></div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <details style={{ marginTop: 10 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 800 }}>📋 Paste a list instead (one per line: Name, Family, Team)</summary>
          <textarea className="input" style={{ marginTop: 8 }} placeholder={'Ava Miller, Miller, Reindeer\nWalt Harper, Harper, Snow Leopards'} value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button className="btn" style={{ marginTop: 8 }} onClick={() => { if (paste.trim()) { d({ type: 'roster', text: paste }); setPaste('') } }}>Load list</button>
        </details>
        <div className="modal-foot"><span>Changes save instantly (in this browser). Esc to close.</span><button className="btn" onClick={onClose}>Done</button></div>
      </motion.div>
    </div>
  )
}

/** Compact family leaderboard with +/- for the console. */
export function FamilyScores({ snap, d }: { snap: Snapshot; d: (c: Command) => void }) {
  return (
    <div className="fam-scores" data-testid="fam-scores">
      {snap.families.map((f) => {
        const t = snap.show.teams.find((x) => x.id === f.team)
        return (
          <div key={f.name} className="fam-score" style={t ? teamStyle(t) : undefined}>
            <span>{f.emoji}</span><span>{f.name}</span>
            <button className="nudge" onClick={() => d({ type: 'familyScore', family: f.name, delta: -1 })}>−</button>
            <b data-testid={`fam-pts-${f.name}`}>{f.points}</b>
            <button className="nudge" onClick={() => d({ type: 'familyScore', family: f.name, delta: 1 })}>+</button>
          </div>
        )
      })}
    </div>
  )
}
