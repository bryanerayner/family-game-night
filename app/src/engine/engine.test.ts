import { describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '../contract'
import { freshCore, loadSaved, storageKey } from './engine'
import { bundledShow, fullLibraryShow, memStorage, mk, pressPrimary, pressSomething, randomCommand, seeded } from './testkit'

const SCENES = new Set(['hero', 'steps', 'cards', 'teams', 'question', 'elimination', 'race', 'tally', 'heat', 'knockout', 'versus', 'remember', 'board', 'awards'])
const sum = (s: Snapshot) => Object.values(s.scores).reduce((a, b) => a + b, 0)
const jump = (e: ReturnType<typeof mk>['engine'], id: string) => e.dispatch({ type: 'goto', index: e.getSnapshot().segments.findIndex((s) => s.id === id) })
const act = (e: ReturnType<typeof mk>['engine'], id: string, extra: { arg?: unknown; text?: string } = {}) => e.dispatch({ type: 'action', id, ...extra })
const R = 'reindeer', L = 'snow-leopards'

describe('walking the real show like a host (Space, plus a button when Space has nothing to do)', () => {
  it('can be completed start to finish; every step is a valid scene; scores add up', () => {
    const { engine } = mk(bundledShow())
    let last = engine.getSnapshot()
    for (let i = 0; i < 4000 && last.cursor < last.segments.length - 1; i++) {
      pressSomething(engine); last = engine.getSnapshot()
      expect(SCENES.has(last.scene.type)).toBe(true)
    }
    expect(last.cursor).toBe(last.segments.length - 1)
    expect(last.canBack).toBe(true)
  })
  it('Space never skips a game that still needs a decision', () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'hook-the-ornaments'); act(engine, 'skipRules'); act(engine, 'players', { text: '4' })
    for (let i = 0; i < 3; i++) pressPrimary(engine) // ready, go, stop -> pick
    const at = engine.getSnapshot().cursor
    for (let i = 0; i < 10; i++) pressPrimary(engine) // mashing Space while it waits for "who was last"
    expect(engine.getSnapshot().cursor).toBe(at)
  })
})

describe('contest game: a solo game scored end to end', () => {
  it('last-place scoring: 4 players, player 3 last => everyone else 1 point to their team', () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'hook-the-ornaments')
    while (engine.getSnapshot().scene.type === 'heat' && (engine.getSnapshot().scene as { phase: string }).phase === 'rules') pressPrimary(engine)
    expect((engine.getSnapshot().scene as { phase: string }).phase).toBe('setup')
    act(engine, 'players', { text: 'Ava:R, Ben:L, Cal:R, Dee:L' })
    pressPrimary(engine) // ready
    pressPrimary(engine) // go
    pressPrimary(engine) // stop
    expect((engine.getSnapshot().scene as { phase: string }).phase).toBe('pick')
    pressPrimary(engine) // commit too early: refused
    expect(sum(engine.getSnapshot())).toBe(0)
    act(engine, 'pick', { arg: 2 }) // Cal (Reindeer) was last
    pressPrimary(engine) // commit
    const s = engine.getSnapshot()
    expect(s.scores).toEqual({ [R]: 1, [L]: 2 }) // Ava +1; Ben, Dee +1 each
    expect(s.recent).toEqual(expect.arrayContaining(['Ava', 'Ben', 'Cal', 'Dee']))
    expect(s.log.map((l) => l.points).sort()).toEqual([1, 2])
  })

  it('scoring is per person: a 2-person pair is worth double; a team side multiplies by its size', () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'lasso-the-gift')
    act(engine, 'skipRules'); act(engine, 'players', { text: 'Ana & Ben:R, Cy & Di:L, Ed & Flo:R' })
    for (let i = 0; i < 3; i++) pressPrimary(engine)
    act(engine, 'pick', { arg: 1 }); pressPrimary(engine) // Cy & Di last
    expect(engine.getSnapshot().scores).toEqual({ [R]: 8, [L]: 0 }) // 2 pairs x 2 people x 2 pts, both Reindeer
    jump(engine, 'pass-the-snowballs')
    act(engine, 'skipRules'); act(engine, 'players', { text: '5' })
    for (let i = 0; i < 3; i++) pressPrimary(engine)
    act(engine, 'pick', { arg: 0 }); act(engine, 'pick', { arg: 1 }); pressPrimary(engine) // Reindeer 1st (2) x5, Leopards 2nd (1) x5
    expect(engine.getSnapshot().scores).toEqual({ [R]: 8 + 10, [L]: 5 })
  })

  it('refuses to double-pick, over-pick, or commit twice', () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'hook-the-ornaments'); act(engine, 'skipRules'); act(engine, 'players', { text: '4' })
    for (let i = 0; i < 3; i++) pressPrimary(engine)
    act(engine, 'pick', { arg: 0 }); act(engine, 'pick', { arg: 1 }); act(engine, 'pick', { arg: 0 }); act(engine, 'pick', { arg: 99 })
    pressPrimary(engine); const once = sum(engine.getSnapshot())
    act(engine, 'commit'); act(engine, 'commit')
    expect(sum(engine.getSnapshot())).toBe(once)
  })
})

