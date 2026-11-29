import { describe, expect, it } from 'vitest'
import { parseEntries } from './games/contest'
import type { Ctx } from './types'

const R = 'reindeer', L = 'snow-leopards'
const teams = [{ id: R, name: 'Reindeer', emoji: '🦌', color: '#d1414b' }, { id: L, name: 'Snow Leopards', emoji: '❄️', color: '#3b82d6' }]
const c = (extra: Partial<Ctx> = {}): Ctx => ({ now: 0, rand: 0, teams, scores: {}, stars: {}, log: [], roster: [], recent: [], mingle: [], families: [{ name: 'Miller', team: R, emoji: '🎅' }, { name: 'Harper', team: L, emoji: '🤶' }], people: [{ name: 'Ava Miller', family: 'Miller' }, { name: 'Walt', family: 'Harper' }], turns: {}, clips: {}, segId: 'x', ...extra })
const solo = { format: 'solo' as const }

describe('parseEntries (names are optional; team comes from the family roster)', () => {
  it('looks the team up from the person’s family (first name is enough)', () => {
    expect(parseEntries('Ava, Walt', solo, c()).map((e) => [e.name, e.team])).toEqual([['Ava', R], ['Walt', L]])
  })
  it('a typed team overrides; unknown people alternate teams', () => {
    expect(parseEntries('Ava:leopards, Zed, Yan', solo, c()).map((e) => e.team)).toEqual([L, L, R])
  })
  it('pairs split into members', () => {
    expect(parseEntries('Ana & Ben:R, Cy + Di:L', { format: 'pair' }, c()).map((e) => e.members)).toEqual([['Ana', 'Ben'], ['Cy', 'Di']])
  })
  it('team games are always the two teams', () => {
    expect(parseEntries('whatever', { format: 'team' }, c()).map((e) => e.team)).toEqual([R, L])
  })
  it('never throws on junk and ignores bare numbers', () => {
    expect(() => parseEntries(':::, ,,,;;\n💥', solo, c())).not.toThrow()
    expect(parseEntries('6', solo, c())).toEqual([])
    expect(parseEntries('', solo, c())).toEqual([])
  })
})
