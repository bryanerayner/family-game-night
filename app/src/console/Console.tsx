import { useEffect, useRef } from 'react'
import type { HostAction, SegmentKind, Snapshot } from '../contract'
import { fmtClock, useNow } from '../lib/hooks'
import { Stage } from '../stage/Stage'
import type { Overlay } from '../lib/sync'
import { prettyKey } from './keys'
import { teamStyle } from '../stage/ctx'
import type { Command } from '../contract'
import { ClipTuner } from './ClipTuner'
import { FamilyScores } from './Families'

const KIND_COLOR: Record<SegmentKind, string> = { mingle: '#2bb5a0', active: '#d1414b', sit: '#3b82d6', little: '#f5bd4f', break: '#4cb782', finale: '#b36bd6', info: '#7d8f86', remember: '#ee7fb1' }
const KIND_LABEL: Record<SegmentKind, string> = { mingle: 'Mingle', active: 'Active · on your feet', sit: 'Sit-down', little: 'Little kids', break: 'Break', finale: 'Finale', info: 'Info', remember: 'Remember Me' }

export interface ConsoleProps {
  snap: Snapshot
  overlay: Overlay
  stageOpen: boolean
  muted: boolean
  fire: (a: HostAction) => void
  d: (c: Command) => void
  onFamilies: () => void
  onScorePad: () => void
  cmd: {
    advance: () => void; back: () => void; goto: (i: number) => void
    board: () => void; black: () => void; present: () => void; popout: () => void
    mute: () => void; help: () => void; palette: () => void; winner: () => void
    nudge: (team: string, d: number) => void; timer: (op: 'toggle' | 'reset' | 'cycle') => void; cue: () => void
  }
}

function Keys({ keys }: { keys: string[] }) {
  const show = keys.filter((k) => !['enter', 'arrowright', 'pagedown'].includes(k)).slice(0, 2)
  return <span className="caps">{(show.length ? show : keys.slice(0, 1)).map((k) => <span className="kbd" key={k}>{prettyKey(k)}</span>)}</span>
}

function Pacing({ snap }: { snap: Snapshot }) {
  useNow(1000)
  const p = snap.pacing
  if (!p) return null
  const behind = p.offsetSeconds > 30; const ahead = p.offsetSeconds < -30
  return <span className={`chip ${behind ? 'warn' : ahead ? 'good' : ''}`} data-testid="pacing">⏱ {fmtClock(p.elapsedSeconds * 1000)} · {behind ? `${fmtClock(p.offsetSeconds * 1000)} behind` : ahead ? `${fmtClock(-p.offsetSeconds * 1000)} ahead` : 'on time'}</span>
}

