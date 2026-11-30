import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { AwardsScene, BoardScene, EliminationScene, HeatScene, KnockoutScene, RaceScene, RememberScene, TallyScene, VersusScene } from '../contract'
import { useNow } from '../lib/hooks'
import { playSfx } from '../lib/sfx'
import { AnimatedNumber } from '../stage/AnimatedNumber'
import { teamStyle, useAudible, usePress, useSnap, useTeam } from '../stage/ctx'
import { Countdown, Eyebrow, pop, spring, FamilyChips } from './common'
import * as B from './basic'

/* ---------- Candy Cane Grab / musical chairs ---------- */
export function Elimination({ s }: { s: EliminationScene }) {
  const win = useTeam(s.winner)
  const seats = Array.from({ length: s.startPlayers }, (_, i) => {
    const a = (i / s.startPlayers) * Math.PI * 2 - Math.PI / 2
    return { x: 300 + Math.cos(a) * 250, y: 300 + Math.sin(a) * 250, alive: i < s.players }
  })
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2" style={{ marginBottom: 10 }}>{s.title}{s.heat && <span className="gold"> · {s.heat}</span>}</h2>
      <div className="elim">
        <div className="ring">
          {seats.map((p, i) => (
            <div key={i} className={`seat ${p.alive ? '' : 'out'} ${s.phase === 'music' && p.alive ? 'bounce' : ''}`} style={{ left: p.x, top: p.y, animationDelay: `${(i % 4) * 0.12}s` }}>{['🧑‍🎄', '🦌', '⛄', '🤶'][i % 4]}</div>
          ))}
          <div className="ring-table"><div><div className="n">{s.items}</div><div className="u">{s.itemEmoji} {s.itemName}s</div></div></div>
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 34 }}>
          <AnimatePresence mode="popLayout">
            {s.phase === 'setup' && <motion.div key="s" className="phase-banner" {...pop}>Get ready to walk! 🚶</motion.div>}
            {s.phase === 'music' && <motion.div key="m" className="phase-banner" {...pop}>🎵 Music playing…<div className="lede" style={{ marginTop: 14 }}>Hands behind your backs!</div></motion.div>}
            {s.phase === 'grab' && <motion.div key="g" className="phase-banner grab" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={spring}>{s.stopCall ?? '🛑 GRAB ONE!'}</motion.div>}
            {s.phase === 'won' && <motion.div key="w" className="phase-banner" {...pop}>🏆 We have a winner!{s.winner && <div className="lede" style={{ color: win.color, marginTop: 10 }}>{win.emoji} {win.name}</div>}</motion.div>}
          </AnimatePresence>
          <div className="stat"><b><AnimatedNumber value={s.players} duration={0.4} /></b><span>{s.players === 1 ? 'player left' : 'players left'}</span></div>
          <div className="stat"><span>Round</span><b>{s.round}</b></div>
        </div>
      </div>
    </div>
  )
}