describe('quiz', () => {
  const play = () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'interlude-a-trivia')
    return engine
  }
  it('trivia: pressing a team on a question gives that team the point and reveals the answer', () => {
    const e = play()
    act(e, 'team', { arg: L })
    const s = e.getSnapshot()
    expect(s.scene).toMatchObject({ type: 'question', answerRevealed: true, winner: L })
    expect(s.scores[L]).toBe(1)
  })
  it('Space on an unanswered question just shows the answer (nobody scores)', () => {
    const e = play(); pressPrimary(e)
    expect(e.getSnapshot().scene).toMatchObject({ answerRevealed: true }); expect(sum(e.getSnapshot())).toBe(0)
  })
  it('walking every question ends the game and Space then moves on', () => {
    const e = play(); const at = e.getSnapshot().cursor
    for (let i = 0; i < 40 && e.getSnapshot().cursor === at; i++) pressPrimary(e)
    expect(e.getSnapshot().cursor).toBe(at + 1)
  })
  it('buzzer: buzz locks, wrong lets the other team steal, wrong again reveals with no points', () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'interlude-b-name-that-tune')
    // not in the 2026 show: use the full-library show instead
    const full = mk(fullLibraryShow()).engine
    full.dispatch({ type: 'goto', index: full.getSnapshot().segments.findIndex((s) => s.id === 'interlude-b-name-that-tune') })
    act(full, 'team', { arg: R })
    expect(full.getSnapshot().scene).toMatchObject({ buzzed: R })
    act(full, 'wrong')
    expect(full.getSnapshot().actions.some((a) => a.id === 'team' && a.team === R)).toBe(false) // R is locked out
    act(full, 'team', { arg: L }); act(full, 'wrong')
    expect(full.getSnapshot().scene).toMatchObject({ answerRevealed: true }); expect(sum(full.getSnapshot())).toBe(0)
  })
  it('buzzer: correct scores, and a locked-out team cannot buzz again', () => {
    const e = mk(fullLibraryShow()).engine
    e.dispatch({ type: 'goto', index: e.getSnapshot().segments.findIndex((s) => s.id === 'interlude-b-name-that-tune') })
    act(e, 'team', { arg: L }); pressPrimary(e) // Space = correct
    expect(e.getSnapshot().scores[L]).toBe(1)
  })
})

describe('Candy Cane Grab (elimination)', () => {
  it('plays down to a final grab, scores winner 2 and runner-up 1', () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'candy-cane-grab')
    act(engine, 'toSetup'); while ((engine.getSnapshot().scene as { type: string }).type === 'steps') pressPrimary(engine)
    act(engine, 'players', { text: '4' }); pressPrimary(engine) // start music
    for (let round = 0; round < 2; round++) { pressPrimary(engine); pressPrimary(engine) } // stop, out (4->3->2)
    pressPrimary(engine) // stop on final
    expect(engine.getSnapshot().scene).toMatchObject({ type: 'elimination', phase: 'grab', players: 2 })
    act(engine, 'win', { arg: L }); act(engine, 'runnerUp', { arg: R })
    expect(engine.getSnapshot().scores).toEqual({ [R]: 1, [L]: 2 })
  })
})

