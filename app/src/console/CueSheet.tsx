import type { ResolvedSegment, ResolvedShow } from '../engine/schema'

/**
 * Printable host cue sheet (?print=cues): the whole run order with what to press,
 * every trivia question WITH its answer, and the Remember Me questions.
 * Keep it in your hand: in one-laptop mode the projector is your only screen,
 * so this is the only place you can see an answer before you judge it.
 */
const KEYS: Partial<Record<ResolvedSegment['type'], string>> = {
  quiz: 'Space = right (+1 to the family whose turn it is) · N = wrong → their number steals, Space = nobody',
  contest: 'Space through the rules → GO → winner: press 1/2 for the team (or the player’s number)',
  elimination: 'Space each round · last grab: 1 / 2 for the team',
  race: '1 / 2 when a team tears a layer · V = both reached the middle',
  remember: 'Space → type the spotlight name → Enter. Right answer: press THEIR FAMILY’S NUMBER (or Space → name → Enter). X = nobody',
  ceremony: 'Space reveals each card; hand it over as it flips. Tie: read the question, press the number of the family that answers first (their usual number). C = coin flip',
}

export function CueSheet({ show }: { show: ResolvedShow }) {
  return (
    <div className="cue-sheet">
      <style>{`
        body { background: #fff !important; color: #111 !important; overflow: auto !important; }
        #root { height: auto !important; }
        .cue-sheet { font: 14px/1.4 system-ui, sans-serif; max-width: 820px; margin: 24px auto; padding: 0 16px; color: #111; }
        .cue-sheet h1 { font-size: 26px; margin: 0 0 4px; }
        .cue-sheet .seg { break-inside: avoid; border-top: 1px solid #ccc; padding: 8px 0; }
        .cue-sheet .seg h2 { font-size: 16px; margin: 0; }
        .cue-sheet .keys { color: #555; font-size: 12px; margin: 2px 0 4px; }
        .cue-sheet ol { margin: 4px 0 0 20px; padding: 0; }
        .cue-sheet li { margin: 2px 0; }
        .cue-sheet .a { font-weight: 700; }
        .cue-sheet .print { position: fixed; top: 12px; right: 12px; padding: 8px 14px; font-weight: 700; }
        @media print { .cue-sheet .print { display: none } .cue-sheet { margin: 0 } }
      `}</style>
      <button className="print" onClick={() => window.print()}>🖨 Print</button>
      <h1>{show.title}: host cue sheet</h1>
      <div className="keys">Space / → / clicker = next · ← = undo (always safe) · ] = skip a game · B = blank the projector · ? = all keys</div>
      <div className="seg"><h2>Remember Me questions (everyone asks everyone on arrival)</h2>
        <ol>{show.mingle.map((m) => <li key={m.id}>{m.emoji} {m.prompt}</li>)}</ol></div>
      {show.segments.map((s, i) => (
        <div className="seg" key={s.id}>
          <h2>{i + 1}. {s.emoji} {s.title}{s.optional ? ' (bonus, skippable)' : ''}</h2>
          {KEYS[s.type] && <div className="keys">{KEYS[s.type]}</div>}
          {s.type === 'ceremony' && <ol>{s.suddenDeath.map((q, k) => <li key={k}>Sudden death {k + 1}: {q.q} <span className="a">→ {q.a}</span></li>)}</ol>}
          {s.type === 'quiz' && (
            <ol>{s.rounds.flatMap((r) => r.questions).map((q, k) => <li key={k}>{q.q.replace(/^🎵 /, '')} <span className="a">→ {q.a}</span></li>)}</ol>
          )}
        </div>
      ))}
    </div>
  )
}
