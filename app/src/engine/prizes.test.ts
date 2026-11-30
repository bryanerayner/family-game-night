import { describe, expect, it } from 'vitest'
import { envelopeList, moneyTies, planPrizes, revealOrder, type FamilyStat } from './prizes'

const PRIZES = [{ amount: 50, count: 1 }, { amount: 25, count: 3 }, { amount: 10, count: 5 }]
const fam = (name: string, points: number, trivia = 0, memory = 0, team = 0): FamilyStat => ({ name, points, trivia, memory, team })
const five = [fam('Miller', 22, 8, 3, 11), fam('Harper', 18, 6, 0, 12), fam('Nguyen', 18, 7, 0, 11), fam('Garcia', 16, 4, 0, 12), fam('Patel', 9, 3, 0, 6)]
const total = (a: { amount: number }[]) => a.reduce((n, x) => n + x.amount, 0)

describe('prize plan', () => {
  for (const strategy of ['everyone', 'podium', 'spotlight', 'lucky'] as const) {
    it(`${strategy}: hands out every card exactly once and every family gets something`, () => {
      for (const fams of [five, five.slice(0, 3), [...five, fam('Okonkwo', 15), fam('Lee', 2), fam('Diaz', 0), fam('Kim', 1), fam('Shaw', 3)]]) {
        const plan = planPrizes(fams, PRIZES, strategy)
        expect(plan.length).toBe(9)
        expect(total(plan)).toBe(50 + 75 + 50)
        const got = new Set(plan.map((a) => a.family).filter(Boolean))
        if (fams.length <= 9) for (const f of fams) expect(got.has(f.name), `${strategy}: ${f.name} gets a card`).toBe(true)
        else expect(got.size, `${strategy}: 9 different families`).toBe(9)
      }
    })
  }
  it('everyone: $50 to the top family, $25s to the next three, last place gets "Never Give Up"', () => {
    const plan = planPrizes(five, PRIZES, 'everyone')
    expect(plan.find((a) => a.amount === 50)!.family).toBe('Miller')
    // Harper & Nguyen tie on 18: Nguyen has more trivia + memory, so ranks ahead (the stated tiebreak)
    expect(plan.filter((a) => a.amount === 25).map((a) => a.family)).toEqual(['Nguyen', 'Harper', 'Garcia'])
    expect(plan.find((a) => a.family === 'Nguyen')!.reason).toMatch(/tiebreak/)
    expect(plan.find((a) => a.family === 'Patel')).toMatchObject({ amount: 10, title: 'Never Give Up' })
    expect(plan.filter((a) => a.hostPick).length).toBeGreaterThan(0)
  })
  it('dead-even families at a money line must be settled; titles never split a tie', () => {
    const even = [fam('Harper', 22, 5, 0, 17), fam('Nguyen', 22, 5, 0, 17), fam('Miller', 21, 3, 0, 18), fam('Okafor', 21, 3, 0, 18), fam('Patel', 9, 3, 0, 6)]
    expect(moneyTies(even, PRIZES, 'everyone').map((t) => t.names)).toEqual([['Harper', 'Nguyen']]) // $50 vs $25
    const plan = planPrizes(even, PRIZES, 'everyone')
    // Miller & Okafor both get $25: same card, same title
    expect(plan.filter((a) => a.place && (a.family === 'Miller' || a.family === 'Okafor')).map((a) => a.title)).toEqual(['Tied for 3rd', 'Tied for 3rd'])
    // host settles with a sudden-death question
    expect(moneyTies(even, PRIZES, 'everyone', ['Nguyen'])).toEqual([])
    const settled = planPrizes(even, PRIZES, 'everyone', ['Nguyen'])
    expect(settled.find((a) => a.amount === 50)).toMatchObject({ family: 'Nguyen', reason: expect.stringMatching(/sudden death/) })
  })
  it('a five-way dead heat: the host only ever asks "who won?" until every card is settled', () => {
    const five0 = ['A', 'B', 'C', 'D', 'E'].map((n) => fam(n, 0))
    const order: string[] = []
    for (let q = 0; q < 10; q++) { const t = moneyTies(five0, PRIZES, 'everyone', order)[0]; if (!t) break; expect(t.ask).toBe('win'); order.push(t.names[0]) }
    expect(moneyTies(five0, PRIZES, 'everyone', order)).toEqual([])
    const plan = planPrizes(five0, PRIZES, 'everyone', order)
    expect(plan.find((a) => a.amount === 50)!.family).toBe(order[0])
    expect(plan.filter((a) => a.place).every((a) => !a.title.startsWith('Tied'))).toBe(true)
  })
  it('families still level after a sudden death share a "Tied for" title', () => {
    const fams = [fam('Harper', 21, 3, 0, 18), fam('Miller', 21, 3, 0, 18), fam('Okafor', 21, 3, 0, 18), fam('Patel', 9, 3, 0, 6), fam('Garcia', 8, 2, 0, 6)]
    expect(moneyTies(fams, PRIZES, 'everyone')[0].names).toEqual(['Harper', 'Miller', 'Okafor']) // $50 vs $25
    expect(moneyTies(fams, PRIZES, 'everyone', ['Harper'])).toEqual([]) // Miller & Okafor both get $25
    const plan = planPrizes(fams, PRIZES, 'everyone', ['Harper'])
    expect(plan.find((a) => a.amount === 50)).toMatchObject({ family: 'Harper', reason: expect.stringMatching(/sudden death/) })
    expect(plan.filter((a) => a.place && (a.family === 'Miller' || a.family === 'Okafor')).map((a) => a.title)).toEqual(['Tied for 2nd', 'Tied for 2nd'])
  })
  it('leftover $10s skip the $50 family', () => {
    const fams = [fam('Garcia', 30, 10, 5, 15), fam('Nguyen', 25, 5, 2, 18), fam('Harper', 20, 3, 0, 17), fam('Miller', 19, 2, 0, 17), fam('Okafor', 18, 1, 0, 17)]
    expect(planPrizes(fams, PRIZES, 'everyone').filter((a) => a.family === 'Garcia').length).toBe(1)
  })
  it('spotlight: $25s go to category champions', () => {
    const plan = planPrizes(five, PRIZES, 'spotlight')
    const t = Object.fromEntries(plan.filter((a) => a.amount === 25).map((a) => [a.title, a.family]))
    expect(t['Memory Masters']).toBe('Miller')
    expect(t['Quiz Whizzes']).toBe('Nguyen') // Miller (the true Trivia Titan) already has the $50: the runner-up gets the $25 under an honest title
  })
  it('deterministic, and reveal goes smallest to biggest', () => {
    expect(planPrizes(five, PRIZES)).toEqual(planPrizes(five, PRIZES))
    const r = revealOrder(planPrizes(five, PRIZES)).map((a) => a.amount)
    expect(r[r.length - 1]).toBe(50); expect(r[0]).toBe(10)
    expect(envelopeList(planPrizes(five, PRIZES))).toMatch(/^\$50: Miller/)
  })
  it('no families or no prizes never breaks', () => {
    expect(planPrizes([], PRIZES).length).toBe(9)
    expect(planPrizes(five, [])).toEqual([])
  })
})