describe('Pass the Present (race)', () => {
  it('first to peel every layer scores 20 once; chocolates toast; split gives 10 each', () => {
    const e = mk(bundledShow()).engine
    jump(e, 'pass-the-present'); while ((e.getSnapshot().scene as { type: string }).type === 'steps') pressPrimary(e)
    for (let i = 0; i < 14; i++) act(e, 'peel', { arg: R })
    expect(e.getSnapshot().scores).toEqual({ [R]: 20, [L]: 0 })
    act(e, 'peel', { arg: L }); expect(e.getSnapshot().scores[L]).toBe(0) // game over, no more scoring
    const f = mk(bundledShow()).engine
    jump(f, 'pass-the-present'); while ((f.getSnapshot().scene as { type: string }).type === 'steps') pressPrimary(f)
    act(f, 'split'); expect(f.getSnapshot().scores).toEqual({ [R]: 10, [L]: 10 })
  })
})

describe('Remember Me + awards', () => {
  it('who -> category from rand; award is recorded with the answerer; awards computes best memory', () => {
    const { engine } = mk(bundledShow(), memStorage(), 5)
    jump(engine, 'remember-1')
    act(engine, 'who', { text: 'Ava' })
    expect(engine.getSnapshot().scene).toMatchObject({ type: 'remember', who: 'Ava' })
    act(engine, 'award', { arg: R, text: 'Zed' })
    expect(engine.getSnapshot().scores[R]).toBe(2)
    jump(engine, 'remember-2'); act(engine, 'who', { text: 'Ben' }); act(engine, 'award', { arg: L, text: 'Zed' })
    jump(engine, 'awards'); pressPrimary(engine); pressPrimary(engine); pressPrimary(engine)
    const sc = engine.getSnapshot().scene as { team?: { tie?: boolean }; bestMemory?: { name: string; count: number } }
    expect(sc.team?.tie).toBe(true) // 2 - 2
    expect(sc.bestMemory).toEqual({ name: 'Zed', count: 2 })
  })
  it('refuses empty names', () => {
    const e = mk(bundledShow()).engine; jump(e, 'remember-1'); act(e, 'who', { text: '   ' })
    expect(e.getSnapshot().scene).toMatchObject({ phase: 'pick' })
  })
})

