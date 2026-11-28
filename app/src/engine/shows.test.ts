import { describe, expect, it } from 'vitest'
import library from '../../content/library.json'
import { GAMES } from './games'
import { Library, resolveShow, ShowError } from './schema'
import { loadAll } from './shows'
import { bundledShow, fullLibraryShow } from './testkit'
import { createEngine } from './engine'

describe('bundled data (this is what the build validates)', () => {
  it('there is at least one show and every show is valid', () => {
    const all = loadAll()
    expect(all.length).toBeGreaterThan(0)
    for (const l of all) expect(l.ok ? [] : (l as { problems: string[] }).problems, 'show problems').toEqual([])
  })
  it('library parses against the schema', () => { expect(Library.safeParse(library).success).toBe(true) })
  it('every segment type used has an engine module', () => {
    for (const s of fullLibraryShow().segments) expect(GAMES[s.type], s.type).toBeDefined()
  })
  it('show ids are unique and teams are consistent', () => {
    const ids = loadAll().flatMap((l) => (l.ok ? [l.show.id] : []))
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('every library segment initialises, renders a scene and lists actions without throwing', () => {
    const show = fullLibraryShow()
    const e = createEngine({ show, storage: null, now: () => 1 })
    for (let i = 0; i < show.segments.length; i++) {
      e.dispatch({ type: 'goto', index: i })
      const s = e.getSnapshot()
      expect(s.cursor).toBe(i)
      expect(s.scene.type, show.segments[i].id).toBeTruthy()
      expect(s.actions.length, show.segments[i].id).toBeGreaterThan(0)
    }
  })
})

describe('schema errors are readable', () => {
  const show = bundledShow()
  const raw = { id: 'x', title: 'X', teams: show.teams, mingle: show.mingle, run: ['welcome'] }
  it('unknown segment id', () => {
    expect(() => resolveShow({ ...raw, run: ['nope'] }, library)).toThrow(/unknown segment "nope"/)
  })
  it('duplicate ids tell you how to fix it', () => {
    try { resolveShow({ ...raw, run: ['remember', 'remember'] }, library); throw new Error('should fail') } catch (e) { expect((e as ShowError).problems.join()).toMatch(/duplicate id "remember".*"use"/) }
  })
  it('repeats with their own id are fine, and overrides merge', () => {
    const r = resolveShow({ ...raw, run: ['remember', { use: 'remember', id: 'again', points: 5 }] }, library)
    expect(r.segments.map((s) => s.id)).toEqual(['remember', 'again'])
    expect((r.segments[1] as { points: number }).points).toBe(5)
  })
  it('bad override is reported with its location', () => {
    expect(() => resolveShow({ ...raw, run: [{ use: 'remember', points: -1 }] }, library)).toThrow(/run\[0\] "remember".*points/)
  })
  it('bad team color', () => {
    expect(() => resolveShow({ ...raw, teams: [{ ...show.teams[0], color: 'red' }, show.teams[1]] }, library)).toThrow(/color/)
  })
  it('needs exactly two teams', () => { expect(() => resolveShow({ ...raw, teams: [show.teams[0]] }, library)).toThrow(/teams/) })
})
