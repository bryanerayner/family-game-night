/**
 * PRIZE PLAN: how the gift cards go out, by family, so everyone leaves happy.
 * Pure: same scores in -> same plan out (tested). Three strategies:
 *
 *  everyone (default)  $50 Family of the Night, $25s to 2nd-4th, then every family that
 *                      still has nothing gets a $10 named for what they did best, and any
 *                      cards left over become category / host's-choice awards.
 *  podium              straight rank order: biggest card to the top family, down the list.
 *  spotlight           $50 Family of the Night; $25s go to the Trivia, Memory and Team
 *                      leaders; $10s guarantee every other family something.
 *  lucky               $50 + two $25s to the top 3; the last $25 is a LUCKY DRAW among
 *                      everyone else (stable for a given scoreboard), then $10s for the rest.
 */
import type { LogEntry } from './types'

export type PrizeStrategy = 'everyone' | 'podium' | 'spotlight' | 'lucky'
export const STRATEGIES: { id: PrizeStrategy; name: string; blurb: string }[] = [
  { id: 'everyone', name: 'Everybody Wins', blurb: 'Top 4 by points, then every family gets something for what they did best' },
  { id: 'podium', name: 'Podium', blurb: 'Straight ranking: biggest cards to the highest scores' },
  { id: 'spotlight', name: 'Spotlight', blurb: '$25s go to the Trivia, Memory and Team champions' },
  { id: 'lucky', name: 'Lucky Draw', blurb: 'Top 3 by points, then one big card is a lucky draw among everyone else' },
]

export interface FamilyStat { name: string; points: number; trivia: number; memory: number; team: number; emoji?: string; team_id?: string }
export interface Award { amount: number; title: string; reason: string; family?: string; hostPick?: boolean; place?: number; /** won by the lucky draw, not by points */ lucky?: boolean }

export function familyStats(families: { name: string; emoji?: string; team?: string }[], log: LogEntry[]): FamilyStat[] {
  const m = new Map<string, FamilyStat>(families.map((f) => [f.name, { name: f.name, emoji: f.emoji, team_id: f.team, points: 0, trivia: 0, memory: 0, team: 0 }]))
  for (const l of log) {
    if (l.kind !== 'family') continue
    const s = m.get(l.family); if (!s) continue
    s.points += l.points
    if (l.reason === 'Remember Me') s.memory += l.points
    else if (/team win$/.test(l.reason)) s.team += l.points
    else if (/right answer$/.test(l.reason)) s.trivia += l.points
  }
  return [...m.values()]
}

/** The stated tiebreak: points a family earned ITSELF (trivia + Remember Me), not from team wins. */
export const earned = (f: FamilyStat) => f.trivia + f.memory
export const TIEBREAK_RULE = 'Tiebreak: points your family earned itself (trivia + Remember Me)'
const same = (a: FamilyStat, b: FamilyStat) => a.points === b.points && earned(a) === earned(b)

/**
 * Sudden-death results, in order. "Name" = won a sudden death (ranks ahead of its dead-even peers),
 * "!Name" = dropped (ranks behind them). Whichever needs fewer questions is asked.
 */
export type TieOrder = string[]
const settledAt = (order: TieOrder, n: string) => { const w = order.indexOf(n); if (w >= 0) return w; const d = order.indexOf(`!${n}`); return d >= 0 ? 1e6 + d : 1e5 }
export const isSettled = (order: TieOrder, n: string) => order.includes(n) || order.includes(`!${n}`)

/** Points desc, then the tiebreak, then the host's sudden-death results, then name (deterministic). */
export const rankFamilies = (s: FamilyStat[], order: TieOrder = []) =>
  [...s].sort((a, b) => b.points - a.points || earned(b) - earned(a) || settledAt(order, a.name) - settledAt(order, b.name) || a.name.localeCompare(b.name))

export interface Tie { names: string[]; ask: 'win' | 'drop'; high: number; low: number }
/**
 * Dead-even families (same points AND same tiebreak) that would get DIFFERENT cards.
 * The ceremony won't start until the host settles these: "who won?" when only one moves up,
 * "who drops to the lower card?" when only one moves down (fewest questions either way).
 */