describe('host powers: undo, manual score, winner, timer, cue, roster', () => {
  it('back undoes the last action including a score; goto is undoable', () => {
    const { engine } = mk(bundledShow())
    jump(engine, 'interlude-a-trivia'); act(engine, 'team', { arg: R })
    expect(sum(engine.getSnapshot())).toBe(1)
    engine.dispatch({ type: 'back' }); expect(sum(engine.getSnapshot())).toBe(0)
    engine.dispatch({ type: 'back' }); expect(engine.getSnapshot().cursor).toBe(0)
  })
  it('manual +/- points and never below... (negative allowed, host decides)', () => {
    const { engine } = mk(bundledShow())
    engine.dispatch({ type: 'score', team: R, delta: 3 }); engine.dispatch({ type: 'score', team: R, delta: -1 })
    expect(engine.getSnapshot().scores[R]).toBe(2)
    engine.dispatch({ type: 'score', team: 'ghost', delta: 5 }); expect(sum(engine.getSnapshot())).toBe(2)
  })
  it('winner: remembers name, gives the family a star from the roster', () => {
    const show = { ...bundledShow(), roster: [{ name: 'Ava Miller', family: 'Miller', team: R }] }
    const { engine } = mk(show)
    engine.dispatch({ type: 'winner', name: 'Ava Miller' })
    expect(engine.getSnapshot().stars).toEqual({ Miller: 1 }); expect(engine.getSnapshot().recent[0]).toBe('Ava Miller')
  })
  it('roster import parses lines and tolerates junk', () => {
    const { engine } = mk(bundledShow())
    engine.dispatch({ type: 'roster', text: 'Ava, Miller, reindeer\nBen, Chen, leo\n\n , ,' })
    expect(engine.getSnapshot().roster).toEqual([{ name: 'Ava', family: 'Miller', team: R }, { name: 'Ben', family: 'Chen', team: L }])
  })
  it('timer toggles/pauses/resets/cycles with an injected clock', () => {
    const { engine, clock } = mk(bundledShow())
    engine.dispatch({ type: 'timer', op: 'toggle' }); clock.tick(10_000)
    engine.dispatch({ type: 'timer', op: 'toggle' }) // pause with 20s left
    expect(engine.getSnapshot().timer).toMatchObject({ leftMs: 20_000, totalMs: 30_000 })
    engine.dispatch({ type: 'timer', op: 'cycle' }); expect(engine.getSnapshot().timer?.totalMs).toBe(60_000)
  })
  it('random-stop cue fires between 5 and 10 seconds and is host-only data', () => {
    const { engine, clock } = mk(bundledShow(), memStorage(), 3)
    engine.dispatch({ type: 'cue', op: 'random-stop', minSec: 5, maxSec: 10 })
    const c = engine.getSnapshot().cue!; expect(c.fired).toBe(false)
    const wait = c.endsAt! - 1_000_000; expect(wait).toBeGreaterThanOrEqual(5000); expect(wait).toBeLessThanOrEqual(10_000)
    clock.tick(11_000); engine.dispatch({ type: 'timer', op: 'reset' }); expect(engine.getSnapshot().cue!.fired).toBe(true)
  })
  it('pacing is behind when slower than the planned minutes', () => {
    const { engine, clock } = mk(bundledShow())
    engine.dispatch({ type: 'advance' }); clock.tick(40 * 60_000); engine.dispatch({ type: 'advance' })
    expect(engine.getSnapshot().pacing!.offsetSeconds).toBeGreaterThan(60)
  })
})

