import { describe, expect, it } from 'vitest'
import { computePoints, parseEntries } from './games/contest'
import type { Ctx } from './types'

const teams = [{ id: 'reindeer', name: 'Reindeer', emoji: '🦌', color: '#d1414b' }, { id: 'snow-leopards', name: 'Snow Leopards', emoji: '❄️', color: '#3b82d6' }]
const c = (roster: Ctx['roster'] = []): Ctx => ({ now: 0, rand: 0, teams, scores: {}, stars: {}, log: [], roster, recent: [], mingle: [] })
const solo = { format: 'solo' as const, defaultSideSize: 4 }

describe('parseEntries', () => {
  it('a number makes that many players, alternating teams', () => {
    const e = parseEntries('5', solo, c())
    expect(e.map((x) => x.team)).toEqual(['reindeer', 'snow-leopards', 'reindeer', 'snow-leopards', 'reindeer'])
    expect(e[0].name).toBe('Player 1')
  })
  it('names with optional team letters', () => {
    const e = parseEntries('Ava:R, Ben:s, Cal', solo, c())
    expect(e.map((x) => [x.name, x.team])).toEqual([['Ava', 'reindeer'], ['Ben', 'snow-leopards'], ['Cal', 'reindeer']])
  })
  it('team names, ids and any word of the name resolve', () => {
    const e = parseEntries('A:leopards, B:Snow Leopards, C:snow-leopards, D:reindeer', solo, c())
    expect(e.map((x) => x.team)).toEqual(['snow-leopards', 'snow-leopards', 'snow-leopards', 'reindeer'])
  })
  it('roster supplies the team when none is typed', () => {
    const e = parseEntries('Zed, Amy', solo, c([{ name: 'Zed Chen', team: 'snow-leopards' }]))
    expect(e[0].team).toBe('snow-leopards')
  })
  it('pairs: "&" / "+" / "and" make two members; size is always 2', () => {
    const e = parseEntries('Ana & Ben:R, Cy + Di:L, Ed and Flo', { format: 'pair', defaultSideSize: 4 }, c())
    expect(e.map((x) => x.members)).toEqual([['Ana', 'Ben'], ['Cy', 'Di'], ['Ed', 'Flo']])
    expect(e.every((x) => x.size === 2)).toBe(true)
  })
  it('team format ignores names and sets people per side', () => {
    const e = parseEntries('6', { format: 'team', defaultSideSize: 4 }, c())
    expect(e.map((x) => [x.team, x.size])).toEqual([['reindeer', 6], ['snow-leopards', 6]])
    expect(parseEntries('', { format: 'team', defaultSideSize: 4 }, c())[0].size).toBe(4)
  })
  it('clamps silly input and never throws', () => {
    expect(parseEntries('9999', solo, c()).length).toBe(24)
    expect(parseEntries('1', solo, c()).length).toBe(2)
    expect(() => parseEntries(':::, ,,,;;\n💥', solo, c())).not.toThrow()
    expect(parseEntries('', solo, c())).toEqual([])
  })
})

describe('computePoints', () => {
  it('last: everyone but the last scores', () => { expect(computePoints(4, [2], { mode: 'last', others: 1 })).toEqual([1, 1, 0, 1]) })
  it('ranks: places get their points in pick order, the rest 0', () => { expect(computePoints(5, [3, 0], { mode: 'ranks', ranks: [2, 1] })).toEqual([1, 0, 0, 2, 0]) })
  it('ignores out-of-range picks', () => { expect(computePoints(2, [9], { mode: 'ranks', ranks: [2] })).toEqual([0, 0]) })
})
