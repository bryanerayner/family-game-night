import { describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '../contract'
import { freshCore, loadSaved, storageKey } from './engine'
import { allShows, bundledShow, fullLibraryShow, memStorage, mk, pressPrimary, pressSomething, randomCommand, seeded } from './testkit'

const SCENES = new Set(['hero', 'steps', 'cards', 'teams', 'question', 'elimination', 'race', 'tally', 'heat', 'knockout', 'versus', 'remember', 'board', 'awards', 'standings', 'prizes'])
const R = 'reindeer', L = 'snow-leopards'
type E = ReturnType<typeof mk>['engine']
const jump = (e: E, id: string) => { const i = e.getSnapshot().segments.findIndex((s) => s.id === id); expect(i, id).toBeGreaterThanOrEqual(0); e.dispatch({ type: 'goto', index: i }) }
const act = (e: E, id: string, extra: { arg?: unknown; text?: string } = {}) => e.dispatch({ type: 'action', id, ...extra })
const pts = (s: Snapshot) => Object.fromEntries(s.families.map((f) => [f.name, f.points]))
/** 3 families: Miller (Reindeer), Harper + Garcia (Snow Leopards). */
function withFamilies(e: E) {
  e.dispatch({ type: 'family', op: 'set', name: 'Miller', team: R })
  e.dispatch({ type: 'family', op: 'set', name: 'Harper', team: L })
  e.dispatch({ type: 'family', op: 'set', name: 'Garcia', team: L })
  for (const [n, f] of [['Ava', 'Miller'], ['Nate', 'Miller'], ['Walt', 'Harper'], ['Leo', 'Harper'], ['Elena', 'Garcia']]) e.dispatch({ type: 'person', op: 'add', name: n, family: f })
  return e
}
const fresh = () => withFamilies(mk(bundledShow()).engine)

describe('game-day roster', () => {
  it('families get a team and an emoji; people join families; remove works', () => {
    const e = fresh(); const s = e.getSnapshot()
    expect(s.families.map((f) => [f.name, f.team])).toEqual([['Garcia', L], ['Harper', L], ['Miller', R]])
    expect(s.families.find((f) => f.name === 'Harper')!.members).toEqual(['Walt', 'Leo'])
    expect(new Set(s.families.map((f) => f.emoji)).size).toBe(3)
    e.dispatch({ type: 'family', op: 'set', name: 'Garcia', team: R }) // move teams
    expect(e.getSnapshot().families.find((f) => f.name === 'Garcia')!.team).toBe(R)
    e.dispatch({ type: 'person', op: 'remove', name: 'Leo' }); e.dispatch({ type: 'family', op: 'remove', name: 'Garcia' })
    expect(e.getSnapshot().families.map((f) => f.name)).toEqual(['Harper', 'Miller'])
  })
  it('pasting "Name, Family, Team" lines creates families and people', () => {
    const { engine } = mk(bundledShow())
    engine.dispatch({ type: 'roster', text: 'Ava, Miller, reindeer\nWalt, Harper, leo\nBen, Miller,' })
    expect(engine.getSnapshot().families.map((f) => [f.name, f.team, f.members])).toEqual([['Harper', L, ['Walt']], ['Miller', R, ['Ava', 'Ben']]])
  })
  it('switching to another show with the same teams keeps the roster (not the scores)', () => {
    const st = memStorage()
    const { engine } = mk(bundledShow(), st)
    engine.dispatch({ type: 'roster', text: 'Ava, Miller, reindeer\nWalt, Harper, leo' })
    engine.dispatch({ type: 'familyScore', family: 'Miller', delta: 2 })
    const short = allShows().find((x) => x.id === '2026-christmas-short')!
    const s2 = mk(short, st).engine.getSnapshot()
    expect(s2.families.map((f) => [f.name, f.points, f.members])).toEqual([['Harper', 0, ['Walt']], ['Miller', 0, ['Ava']]])
    const camp = allShows().find((x) => x.id === 'summer-camp-olympics')!
    expect(mk(camp, st).engine.getSnapshot().families.some((f) => f.name === 'Miller')).toBe(false)
  })
  it('with no families set up, each team acts as one "family" so nothing breaks', () => {
    const { engine } = mk(bundledShow())
    expect(engine.getSnapshot().families.map((f) => f.name)).toEqual(['Reindeer', 'Snow Leopards'])
  })
})

describe('SCORING: team games', () => {
  it('winner’s TEAM gets the win; EVERY family on that team +1; win is tallied', () => {
    const e = fresh(); jump(e, 'pop-the-wrap')
    act(e, 'skipRules'); act(e, 'players', { text: 'Ava, Walt, Elena' })
    pressPrimary(e); pressPrimary(e); pressPrimary(e) // ready, go, who won?
    act(e, 'win', { arg: 1 }) // Walt (Harper -> Snow Leopards)
    const s = e.getSnapshot()
    expect(s.scores).toEqual({ [R]: 0, [L]: 1 })
    expect(pts(s)).toEqual({ Harper: 1, Garcia: 1, Miller: 0 })
    expect(s.recent[0]).toBe('Walt') // Remember Me suggests the winner
  })
  it('names are optional: press the winning team', () => {
    const e = fresh(); jump(e, 'present-curling')
    act(e, 'skipRules'); pressPrimary(e); pressPrimary(e); pressPrimary(e)
    act(e, 'winTeam', { arg: R })
    expect(pts(e.getSnapshot())).toEqual({ Miller: 1, Harper: 0, Garcia: 0 })
  })
  it('team game (Hook the Ornaments): pick the winning team', () => {
    const e = fresh(); jump(e, 'hook-the-ornaments')
    act(e, 'skipRules'); pressPrimary(e); pressPrimary(e); pressPrimary(e)
    act(e, 'winTeam', { arg: L })
    expect(e.getSnapshot().scores[L]).toBe(1); expect(pts(e.getSnapshot()).Garcia).toBe(1)
  })
  it('Candy Cane Grab: final grab decides the team', () => {
    const e = fresh(); jump(e, 'candy-cane-grab')
    act(e, 'toSetup'); act(e, 'players', { text: '3' }); pressPrimary(e)
    pressPrimary(e); pressPrimary(e) // stop, out -> 2 left
    pressPrimary(e) // stop
    act(e, 'win', { arg: R })
    expect(pts(e.getSnapshot()).Miller).toBe(1); expect(e.getSnapshot().scores[R]).toBe(1)
  })
  it('finale: +3 to every family on the winning team; a tie gives both teams the win', () => {
    const e = fresh(); jump(e, 'pass-the-present'); while (e.getSnapshot().scene.type === 'steps') pressPrimary(e)
    for (let i = 0; i < 14; i++) act(e, 'peel', { arg: L })
    expect(pts(e.getSnapshot())).toEqual({ Harper: 3, Garcia: 3, Miller: 0 })
    const f = fresh(); jump(f, 'pass-the-present'); while (f.getSnapshot().scene.type === 'steps') pressPrimary(f)
    act(f, 'split'); expect(pts(f.getSnapshot())).toEqual({ Harper: 3, Garcia: 3, Miller: 3 })
  })
})

describe('SCORING: family trivia (fair turns, steals)', () => {
  it('calls the family with the fewest turns; right = +1 to that family', () => {
    const e = fresh(); jump(e, 'kids-trivia')
    const turn = (e.getSnapshot().scene as { turn?: { family: string } }).turn!.family
    pressPrimary(e) // Space = correct
    expect(pts(e.getSnapshot())[turn]).toBe(1)
  })
  it('wrong opens a steal; the turn family cannot steal; another family can', () => {
    const e = fresh(); jump(e, 'kids-trivia')
    const turn = (e.getSnapshot().scene as { turn?: { family: string } }).turn!.family
    act(e, 'wrong')
    expect(e.getSnapshot().scene).toMatchObject({ steal: true })
    act(e, 'family', { arg: turn }); expect(pts(e.getSnapshot())[turn]).toBe(0)
    const other = ['Miller', 'Harper', 'Garcia'].find((f) => f !== turn)!
    act(e, 'family', { arg: other }); expect(pts(e.getSnapshot())[other]).toBe(1)
  })
  it('across the whole night every family gets the same number of turns (±1)', () => {
    const e = fresh()
    const turns: Record<string, number> = {}
    for (const seg of ['finish-the-jingle', 'kids-trivia', 'home-alone-trivia']) {
      jump(e, seg)
      for (let i = 0; i < 40; i++) {
        const sc = e.getSnapshot().scene as { turn?: { family: string } }
        if (sc.turn) turns[sc.turn.family] = (turns[sc.turn.family] ?? 0) + 1
        if (e.getSnapshot().scene.type !== 'question' || (e.getSnapshot().scene as { interstitial?: unknown }).interstitial && i > 0 && !(e.getSnapshot().scene as { index: number }).index) break
        const before = e.getSnapshot().cursor; pressPrimary(e); if (e.getSnapshot().cursor !== before || e.getSnapshot().scene.type === 'standings') break
      }
    }
    const v = Object.values(turns)
    expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(1)
    expect(v.reduce((a, b) => a + b, 0)).toBeGreaterThan(20)
  })
})

describe('SCORING: Remember Me', () => {
  it('own family can’t answer; another family gets +1', () => {
    const m = mk(bundledShow()); const e = withFamilies(m.engine); jump(e, 'remember-1')
    act(e, 'who', { text: 'Walt' }) // Harper family
    expect(e.getSnapshot().actions.some((a) => a.id === 'award' && a.arg === 'Harper')).toBe(false)
    act(e, 'award', { arg: 'Miller' }); expect(pts(e.getSnapshot()).Miller, 'no points while the reels still spin').toBe(0)
    m.clock.tick(3000)
    act(e, 'award', { arg: 'Harper' }); expect(pts(e.getSnapshot()).Harper).toBe(0)
    act(e, 'award', { arg: 'Miller' }); expect(pts(e.getSnapshot()).Miller).toBe(1)
  })
  it('random picks skip people already in the spotlight', () => {
    const m = mk(bundledShow()); const e = withFamilies(m.engine); jump(e, 'remember-1')
    const seen = new Set<string>()
    const n = e.getSnapshot().families?.flatMap((f) => f.members).length ?? 0
    for (let i = 0; i < n; i++) {
      act(e, 'who', { text: '' }); const s = e.getSnapshot().scene as { who?: string }
      expect(seen.has(s.who!), `${s.who} picked twice`).toBe(false); seen.add(s.who!)
      m.clock.tick(3000); act(e, 'award', { arg: e.getSnapshot().actions.find((a) => a.id === 'award')!.arg }); act(e, 'again')
    }
  })
})

describe('between rounds: standings screen, then the next game', () => {
  it('after a scored game, Space shows animated standings (prev -> now), then moves on', () => {
    const e = fresh(); jump(e, 'kids-trivia')
    const at = e.getSnapshot().cursor
    for (let i = 0; i < 30 && e.getSnapshot().scene.type !== 'standings'; i++) pressPrimary(e)
    const s = e.getSnapshot().scene
    expect(s.type).toBe('standings')
    if (s.type === 'standings') { expect(Object.values(s.prev).reduce((a, b) => a + b, 0)).toBe(0); expect(s.now.reduce((a, r) => a + r.points, 0)).toBeGreaterThan(0) }
    expect(e.getSnapshot().cursor).toBe(at)
    pressPrimary(e); expect(e.getSnapshot().cursor).toBe(at + 1)
    e.dispatch({ type: 'back' }); expect(e.getSnapshot().scene.type).toBe('standings') // undo returns to the standings
  })
  it('no points scored => no standings interruption', () => {
    const e = fresh(); jump(e, 'kids-trivia')
    for (let i = 0; i < 6; i++) { act(e, 'skip') }
    const at = e.getSnapshot().cursor; pressPrimary(e)
    expect(e.getSnapshot().cursor).toBe(at + 1)
  })
  it('board segments show standings animated from the last board', () => {
    const e = fresh(); jump(e, 'board-mid')
    expect(e.getSnapshot().scene.type).toBe('standings')
  })
})

describe('awards', () => {
  it('team with most WINS; family with most POINTS; second family', () => {
    const e = fresh()
    e.dispatch({ type: 'score', team: L, delta: 1 }) // L win: Harper, Garcia +1
    e.dispatch({ type: 'familyScore', family: 'Harper', delta: 3 })
    jump(e, 'awards'); pressPrimary(e)
    // Tonight's show: team award only; the families' moment (and the $50) is saved for the prize ceremony.
    expect(e.getSnapshot().scene).toMatchObject({ type: 'awards', teamOnly: true, team: { winner: L } })
    expect((e.getSnapshot().scene as { family?: unknown }).family).toBeUndefined()
    pressPrimary(e); expect(e.getSnapshot().scene.type).toBe('prizes')
  })
})

describe('YouTube clips', () => {
  it('a clip set for a question shows up; V plays the clip; reveal plays the answer', () => {
    const e = fresh(); jump(e, 'finish-the-jingle'); pressPrimary(e) // start round
    const key = `finish-the-jingle:0`
    e.dispatch({ type: 'clip', key, patch: { id: 'dQw4w9WgXcQ', start: 2, stop: 9.5 } })
    let v = (e.getSnapshot().scene as { video?: { id: string; stop: number; mode: string; nonce: number } }).video!
    expect(v).toMatchObject({ id: 'dQw4w9WgXcQ', stop: 9.5, mode: 'idle', tuned: true })
    act(e, 'play'); v = (e.getSnapshot().scene as never as { video: typeof v }).video
    expect(v.mode).toBe('clip')
    pressPrimary(e) // correct
    v = (e.getSnapshot().scene as never as { video: typeof v }).video
    expect(v.mode).toBe('answer')
    e.dispatch({ type: 'clip', key, patch: null }) // back to the library default: tonight the jingles are read aloud (no clip)
    expect((e.getSnapshot().scene as { video?: unknown }).video).toBeUndefined()
  })
})

describe('walking the real show like a host', () => {
  it('can be completed start to finish with families', () => {
    const e = fresh(); let last = e.getSnapshot()
    for (let i = 0; i < 6000 && !(last.cursor === last.segments.length - 1); i++) { pressSomething(e); last = e.getSnapshot(); expect(SCENES.has(last.scene.type)).toBe(true) }
    expect(last.cursor).toBe(last.segments.length - 1)
    expect(Math.max(...last.families.map((f) => f.points))).toBeGreaterThan(0)
  })
  it('Space never skips a game that still needs a winner', () => {
    const e = fresh(); jump(e, 'hook-the-ornaments'); act(e, 'skipRules')
    for (let i = 0; i < 3; i++) pressPrimary(e)
    const at = e.getSnapshot().cursor
    for (let i = 0; i < 8; i++) pressPrimary(e)
    expect(e.getSnapshot().cursor).toBe(at)
  })
})

describe('host powers', () => {
  it('undo reverses a team win and its family points', () => {
    const e = fresh(); e.dispatch({ type: 'score', team: R, delta: 1 })
    expect(pts(e.getSnapshot()).Miller).toBe(1)
    e.dispatch({ type: 'back' }); expect(pts(e.getSnapshot()).Miller).toBe(0); expect(e.getSnapshot().scores[R]).toBe(0)
  })
  it('−1 team win removes the last win (and its family points)', () => {
    const e = fresh(); e.dispatch({ type: 'score', team: R, delta: 1 }); e.dispatch({ type: 'score', team: R, delta: -1 })
    expect(e.getSnapshot().scores[R]).toBe(0)
  })
  it('family ± adjust', () => {
    const e = fresh(); e.dispatch({ type: 'familyScore', family: 'Garcia', delta: 2 }); e.dispatch({ type: 'familyScore', family: 'Ghost', delta: 2 })
    expect(pts(e.getSnapshot())).toMatchObject({ Garcia: 2 })
  })
  it('timer and random music-stop cue', () => {
    const { engine, clock } = mk(bundledShow(), memStorage(), 3)
    engine.dispatch({ type: 'timer', op: 'toggle' }); clock.tick(10_000); engine.dispatch({ type: 'timer', op: 'toggle' })
    expect(engine.getSnapshot().timer).toMatchObject({ leftMs: 20_000 })
    engine.dispatch({ type: 'cue', op: 'random-stop', minSec: 5, maxSec: 10 })
    const w = engine.getSnapshot().cue!.endsAt! - 1_010_000
    expect(w).toBeGreaterThanOrEqual(5000); expect(w).toBeLessThanOrEqual(10_000)
  })
})

describe('state is saved in the browser; definitions are not', () => {
  it('reload resumes families, points, wins, cursor, clips and undo', () => {
    const storage = memStorage(); const a = withFamilies(mk(bundledShow(), storage).engine)
    a.dispatch({ type: 'score', team: L, delta: 1 }); jump(a, 'finish-the-jingle')
    a.dispatch({ type: 'clip', key: 'finish-the-jingle:0', patch: { id: 'dQw4w9WgXcQ', stop: 5 } })
    const before = a.getSnapshot()
    const b = mk(bundledShow(), storage).engine; const after = b.getSnapshot()
    expect(after.families).toEqual(before.families); expect(after.scores).toEqual(before.scores); expect(after.cursor).toBe(before.cursor); expect(after.scene).toEqual(before.scene)
    b.dispatch({ type: 'back' }); b.dispatch({ type: 'back' }); b.dispatch({ type: 'back' })
    expect(b.getSnapshot().scores[L]).toBe(0)
  })
  it('the saved blob contains no game definitions', () => {
    const storage = memStorage(); mk(bundledShow(), storage).engine.dispatch({ type: 'advance' })
    const blob = [...storage._m.values()].join('')
    expect(blob).not.toContain('Candy Cane Grab'); expect(blob).not.toContain('Frosty')
  })
  it('garbage / old-version saves are ignored, never thrown', () => {
    const show = bundledShow()
    for (const bad of ['', '{', 'null', '[]', '{"v":1}', '{"v":2,"showId":"x"}', JSON.stringify({ v: 2, showId: show.id, core: { cursor: 'a' } }), '💥']) {
      const st = memStorage({ [storageKey(show.id)]: bad })
      expect(loadSaved(st, show)).toBeNull(); expect(() => mk(show, st)).not.toThrow()
    }
  })
  it('bad entries in a save are dropped (unknown teams, families of unknown teams, bad log lines)', () => {
    const show = bundledShow()
    const core = { ...freshCore(show), cursor: 9999, families: [{ name: 'Miller', team: R, emoji: '🎅' }, { name: 'Bad', team: 'ghost', emoji: 'x' }], people: [{ name: 'Ava', family: 'Miller' }, { name: 'Zed', family: 'Bad' }],
      log: [{ kind: 'family', family: 'Miller', points: 2, reason: 'ok' }, { kind: 'win', team: 'ghost', points: 1, reason: 'x' }, { nope: 1 }] }
    const st = memStorage({ [storageKey(show.id)]: JSON.stringify({ v: 2, showId: show.id, core, history: [], fxSeq: 0 }) })
    const s = mk(show, st).engine.getSnapshot()
    expect(s.cursor).toBe(show.segments.length - 1)
    expect(s.families.map((f) => [f.name, f.points, f.members])).toEqual([['Miller', 2, ['Ava']]])
  })
  it('reset keeps the families but wipes scores, with a backup', () => {
    const storage = memStorage(); const e = withFamilies(mk(bundledShow(), storage).engine)
    e.dispatch({ type: 'score', team: R, delta: 1 }); e.dispatch({ type: 'resetShow' })
    expect(e.getSnapshot().families.length).toBe(3); expect(pts(e.getSnapshot()).Miller).toBe(0)
    expect(storage._m.get(storageKey(bundledShow().id) + ':backup')).toContain('"win"')
  })
  it('works with no storage and with storage that throws', () => {
    expect(() => mk(bundledShow(), null).engine.dispatch({ type: 'advance' })).not.toThrow()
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
          if (n % 100 === 0) {
            const s = engine.getSnapshot()
            expect(SCENES.has(s.scene.type)).toBe(true)
            expect(s.cursor).toBeGreaterThanOrEqual(0); expect(s.cursor).toBeLessThan(s.segments.length)
            for (const f of s.families) expect(Number.isFinite(f.points)).toBe(true)
            expect(() => JSON.stringify(s)).not.toThrow()
            const re = mk(show, storage, 9).engine.getSnapshot()
            expect(re.cursor).toBe(s.cursor); expect(re.scores).toEqual(s.scores); expect(re.families).toEqual(s.families)
          }
        }
      }
      expect(errs.mock.calls.map((c) => String(c[1] ?? c[0]))).toEqual([])
      errs.mockRestore()
    }, 120_000)
  }
})