export function moneyTies(stats: FamilyStat[], prizes: { amount: number; count: number }[], strategy: PrizeStrategy, order: TieOrder = []): Tie[] {
  const plan = planPrizes(stats, prizes, strategy, order)
  const ranked = rankFamilies(stats, order)
  // A placing card if they have one, else their guaranteed card (the $10 for what they did best).
  const placeAmt = (f: string) => plan.find((a) => a.family === f && a.place)?.amount ?? Math.max(0, ...plan.filter((a) => a.family === f && !a.lucky).map((a) => a.amount))
  const out: Tie[] = []
  for (const f of ranked) {
    if (out.some((g) => g.names.includes(f.name))) continue
    const open = ranked.filter((x) => same(x, f) && !isSettled(order, x.name))
    if (open.length < 2) continue
    const amts = open.map((x) => placeAmt(x.name))
    const high = Math.max(...amts), low = Math.min(...amts)
    if (high === low) continue
    const up = amts.filter((a) => a === high).length
    void up
    out.push({ names: open.map((x) => x.name), ask: 'win', high, low })
  }
  return out
}

const CATEGORIES: { key: 'trivia' | 'memory' | 'team'; title: string; /** honest title for a family that shone here but isn't the champion */ star: string; reason: (n: number) => string }[] = [
  { key: 'trivia', title: 'Trivia Titans', star: 'Quiz Whizzes', reason: (n) => `${n} trivia point${n === 1 ? '' : 's'}` },
  { key: 'memory', title: 'Memory Masters', star: 'Great Listeners', reason: (n) => `remembered ${n} fact${n === 1 ? '' : 's'} about other people` },
  { key: 'team', title: 'Team Players', star: 'Team Spirit', reason: (n) => `${n} point${n === 1 ? '' : 's'} from team wins` },
]
const HOST_PICKS = ['Good Sport', 'Crowd Favorite', 'Biggest Laugh', 'Loudest Cheer', 'Best Helper']
const nth = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`
const ordinal = (n: number) => ['Family of the Night', 'Second Place', 'Third Place', 'Fourth Place'][n] ?? `${n + 1}th Place`

/** Expand [{amount, count}] to a list, biggest first. */
export const expandPrizes = (prizes: { amount: number; count: number }[]) => prizes.flatMap((p) => Array<number>(p.count).fill(p.amount)).sort((a, b) => b - a)

export function planPrizes(stats: FamilyStat[], prizes: { amount: number; count: number }[], strategy: PrizeStrategy = 'everyone', order: TieOrder = []): Award[] {
  const cards = expandPrizes(prizes)
  const ranked = rankFamilies(stats, order)
  /** A placing card: title + reason that never contradict the scoreboard on a tie. */
  const placed = (f: FamilyStat, i: number, amount: number): Award => {
    const pts = ranked.filter((x) => x.points === f.points)
    const dead = pts.filter((x) => same(x, f))
    let title = ordinal(i), reason = `${f.points} points`
    if (pts.length > 1 && dead.length === 1) reason += ` · tiebreak: ${earned(f)} trivia + memory`
    else if (dead.length > 1 && order.includes(f.name)) reason += ' · won the sudden death!'
    else if (dead.length > 1) { const level = dead.filter((x) => !order.includes(x.name)); if (level.length > 1) title = `Tied for ${nth(ranked.indexOf(level[0]) + 1)}` }
    return { amount, title, reason, family: f.name, place: i + 1 }
  }
  const awards: Award[] = []
  const count = (f: string) => awards.filter((a) => a.family === f).length
  const takeBiggest = () => cards.shift()
  const takeSmallest = () => cards.pop()
  // A champion title ("Trivia Titans") only for the family that actually led that stat; otherwise an honest "star" title.
  const topOf = (key: 'trivia' | 'memory' | 'team') => Math.max(0, ...stats.map((x) => x[key]))
  const bestCategory = (f: FamilyStat) => {
    const c = [...CATEGORIES].sort((a, b) => f[b.key] - f[a.key])[0]
    if (f[c.key] <= 0) return { title: 'Never Give Up', reason: 'played every game with heart' }
    const champ = f[c.key] === topOf(c.key) && !awards.some((a) => a.title === c.title)
    return { title: champ ? c.title : c.star, reason: c.reason(f[c.key]) }
  }
  /** Leader of a stat, preferring families that haven't won anything yet (spreads the joy). */
  const leaderOf = (key: 'trivia' | 'memory' | 'team') => {
    const has = stats.filter((s) => s[key] > 0)
    const fresh = has.filter((s) => !count(s.name))
    return [...(fresh.length ? fresh : has)].sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))[0]
  }

  if (!cards.length) return []
  if (!ranked.length) return cards.map((amount, i) => ({ amount, title: HOST_PICKS[i % HOST_PICKS.length], reason: 'host’s choice', hostPick: true }))

  if (strategy === 'podium') {
    ranked.forEach((f, i) => { const amt = takeBiggest(); if (amt !== undefined) awards.push(placed(f, i, amt)) })
  } else if (strategy === 'spotlight') {
    const top = ranked[0]
    awards.push(placed(top, 0, takeBiggest()!))
    for (const c of CATEGORIES) {
      if (!cards.length) break
      const lead = leaderOf(c.key); if (!lead) continue
      // Only double up if enough cards remain for every family still empty-handed.
      const empty = stats.filter((x) => !count(x.name)).length
      if (count(lead.name) && cards.length - 1 < empty) continue
      awards.push({ amount: takeBiggest()!, title: lead[c.key] === topOf(c.key) ? c.title : c.star, reason: c.reason(lead[c.key]), family: lead.name })
    }
  } else if (strategy === 'lucky') {
    ranked.slice(0, 3).forEach((f, i) => { const amt = takeBiggest(); if (amt !== undefined) awards.push(placed(f, i, amt)) })
    const rest = ranked.slice(3)
    if (rest.length && cards.length) {
      // Stable "random": the same scoreboard always draws the same family (the plan must not change between reveals).
      const seed = [...rest].map((f) => `${f.name}:${f.points}`).sort().join('|')
      let h = 2166136261; for (let k = 0; k < seed.length; k++) { h ^= seed.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0 }
      const pick = rest[h % rest.length]
      awards.push({ amount: takeBiggest()!, title: '🍀 Lucky Draw', reason: 'drawn from every family outside the top 3', family: pick.name, lucky: true })
    }
  } else {
    // everyone: top 4 by rank
    ranked.slice(0, 4).forEach((f, i) => { const amt = takeBiggest(); if (amt !== undefined) awards.push(placed(f, i, amt)) })
  }

  // Everyone gets something: families without an award get the smallest cards left.
  for (const f of [...ranked].reverse()) {
    if (count(f.name) || !cards.length) continue
    const amt = takeSmallest()!
    const isLast = f === ranked[ranked.length - 1] && ranked.length > 1
    awards.push({ amount: amt, ...(isLast && f.points === Math.min(...ranked.map((r) => r.points)) ? { title: 'Never Give Up', reason: 'played every game with heart' } : bestCategory(f)), family: f.name })
  }
  // Leftover cards: category champions (spread out), then host's choice for individuals.
  for (const c of CATEGORIES) {
    if (!cards.length) break
    if (awards.some((a) => a.title === c.title)) continue
    // Spread the joy: only families with the fewest cards so far, and never the top family.
    const top = awards.find((a) => a.place === 1)?.family
    // The champion is whoever really led the stat (ties: fewest cards so far). Never a third card.
    const pool = stats.filter((s) => s[c.key] > 0 && s.name !== top)
    const best = Math.max(0, ...pool.map((s) => s[c.key]))
    const lead = pool.filter((s) => s[c.key] === best && count(s.name) < 2).sort((a, b) => count(a.name) - count(b.name) || a.name.localeCompare(b.name))[0]
    if (!lead) continue
    awards.push({ amount: takeSmallest()!, title: lead[c.key] === topOf(c.key) ? c.title : c.star, reason: c.reason(lead[c.key]), family: lead.name })
  }
  let h = 0
  while (cards.length) awards.push({ amount: takeSmallest()!, title: HOST_PICKS[h++ % HOST_PICKS.length], reason: 'host’s choice: pick a person', hostPick: true })
  return awards
}

/** Reveal order for the ceremony: smallest first, the $50 last. */
export const revealOrder = (a: Award[]) => [...a].map((x, i) => ({ x, i })).sort((p, q) => p.x.amount - q.x.amount || q.i - p.i).map((p) => p.x)

/** Host's envelope list, e.g. "$50 Miller · $25 Harper, Garcia · $10 Patel (Never Give Up)". */
export function envelopeList(a: Award[]): string {
  const by = new Map<number, string[]>()
  for (const x of a) by.set(x.amount, [...(by.get(x.amount) ?? []), x.family ? `${x.family} (${x.title})` : `${x.title}: host picks`])
  return [...by.entries()].sort((p, q) => q[0] - p[0]).map(([amt, who]) => `$${amt}: ${who.join(', ')}`).join('\n')
}