/* ---------- Pass the Present race ---------- */
export function Race({ s }: { s: RaceScene }) {
  const snap = useSnap()
  const press = usePress()
  const winTeam = snap.show.teams.find((t) => t.id === s.winner)
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      {/* When it's won, the win IS the headline: it takes the title's place instead of covering anything. */}
      {s.winner || s.split
        ? <motion.div className="banner race-win" data-testid="race-win" {...pop} style={winTeam ? teamStyle(winTeam) : undefined}>
            {s.split ? `🤝 Both teams win! +${s.points ?? 3} each` : `🎉 ${winTeam?.emoji ?? ''} ${winTeam?.name ?? ''} win! +${s.points ?? 3} each`}
          </motion.div>
        : <h2 className="h2" style={{ marginBottom: 14 }}>{s.title}</h2>}
      <div className="race">
        {snap.show.teams.slice(0, 2).map((t, ti) => {
          const done = s.peeled[t.id] ?? 0
          const live = !s.winner && !s.split
          return (
            // Click a team's column = that team tore a layer (same as pressing its number).
            <div key={t.id} className={`col ${s.winner === t.id ? 'win' : ''}`} style={{ ...teamStyle(t), ...(press && live ? { cursor: 'pointer', pointerEvents: 'auto' } : {}) }} onClick={press && live ? (e) => { e.stopPropagation(); press(String(ti + 1)) } : undefined} data-testid={`race-col-${ti + 1}`}>
              <div className="col-head">{live && <span className="key-badge" style={{ marginRight: 10, padding: '0 12px', borderRadius: 10, background: 'rgba(0,0,0,.35)', border: '2px solid rgba(255,255,255,.5)', fontWeight: 900 }}>{ti + 1}</span>}<span className="em">{t.emoji}</span>{t.name}<span style={{ marginLeft: 'auto', color: 'var(--gold)' }}>{done}/{s.layers}</span></div>
              {s.split || s.winner === t.id
                ? <motion.div className="opened" initial={{ scale: 0.3, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 12 }}><span className="gift-open">🎁</span><span className="trophy">🏆</span></motion.div>
                : <div className="layers">
                    {Array.from({ length: s.layers }, (_, i) => (
                      <div key={i} className={`layer ${i < done ? 'peeled' : ''}`}>{s.treats.includes(i + 1) ? <span className="treat">🍫</span> : i + 1}</div>
                    ))}
                  </div>}
              <div className="prize">{s.split || s.winner === t.id ? '🎉 Prize opened!' : s.winner ? 'So close! 💪' : `🎁 ${s.prize}`}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Snowball Scramble ---------- */
export function Tally({ s }: { s: TallyScene }) {
  const n = s.entries.length
  const cols = n <= 4 ? Math.max(2, n) : n <= 6 ? 3 : 4
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2" style={{ marginBottom: 10 }}>{s.title}</h2>
      {s.phase === 'ready' && <div className="banner">Ready… set…</div>}
      {s.phase === 'running' && <div style={{ position: 'absolute', top: 100, right: 130 }}><Countdown endsAt={s.endsAt} /></div>}
      {s.phase === 'counting' && <div className="banner">Count them out loud! 🔢</div>}
      {s.phase === 'result' && s.leader && <motion.div className="banner" {...pop}>👑 Most {s.unit}: {s.leader}!</motion.div>}
      <div className="tiles" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, paddingTop: 10 }}>
        {s.entries.map((e, i) => (
          <motion.div key={i} className={`tile ${s.phase === 'result' && e.name === s.leader ? 'win' : ''}`} style={{ ['--t' as string]: ['#d1414b', '#3b82d6', '#f5bd4f', '#4cb782'][i % 4] }} {...pop}>
            {s.phase === 'result' && e.name === s.leader && <span className="crown">👑</span>}
            <div className="nm">{e.name}</div>
            <div className="ct"><AnimatedNumber value={e.count} duration={0.4} /></div>
            <div className="un">{s.unit}</div>
          </motion.div>
        ))}
      </div>
      {s.phase === 'result' && s.footnote && <p className="lede" style={{ textAlign: 'center', marginTop: 20 }}>{s.footnote}</p>}
    </div>
  )
}

/* ---------- Contest: rules, who's playing, live clock, results ---------- */
const RANK = ['🥇 1st', '🥈 2nd', '🥉 3rd']
/** What the crowd sees when the host didn't type names. */
const IDLE: Partial<Record<HeatScene['phase'], string>> = { setup: 'Players, come on up! 👥', ready: 'On your marks… 👀' }
export function Heat({ s }: { s: HeatScene }) {
  const snap = useSnap()
  const press = usePress()
  if (s.phase === 'rules') return <B.Steps s={{ type: 'steps', eyebrow: s.eyebrow, title: s.title, steps: s.rules ?? [], revealed: s.revealed ?? 0 }} />
  const n = s.contestants.length
  const cols = n <= 4 ? Math.max(2, n) : n <= 6 ? 3 : 4
  const rows = Math.max(1, Math.ceil(n / cols))
  const live = s.phase === 'live'
  // Names in lights, all of them: first names when space is tight (full name only if two share a first name).
  const firsts = s.contestants.map((c) => c.name.split(' & ').map((m) => m.trim().split(/\s+/)[0]).join(' & '))
  const tight = n > 6 || s.contestants.some((c) => c.name.length > 16)
  const label = (i: number) => (tight && firsts.filter((f) => f === firsts[i]).length === 1 ? firsts[i] : s.contestants[i].name)
  const nameSize = (t: string) => (t.length > 18 ? 36 : t.length > 13 ? 44 : rows > 1 && n > 6 ? 46 : 56)
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2" style={{ marginBottom: 10 }}>{s.title}{s.round && <span className="gold"> · {s.round}</span>}</h2>
      {s.banner && (() => {
        const [head, sub] = s.phase === 'result' ? s.banner.split(/ (?=\+\d)/) : [s.banner]
        const fit = head.length > 44 ? 50 : head.length > 36 ? 60 : head.length > 28 ? 70 : undefined
        return <motion.div key={s.banner} className={`banner ${sub ? 'two' : ''}`} style={{ ...(live ? { background: 'var(--red)', color: '#fff' } : {}), ...(fit ? { fontSize: fit } : {}) }} {...pop}><span className="banner-head">{head}</span>{sub && <small className="banner-sub">{sub}</small>}</motion.div>
      })()}
      {live && s.endsAt && <div style={{ position: 'absolute', top: 100, right: 130 }}><Countdown endsAt={s.endsAt} /></div>}
      {n === 0 && IDLE[s.phase] && <p className="lede" style={{ marginTop: 40 }}>{IDLE[s.phase]}</p>}
      <div className={`tiles fit ${rows > 1 ? 'multi' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, paddingTop: 30 }}>
        {s.contestants.map((c, i) => {
          const t = snap.show.teams.find((x) => x.id === c.team)
          const picked = c.rank !== undefined
          const win = s.phase === 'result' && (c.points ?? 0) > 0
          return (
            <motion.div key={i} className={`tile ${win ? 'win' : s.phase === 'result' ? 'out' : ''}`} onClick={(e) => { if ((s.phase !== 'pick' && s.phase !== 'live') || !press) return; e.stopPropagation(); press(String(i + 1)) }} style={{ ['--t' as string]: t?.color ?? '#999' }} {...pop} transition={{ ...spring, delay: Math.min(i, 8) * 0.05 }}>
              <span className="key">{i + 1}</span>
              {picked && <span className="rank">{c.rank === 'last' ? '😬 LAST' : RANK[(c.rank as number) - 1] ?? `${c.rank}th`}</span>}
              <div className="tile-em">{win ? '🏆' : t?.emoji ?? '🏅'}</div>
              <div className="nm" style={{ fontSize: nameSize(label(i)) }}>{label(i)}</div>
              {c.name !== t?.name && <div className="un" style={{ marginTop: 6 }}>{t?.name}{c.size && c.size > 1 ? ` · ${c.size} ${c.size === 2 ? 'people' : 'players'}` : ''}</div>}
              {s.phase === 'result' && (c.points ?? 0) > 0 && <div className="pts">+{c.points}{c.size && c.size > 1 ? ' each' : ''}</div>}
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Last One Standing ---------- */
export function Knockout({ s }: { s: KnockoutScene }) {
  const snap = useSnap()
  const left = s.players.filter((p) => !p.out).length
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2" style={{ marginBottom: 10 }}>{s.title}</h2>
      {s.winner === undefined
        ? <motion.div key={s.challengeIndex} className="banner" {...pop}>Challenge {s.challengeIndex + 1}: {s.challenge} <span style={{ opacity: 0.6, fontSize: 52 }}>· {left} left</span></motion.div>
        : <motion.div className="banner" {...pop}>🏆 {s.players[s.winner].name} is the last one standing!</motion.div>}
      <div className="tiles" style={{ gridTemplateColumns: 'repeat(4, 1fr)', paddingTop: 30 }}>
        {s.players.map((p, i) => {
          const t = snap.show.teams.find((x) => x.id === p.team)
          return (
            <div key={i} className={`tile ${p.out ? 'out' : ''} ${s.winner === i ? 'win' : ''}`} style={{ ['--t' as string]: t?.color ?? '#999' }}>
              <span className="key">{i + 1}</span>
              {s.winner === i && <span className="crown">👑</span>}
              <div style={{ fontSize: 56, lineHeight: 1.1 }}>{p.out ? '💨' : t?.emoji}</div>
              <div className="nm">{p.name}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Don't-Laugh Karaoke ---------- */
export function Versus({ s }: { s: VersusScene }) {
  const snap = useSnap()
  const [a, b] = snap.show.teams
  const side = (t: typeof a) => (
    <motion.div className={`vs-side ${s.phase === 'result' && s.winner !== t.id ? 'lose' : ''}`} style={teamStyle(t)} initial={{ x: t === a ? -200 : 200, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={spring} data-testid={`vs-${t.id}`}>
      <span className="em">{s.phase === 'result' ? (s.winner === t.id ? '🏆' : '😂') : t.emoji}</span>
      <div className="nm">{s.names[t.id] || 'Volunteer'}</div>
      <div className="tm">{t.name}</div>
    </motion.div>
  )
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2" style={{ marginBottom: 20 }}>{s.title}<span className="gold"> · Round {s.round}/{s.rounds}</span></h2>
      <div className="versus">
        {side(a)}
        <div className="vs-mid">
          <div className="vs-badge">VS</div>
          {s.song && <div className="song">🎤 {s.song}</div>}
          {s.phase === 'live' && <Countdown endsAt={s.endsAt} className="clock-ring" />}
          {s.phase === 'live' && <div className="lede" style={{ fontSize: 40, textAlign: 'center' }}>Don’t laugh! 😐</div>}
          {s.phase === 'decide' && <div className="lede" style={{ fontSize: 44, textAlign: 'center' }}>Crowd decides! 📣</div>}
          {s.phase === 'result' && <div className="lede" style={{ fontSize: 40, textAlign: 'center' }}>{s.how}</div>}
        </div>
        {side(b)}
      </div>
    </div>
  )
}

/* ---------- Remember Me ---------- */
const NAME_MS = 1500, CAT_MS = 1300
export function Remember({ s }: { s: RememberScene }) {
  const now = useNow(60)
  const snap = useSnap()
  const audible = useAudible()
  const t = s.spunAt ? now - s.spunAt : Infinity
  const names = (snap.families ?? []).flatMap((f) => f.members)
  // ease-out: fast at first, slowing before it lands
  const slow = (ms: number, span: number) => Math.floor(ms / (60 + (ms / span) * 220))
  const nameSpin = s.phase === 'spinning' && t < NAME_MS && names.length > 1
  const spinning = s.phase === 'spinning' && t < NAME_MS + CAT_MS
  const shownName = nameSpin ? names[slow(t, NAME_MS) % names.length] : s.who
  const reel = spinning && !nameSpin ? s.categories[slow(t - NAME_MS, CAT_MS) % s.categories.length] : nameSpin ? undefined : s.category
  const landed = !!s.who && !spinning
  useEffect(() => { if (landed && audible && s.spunAt && Date.now() - s.spunAt < NAME_MS + CAT_MS + 600) playSfx('ding') }, [landed, audible, s.spunAt])
  const [seen, setSeen] = useState(false)
  useEffect(() => { setSeen(true) }, [])
  return (
    <div className="scene">
      <div className="rem">
        <div>
          <Eyebrow>Remember Me · were you listening?</Eyebrow>
          <motion.h2 className="h1" style={{ fontSize: 150 }} {...pop}>Remember Me?</motion.h2>
          {seen && s.phase === 'pick' && <p className="lede" style={{ marginTop: 30 }}>Remember the mingle? Let’s see who was listening…</p>}
          {s.who && (
            <>
              <div className="reel">
                <motion.div className={`reel-name ${nameSpin ? 'spin' : ''}`} key={nameSpin ? 'spin' : 'landed'} animate={nameSpin ? undefined : { scale: [1.25, 1] }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>{shownName}</motion.div>
                <motion.div className="reel-box" data-testid="reel" key={spinning ? 'r' : 'l'} animate={spinning ? undefined : { scale: [1.2, 1] }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>{reel?.emoji ?? '❓'}</motion.div>
              </div>
              {!spinning && s.category && (
                <motion.div {...pop}>
                  <div className="ask">What is <span className="who" data-testid="who">{s.who}</span>’s<br />{s.category.label}?</div>
                  {s.answeredBy
                    ? <motion.div className="pts-badge" style={{ background: '#2fbf6a' }} {...pop}>🎉 {s.answeredPerson ? `${/ [A-Z]\.$/.test(s.answeredPerson) ? s.answeredPerson : s.answeredPerson.split(/\s+/)[0]} knew it! +${s.points} for the ${s.answeredBy}s` : `${s.answeredBy} remembered! +${s.points}`}</motion.div>
                    : s.phase === 'done' ? <motion.div className="pts-badge" style={{ background: '#6b7a8f' }} {...pop}>😅 Nobody remembered!</motion.div>
                    : <><div className="pts-badge">First hand up · +{s.points} for your family{s.familyOf ? ` (not the ${s.familyOf}s!)` : ''}</div><FamilyChips chips={s.chips} /></>}
                </motion.div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- Big board ---------- */
export function BoardView({ title, eyebrow }: { title?: string; eyebrow?: string }) {
  const snap = useSnap()
  const max = Math.max(10, ...Object.values(snap.scores))
  const families = Object.entries(snap.stars).sort((x, y) => y[1] - x[1]).slice(0, 6)
  return (
    <div className="scene">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="h2" style={{ marginBottom: 20 }}>{title ?? 'The Big Board'}</h2>
      <div className="board">
        {snap.show.teams.map((t) => {
          const v = snap.scores[t.id] ?? 0
          const top = Math.max(...Object.values(snap.scores))
          const lead = v === top && v > 0 && Object.values(snap.scores).filter((x) => x === top).length === 1
          return (
            <div key={t.id} className="bar-col" style={teamStyle(t)}>
              <div className="bar-score" data-testid={`board-${t.id}`}>{lead && '👑 '}<AnimatedNumber value={v} /></div>
              <div className="bar" style={{ height: `${Math.max(6, (v / max) * 62)}%` }} />
              <div className="bar-name">{t.emoji} {t.name}</div>
            </div>
          )
        })}
      </div>
      {families.length > 0 && <div className="stars-row" style={{ marginTop: 18 }}>{families.map(([f, n]) => <span key={f} className="star-chip">⭐ {f} · {n}</span>)}</div>}
    </div>
  )
}
export function Board({ s }: { s: BoardScene }) { return <BoardView title={s.title} eyebrow={s.eyebrow} /> }

/* ---------- Awards ---------- */
export function Awards({ s }: { s: AwardsScene }) {
  const snap = useSnap()
  const win = useTeam(s.team?.winner)
  const tie = !!s.team?.tie
  const topTie = s.bestMemory?.name?.includes('Tied at the top')
  const slots = [
    { k: 'Winning team', tr: tie && s.team ? '🤝' : '🏆', name: s.team ? (tie ? 'It’s a tie!' : win.name) : undefined, pz: s.team ? `${s.team.winner ? `${snap.scores[s.team.winner] ?? 0} ${(snap.scores[s.team.winner] ?? 0) === 1 ? 'win' : 'wins'} · ` : ''}${s.team.prize ?? ''}` : undefined },
    { k: topTie ? 'Also at the top' : 'Second place family', tr: topTie ? '🤝' : '🥈', name: topTie ? 'Tied at the top!' : s.bestMemory?.name, pz: s.bestMemory ? `${s.bestMemory.count} points` : undefined },
    { k: 'Family of the Night', tr: '👑', name: s.family ? `${s.family.name}` : undefined, pz: s.family ? `${s.family.stars} points · ${s.family.prize ?? ''}` : undefined },
  ]
  return (
    <div className="scene">
      <Eyebrow>{s.teamOnly ? 'And the winning team is…' : 'And the winners are…'}</Eyebrow>
      <h2 className="h2">{s.teamOnly ? 'Team award' : 'Awards'}</h2>
      <div className={`awards ${s.teamOnly ? 'solo' : ''}`}>
        {(s.teamOnly ? slots.slice(0, 1) : slots).map((x, i) => (
          <motion.div key={i} className={`card award ${x.name ? '' : 'hidden'}`} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: i * 0.1 }}>
            <div className="label">{x.k}</div>
            <div className="tr">{x.name ? x.tr : '🎁'}</div>
            {x.name ? <motion.div className="nm" {...pop} style={{ ...(i === 0 && !tie ? { color: win.color } : {}), ...(x.name.length > 22 ? { fontSize: 44 } : x.name.length > 14 ? { fontSize: 56 } : {}) }}>{x.name}</motion.div> : <div className="nm" style={{ color: 'var(--cream)', opacity: 0.5 }}>???</div>}
            {x.pz && <div className="pz">{x.pz}</div>}
          </motion.div>
        ))}
      </div>
      {s.teamOnly && s.step >= 1 && <motion.p className="lede" style={{ textAlign: 'center', marginTop: 26 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}>And now… every family’s gift card 🎁</motion.p>}
    </div>
  )
}