describe('EVERY show file is a complete, playable night (the engine is general-purpose)', () => {
  for (const show of allShows()) {
    it(`${show.id}: families set up, played start to finish like a host, every family scores`, () => {
      const { engine } = mk(show)
      const [a, b] = show.teams
      for (const [name, team] of [['Alpha', a.id], ['Bravo', b.id], ['Charlie', a.id], ['Delta', b.id]] as const) engine.dispatch({ type: 'family', op: 'set', name, team })
      engine.dispatch({ type: 'person', op: 'add', name: 'Ava', family: 'Alpha' }); engine.dispatch({ type: 'person', op: 'add', name: 'Ben', family: 'Bravo' })
      let s = engine.getSnapshot()
      for (let i = 0; i < 6000 && s.cursor < s.segments.length - 1; i++) { pressSomething(engine); s = engine.getSnapshot(); expect(SCENES.has(s.scene.type), `${show.id}: ${s.scene.type}`).toBe(true) }
      for (let i = 0; i < 60; i++) pressSomething(engine) // finish the last segment (e.g. a ceremony)
      s = engine.getSnapshot()
      expect(s.cursor).toBe(s.segments.length - 1)
      expect(Math.max(...s.families.map((f) => f.points))).toBeGreaterThan(0)
      expect(s.scores[a.id] + s.scores[b.id]).toBeGreaterThan(0)
    })
    it(`${show.id}: 800 random commands x 2 seeds never trip the safety net`, () => {
      const errs = vi.spyOn(console, 'error').mockImplementation(() => {})
      for (const seed of [11, 12]) {
        const storage = memStorage(); const { engine, clock } = mk(show, storage, seed)
        const rnd = seeded(seed * 31)
        for (let n = 0; n < 800; n++) { clock.tick(Math.floor(rnd() * 4000)); engine.dispatch(randomCommand(engine, rnd)) }
        const s = engine.getSnapshot(); const re = mk(show, storage, 3).engine.getSnapshot()
        expect(re.families).toEqual(s.families); expect(re.cursor).toBe(s.cursor)
      }
      expect(errs.mock.calls.map((c) => String(c[1] ?? c[0]))).toEqual([])
      errs.mockRestore()
    }, 120_000)
  }
})