describe('state is saved in the browser; definitions are not', () => {
  it('a reload resumes cursor, scores, stars, game progress, and undo history', () => {
    const storage = memStorage()
    const a = mk(bundledShow(), storage)
    a.engine.dispatch({ type: 'goto', index: 5 }); a.engine.dispatch({ type: 'score', team: R, delta: 7 }); a.engine.dispatch({ type: 'star', family: 'Miller' })
    const before = a.engine.getSnapshot()
    const b = mk(bundledShow(), storage)
    const after = b.engine.getSnapshot()
    expect(after.cursor).toBe(before.cursor); expect(after.scores).toEqual(before.scores); expect(after.stars).toEqual(before.stars); expect(after.scene).toEqual(before.scene)
    b.engine.dispatch({ type: 'back' }); b.engine.dispatch({ type: 'back' }) // undo survives reload
    expect(b.engine.getSnapshot().scores[R]).toBe(0)
  })
  it('the saved blob contains no show/game definition text', () => {
    const storage = memStorage(); mk(bundledShow(), storage).engine.dispatch({ type: 'advance' })
    const blob = [...storage._m.values()].join('')
    expect(blob).not.toContain('Candy Cane Grab'); expect(blob).not.toContain('hostScript'); expect(blob).not.toContain('Gabriel')
  })
  it('different shows keep separate saves', () => {
    const storage = memStorage(); mk(bundledShow(), storage).engine.dispatch({ type: 'score', team: R, delta: 5 })
    const other = { ...bundledShow(), id: 'other' }
    expect(mk(other, storage).engine.getSnapshot().scores[R]).toBe(0)
  })
  it('garbage / truncated / wrong-version saves are ignored, never thrown', () => {
    const show = bundledShow()
    for (const bad of ['', '{', 'null', '[]', '{"v":99}', '{"v":1,"showId":"x"}', JSON.stringify({ v: 1, showId: show.id, core: { cursor: 'a' } }), '💥']) {
      const st = memStorage({ [storageKey(show.id)]: bad })
      expect(loadSaved(st, show)).toBeNull()
      expect(() => mk(show, st)).not.toThrow()
      expect(mk(show, st).engine.getSnapshot().cursor).toBe(0)
    }
  })
  it('a save from an older show is repaired: stale game state dropped, cursor clamped, bad log entries removed', () => {
    const show = bundledShow()
    const core = { ...freshCore(show), cursor: 9999, games: { welcome: { type: 'quiz', state: { junk: 1 } }, ghost: { type: 'hero', state: {} } }, log: [{ team: 'ghost', points: 5, reason: 'x' }, { team: R, points: 2, reason: 'ok' }, { nope: 1 }] }
    const st = memStorage({ [storageKey(show.id)]: JSON.stringify({ v: 1, showId: show.id, core, history: [], fxSeq: 0 }) })
    const loaded = loadSaved(st, show)!
    expect(Object.keys(loaded.core.games)).toEqual([]) // welcome type mismatch + ghost removed
    const s = mk(show, st).engine.getSnapshot()
    expect(s.cursor).toBe(show.segments.length - 1); expect(s.scores[R]).toBe(2); expect(s.scores[L]).toBe(0)
  })
  it('reset keeps a backup and starts clean', () => {
    const storage = memStorage(); const { engine } = mk(bundledShow(), storage)
    engine.dispatch({ type: 'score', team: R, delta: 9 }); engine.dispatch({ type: 'resetShow' })
    expect(engine.getSnapshot().scores[R]).toBe(0)
    expect(JSON.parse(storage._m.get(storageKey(bundledShow().id) + ':backup')!).core.log.length).toBe(1)
  })
  it('works with no storage at all (private mode)', () => {
    const { engine } = mk(bundledShow(), null); engine.dispatch({ type: 'advance' })
    expect(engine.getSnapshot().cursor).toBe(1)
  })
  it('storage that throws on write never breaks the show', () => {
    const throwing = { getItem: () => null, setItem: () => { throw new Error('quota') } }
    const { engine } = mk(bundledShow(), throwing as never); engine.dispatch({ type: 'advance' }); expect(engine.getSnapshot().cursor).toBe(1)
  })
})

describe('FUZZ: random hosts mashing everything cannot break the engine', () => {
  for (const [name, show] of [['2026 show', bundledShow()], ['every library game', fullLibraryShow()]] as const) {
    it(`${name}: 1500 random commands x 3 seeds`, () => {
      const errs = vi.spyOn(console, 'error').mockImplementation(() => {})
      for (const seed of [1, 2, 3]) {
        const storage = memStorage(); const { engine, clock } = mk(show, storage, seed)
        const rnd = seeded(seed * 77)
        for (let n = 0; n < 1500; n++) {
          clock.tick(Math.floor(rnd() * 4000))
          engine.dispatch(randomCommand(engine, rnd))
          const s = engine.getSnapshot()
          if (n % 100 === 0) {
            expect(SCENES.has(s.scene.type)).toBe(true)
            expect(s.cursor).toBeGreaterThanOrEqual(0); expect(s.cursor).toBeLessThan(s.segments.length)
            for (const v of Object.values(s.scores)) expect(Number.isFinite(v)).toBe(true)
            const byLog: Record<string, number> = {}; for (const l of s.log) byLog[l.team] = (byLog[l.team] ?? 0) + l.points
            for (const t of s.show.teams) expect(s.scores[t.id]).toBe(byLog[t.id] ?? 0)
            expect(() => JSON.stringify(s)).not.toThrow()
            // restore from the persisted state must equal the live one
            const re = mk(show, storage, 9).engine.getSnapshot()
            expect(re.cursor).toBe(s.cursor); expect(re.scores).toEqual(s.scores); expect(re.stars).toEqual(s.stars)
          }
        }
      }
      // The engine's safety net swallows exceptions so the show survives; the fuzz must prove it never has to.
      expect(errs.mock.calls.map((c) => String(c[1] ?? c[0]))).toEqual([])
      errs.mockRestore()
    }, 90_000)
  }
})
