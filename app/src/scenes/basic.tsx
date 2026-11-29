import { AnimatePresence, motion } from 'motion/react'
import { YouTubeClip } from '../lib/youtube'
import type { CardsScene, HeroScene, QuestionScene, StepsScene, TeamsScene } from '../contract'
import { teamStyle, useAudible, usePress, useSnap } from '../stage/ctx'
import { Countdown, Eyebrow, FamilyChips, pop, spring } from './common'

export function Hero({ s }: { s: HeroScene }) {
  const decor = useSnap().show.decor ?? ['🎄', '🦌', '❄️', '🎁', '⭐']
  return (
    <div className="scene hero">
      {decor.slice(0, 5).map((e, i) => (
        <span key={i} className="orn" style={{ left: [70, 1720, 110, 1690, 925][i], top: [110, 120, 790, 780, 40][i], animationDelay: `${i * 0.7}s`, fontSize: [120, 120, 104, 110, 70][i] }}>{e}</span>
      ))}
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <motion.h1 className="h1" initial={{ scale: 0.7, opacity: 0, rotate: -3 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={spring}>{s.title}</motion.h1>
      {s.lede && <motion.p className="lede" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>{s.lede}</motion.p>}
      {s.countdownTo && <Countdown endsAt={s.countdownTo} className="big-clock" />}
      {s.footnote && <motion.p className="foot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>{s.footnote}</motion.p>}
    </div>
  )
}

export function Steps({ s }: { s: StepsScene }) {
  const showCards = s.revealed >= s.steps.length
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2">{s.title}</h2>
      <div className="cols">
        <div className="steps">
          {s.steps.slice(0, s.revealed).map((t, i) => (
            <motion.div className="step" key={i} initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={spring}>
              <i>{i + 1}</i><span>{t}</span>
            </motion.div>
          ))}
        </div>
        {showCards && s.cards && (
          <div className="side">
            {s.cards.map((c, i) => (
              <motion.div className="card" key={i} initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ ...spring, delay: i * 0.12 }}>
                {c.label && <div className="label">{c.label}</div>}
                {c.title && <div className="big">{c.title}</div>}
                {c.text && <div className="text">{c.text}</div>}
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export function Cards({ s }: { s: CardsScene }) {
  const cols = s.cards.length === 4 ? 2 : Math.min(3, s.cards.length)
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2">{s.title}</h2>
      {s.lede && <p className="lede" style={{ marginTop: -20, marginBottom: 30 }}>{s.lede}</p>}
      <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {s.cards.slice(0, s.revealed).map((c, i) => (
          <motion.div className="card" key={i} {...pop} transition={{ ...spring, delay: 0.05 }}>
            {c.emoji && <div style={{ fontSize: 76, lineHeight: 1, marginBottom: 8 }}>{c.emoji}</div>}
            {c.label && <div className="label">{c.label}</div>}
            {c.title && <div className="big">{c.title}</div>}
            {c.text && <div className="text">{c.text}</div>}
          </motion.div>
        ))}
      </div>
    </div>
  )
}

export function Teams({ s }: { s: TeamsScene }) {
  const snap = useSnap()
  return (
    <div className="scene">
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <h2 className="h2">{s.title}</h2>
      <div className="team-panels">
        {snap.show.teams.map((t, i) => (
          <motion.div key={t.id} className="team-panel" style={teamStyle(t)} initial={{ y: 120, opacity: 0, rotate: i ? 2 : -2 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ ...spring, delay: i * 0.15 }}>
            <div className="tp-head"><span className="em">{t.emoji}</span><h3>{t.name}</h3></div>
            <p>{s.blurbs[t.id]}</p>
            {!!s.families?.[t.id]?.length && (
              <div className="fam-list">
                {s.families[t.id].map((f, k) => (
                  <motion.span key={f.name} className="fam-chip" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.3 + k * 0.08 }}>
                    <span className="av">{f.emoji}</span>{f.name}{f.members.length > 0 && <small>· {f.members.length}</small>}
                  </motion.span>
                ))}
              </div>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  )
}

export function Question({ s }: { s: QuestionScene }) {
  const snap = useSnap()
  const press = usePress()
  const audible = useAudible()
  const teamOf = (id?: string) => snap.show.teams.find((t) => t.id === id)
  if (s.interstitial) {
    return (
      <div className="scene hero">
        <Eyebrow>{s.eyebrow}</Eyebrow>
        <motion.h1 className="h1" {...pop}>{s.interstitial.title}</motion.h1>
        {s.interstitial.text && <p className="lede" style={{ marginTop: 30 }}>{s.interstitial.text}</p>}
      </div>
    )
  }
  const turnTeam = teamOf(s.turn?.team); const byTeam = teamOf(s.answeredBy?.team)
  const text = (
    <div className={s.video ? 'qt' : undefined}>
      <div className={`q-text ${s.question.length > 90 ? 'long' : ''}`}>{s.question}</div>
      {s.answerRevealed && s.answer && (
        <motion.div className="q-ans" initial={{ scale: 0.5, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={spring} data-testid="answer">{s.answer}</motion.div>
      )}
      {s.answerRevealed && s.answeredBy && <motion.div style={{ marginTop: 24 }} {...pop}><span className="pill" style={byTeam ? teamStyle(byTeam) : undefined}>{s.answeredBy.emoji} {s.answeredBy.family} +1!</span></motion.div>}
    </div>
  )
  return (
    <div className="scene">
      <div className="q-wrap">
        <div className="q-top">
          <div><Eyebrow>{s.eyebrow}</Eyebrow>{s.round && <span className="q-round">{s.round}</span>}</div>
          <div className="dots">{Array.from({ length: s.total }, (_, i) => <span key={i} className={`dot ${i === s.index ? 'on' : i < s.index ? 'done' : ''}`} />)}</div>
        </div>
        <motion.div className="q-card" key={s.index} initial={{ scale: 0.92, opacity: 0, rotate: -1 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={spring} style={{ marginTop: 40 }}>
          <AnimatePresence mode="popLayout">
            {s.steal ? (
              <div className="turn-row" key="steal"><motion.div className="turn-chip steal" initial={{ y: -60, scale: 0.5 }} animate={{ y: 0, scale: 1 }} transition={spring} data-testid="steal">👀 STEAL! Anyone else?</motion.div></div>
            ) : s.turn ? (
              <div className="turn-row" key={s.turn.family}><motion.div className="turn-chip" style={turnTeam ? teamStyle(turnTeam) : undefined} initial={{ y: -60, scale: 0.5 }} animate={{ y: 0, scale: [1, 1.08, 1] }} transition={spring} data-testid="turn"><span className="av">{s.turn.emoji}</span>{s.turn.family}, your turn!</motion.div>{press && <button className="wrong-chip" style={{ pointerEvents: 'auto' }} onClick={(e) => { e.stopPropagation(); press('n') }} data-testid="wrong-chip">✗ Wrong</button>}</div>
            ) : null}
          </AnimatePresence>
          {s.video ? <div className="q-media"><YouTubeClip clip={s.video} active={audible} />{text}</div> : text}
          {s.steal && <FamilyChips chips={s.chips} />}
        </motion.div>
      </div>
    </div>
  )
}