describe('fast scoring: the winner key works straight from GO', () => {
  it('pressing a team number while the clock runs stops it and scores in one press', () => {
    const e = withFamilies(mk(bundledShow()).engine); jump(e, 'hook-the-ornaments')
    for (let i = 0; i < 12 && e.getSnapshot().scene.type === 'heat' && (e.getSnapshot().scene as { phase?: string }).phase !== 'live'; i++) pressPrimary(e)
    expect((e.getSnapshot().scene as { phase?: string }).phase).toBe('live')
    const win = e.getSnapshot().actions.find((a) => a.id === 'winTeam' && a.arg === R)!
    expect(win, 'winner key offered during GO').toBeTruthy()
    act(e, 'winTeam', { arg: R })
    expect((e.getSnapshot().scene as { phase?: string }).phase).toBe('result')
    expect(pts(e.getSnapshot()).Miller).toBe(1)
  })
})

describe('typed line-ups', () => {
  it('a cut-off name still finds the right person; unknown names warn the host', () => {
    const e = withFamilies(mk(bundledShow()).engine); jump(e, 'present-curling')
    for (let i = 0; i < 8 && !e.getSnapshot().actions.some((a) => a.id === 'players'); i++) pressPrimary(e)
    act(e, 'players', { text: 'Wal, Ava, Pastor Tim' })
    const sc = e.getSnapshot().scene as { contestants?: { name: string; team: string }[] }
    expect(sc.contestants?.find((x) => x.name === 'Wal')?.team, 'Wal = Walt Harper').toBe(L)
    expect(e.getSnapshot().fx.some((f) => f.kind === 'toast' && /Pastor Tim/.test(String(f.text ?? ''))), 'host warned about the guess').toBe(true)
  })
})

describe('Pass the Present: same-stop tie', () => {
  it('pressing the other team right after the win (both at the center) makes it a tie: both score', () => {
    const m = mk(bundledShow()); const e = withFamilies(m.engine); jump(e, 'pass-the-present')
    for (let i = 0; i < 8 && !e.getSnapshot().actions.some((a) => a.id === 'peel'); i++) pressPrimary(e)
    for (let i = 0; i < 40 && e.getSnapshot().actions.some((a) => a.id === 'peel' && a.arg === R); i++) { act(e, 'peel', { arg: L }); if (!e.getSnapshot().actions.some((a) => a.id === 'peel')) break; act(e, 'peel', { arg: R }) }
    // L reached the center first (it went first each round); R is one layer away
    act(e, 'peel', { arg: R })
    const p = pts(e.getSnapshot())
    expect(p.Miller, 'Reindeer family scored the tie').toBeGreaterThan(0)
    expect(p.Harper, 'Snow Leopards family scored the win').toBeGreaterThan(0)
    m.clock.tick(6000); const before = pts(e.getSnapshot()).Miller
    act(e, 'peel', { arg: R }); expect(pts(e.getSnapshot()).Miller, 'too late: no double score').toBe(before)
  })
})