export function Console({ snap, overlay, stageOpen, muted, fire, cmd, d, onFamilies, onScorePad }: ConsoleProps) {
  const seg = snap.segments[snap.cursor]
  const primary = snap.actions.find((a) => a.primary)
  const others = snap.actions.filter((a) => !a.primary)
  const curRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { curRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }, [snap.cursor])
  const lastWheel = useRef(0)
  const mins = snap.segments.reduce((n, s) => n + (s.minutes ?? 0), 0)

  return (
    <div className="console" data-testid="console">
      <header className="c-head">
        <h1>🦌 {snap.show.title}</h1>
        <span className="chip">Game {snap.cursor + 1} / {snap.segments.length}</span>
        <Pacing snap={snap} />
        <span className="chip" title="planned total">🗓 {mins} min planned</span>
        <div className="grow" />
        <button className="btn" onClick={onScorePad} data-testid="btn-scorepad" style={{ background: '#5a4311' }}>⚡ Score pad <span className="kbd">=</span></button>
        <button className="btn" onClick={onFamilies} data-testid="btn-families">👪 Families <span className="kbd">⇧F</span></button>
        <button className="btn" onClick={cmd.board} data-testid="btn-board">📊 Board <span className="kbd">Tab</span></button>
        <button className="btn" onClick={cmd.black} data-testid="btn-black">{overlay.black ? '🔆 Un-blank' : '⬛ Blank'} <span className="kbd">B</span></button>
        <button className="btn" onClick={cmd.present} data-testid="btn-present">🖥 Present <span className="kbd">P</span></button>
        <button className="btn" onClick={cmd.popout} data-testid="btn-popout">{stageOpen ? '✅ Projector' : '📽 Projector window'} <span className="kbd">O</span></button>
        <button className="btn" onClick={cmd.mute}>{muted ? '🔇' : '🔊'}</button>
        <button className="btn" onClick={cmd.palette} data-testid="btn-palette">🔎 <span className="kbd">Ctrl K</span></button>
        <button className="btn" onClick={cmd.help} data-testid="btn-help">?</button>
      </header>

      <div className="c-main">
        <div className="c-left">
          {!snap.families.some((f) => f.members.length > 0 || !snap.show.teams.some((t) => t.name === f.name)) && (
            <div className="need-families" onClick={onFamilies} data-testid="need-families">
              <span>👪 First: add tonight’s families. One per line, “Miller: Ava, Ben”. Teams fill themselves.</span>
              <span className="btn" style={{ background: '#e0a22c', color: '#2a1c02' }}>Add families <span className="kbd">⇧F</span></span>
            </div>
          )}
          <div className="preview" data-testid="preview" onClick={cmd.advance} onContextMenu={(e) => { e.preventDefault(); cmd.back() }}
            onWheel={(e) => { const n = Date.now(); if (n - lastWheel.current < 450) return; lastWheel.current = n; if (e.deltaY > 0) cmd.advance(); else cmd.back() }}>
            <Stage snap={snap} overlay={overlay} audible={!stageOpen} />
          </div>
          <div className="nav-row">
            <button className="btn back" onClick={cmd.back} disabled={!snap.canBack} data-testid="btn-back">◀ Back <span className="kbd">←</span></button>
            <button className="btn next" onClick={() => (primary?.prompt ? fire(primary) : cmd.advance())} disabled={primary?.disabled} data-testid="btn-next">{primary?.label ?? 'Next ▶'} <span className="kbd">Space</span></button>
          </div>
          <div className="k-hints"><span><span className="kbd">←</span><span className="kbd">→</span> undo / next</span><span><span className="kbd">[</span><span className="kbd">]</span> prev / skip game</span><span><span className="kbd">B</span> blank</span><span><span className="kbd">⇧Q</span><span className="kbd">⇧W</span> +1 team win</span><span><span className="kbd">=</span> score pad</span><span><span className="kbd">G</span> winner</span><span>click stage = next · right-click = back · wheel</span><a href="?view=helper" target="_blank" rel="noopener" style={{ color: 'inherit' }}>📱 helper mode</a></div>
        </div>

        <div className="c-right">
          <section className="panel">
            <h2>{seg ? KIND_LABEL[seg.kind] : ''}{seg?.who ? ` · ${seg.who}` : ''}</h2>
            <div className="now-title">{seg?.emoji} {seg?.title}</div>
            {snap.hint && <div className="hint">{snap.hint}</div>}
          </section>

          <section className="panel">
            <h2>Your controls</h2>
            <div className="actions" data-testid="actions">
              {others.map((a, i) => {
                const t = snap.show.teams.find((x) => x.id === a.team)
                return (
                  <button key={`${a.id}-${i}`} className={`act tone-${a.tone ?? 'neutral'} ${a.big ? 'big' : ''}`} style={t ? teamStyle(t) : undefined} disabled={a.disabled} onClick={() => fire(a)} data-testid={`act-${a.id}`}>
                    <Keys keys={a.keys} />{a.label}
                  </button>
                )
              })}
              {!others.length && <div style={{ opacity: 0.6, fontWeight: 700 }}>Nothing else to do here. Just hit Next.</div>}
            </div>
          </section>

          <section className="panel">
            <h2>Team wins</h2>
            <div className="scorebar">
              {snap.show.teams.map((t, i) => (
                <div key={t.id} className="score-pill" style={teamStyle(t)}>
                  {t.emoji}<button className="nudge" onClick={() => cmd.nudge(t.id, -1)} title="Remove this team's last win">−</button><b data-testid={`c-score-${t.id}`}>{snap.scores[t.id] ?? 0}</b><button className="nudge" onClick={() => cmd.nudge(t.id, 1)} title={`⇧${['Q', 'W'][i]}: +1 team win`}>+</button>
                </div>
              ))}
              <button className="btn" onClick={cmd.winner} data-testid="btn-winner">🏆 Prize <span className="kbd">G</span></button>
            </div>
            <h2 style={{ marginTop: 14 }}>Family points {snap.families.some((f) => f.members.length) ? '' : '(add families: ⇧F)'}</h2>
            <FamilyScores snap={snap} d={d} />
            <div className="scorebar" style={{ marginTop: 10 }}>
              <button className="btn" onClick={() => cmd.timer('toggle')}>⏱ Timer <span className="kbd">T</span></button>
              <button className="btn" onClick={() => cmd.timer('reset')}>↺ <span className="kbd">⇧T</span></button>
              <button className="btn" onClick={cmd.cue} data-testid="btn-cue">🎲 Random stop <span className="kbd">R</span></button>
            </div>
          </section>

          <ClipTuner snap={snap} d={d} />
          {snap.cue && <section className="panel cue" data-testid="cue"><h2>🔒 Private cue (not on projector)</h2><b>{snap.cue.label}</b></section>}

          {snap.helpers && <section className="panel helper" data-testid="helpers"><h2>🙋 Helpers: set up now</h2><div className="script">{snap.helpers}</div></section>}

          <section className="panel">
            <h2>Your script</h2>
            <div className="script" data-testid="notes">{snap.notes || '—'}</div>
          </section>

          {snap.next && (
            <section className="panel">
              <h2>Up next</h2>
              <div className="next-card"><span className="em">{snap.next.emoji}</span><div><b style={{ fontSize: 19 }}>{snap.next.title}</b>{snap.next.props && <div className="script" style={{ fontSize: 14 }}>🧰 {snap.next.props}</div>}</div></div>
            </section>
          )}
        </div>
      </div>

      <nav className="timeline" data-testid="timeline">
        {snap.segments.map((s, i) => (
          <button key={s.id} ref={i === snap.cursor ? curRef : undefined} className={`seg ${i === snap.cursor ? 'cur' : ''} ${i < snap.cursor ? 'done' : ''} ${s.optional ? 'opt' : ''}`} style={{ ['--k' as string]: KIND_COLOR[s.kind] }} onClick={() => cmd.goto(i)} data-testid={`seg-${s.id}`}>
            <span className="t">{s.emoji} {s.title}</span><span className="m">{s.minutes ? `${s.minutes} min` : KIND_LABEL[s.kind]}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