describe('champion titles are earned', () => {
  it('“Trivia Titans” / “Memory Masters” / “Team Players” only go to a family that really led that stat', () => {
    const fams = [fam('A', 30, 10, 5, 15), fam('B', 25, 4, 9, 12), fam('C', 20, 9, 1, 10), fam('D', 12, 2, 0, 10), fam('E', 8, 3, 0, 5), fam('F', 6, 1, 2, 3), fam('G', 4, 0, 0, 4)]
    for (const strategy of ['everyone', 'podium', 'spotlight', 'lucky'] as const) {
      const plan = planPrizes(fams, PRIZES, strategy)
      for (const [title, key] of [['Trivia Titans', 'trivia'], ['Memory Masters', 'memory'], ['Team Players', 'team']] as const) {
        for (const a of plan.filter((x) => x.title === title)) {
          const f = fams.find((x) => x.name === a.family)!
          expect(f[key], `${strategy}: ${title} → ${a.family}`).toBe(Math.max(...fams.map((x) => x[key])))
        }
      }
    }
  })
})

describe('lucky draw', () => {
  it('top 3 by points, one $25 drawn from everyone else, same draw every time', () => {
    const plan = planPrizes(five, PRIZES, 'lucky')
    const placed = plan.filter((a) => a.place)
    expect(placed.map((a) => a.amount)).toEqual([50, 25, 25])
    expect(new Set(placed.map((a) => a.family))).toEqual(new Set(['Miller', 'Harper', 'Nguyen']))
    const lucky = plan.find((a) => a.lucky)!
    expect(['Garcia', 'Patel']).toContain(lucky.family)
    expect(lucky.amount).toBe(25)
    expect(planPrizes(five, PRIZES, 'lucky')).toEqual(plan)
  })
})
