import { describe, expect, it } from 'vitest'
import { envelopeList, moneyTies, planPrizes, revealOrder, type FamilyStat } from './prizes'

const PRIZES = [{ amount: 50, count: 1 }, { amount: 25, count: 3 }, { amount: 10, count: 5 }]
const fam = (name: string, points: number, trivia = 0, memory = 0, team = 0): FamilyStat => ({ name, points, trivia, memory, team })
const five = [fam('Miller', 22, 8, 3, 11), fam('Harper', 18, 6, 0, 12), fam('Nguyen', 18, 7, 0, 11), fam('Garcia', 16, 4, 0, 12), fam('Patel', 9, 3, 0, 6)]
const total = (a: { amount: number }[]) => a.reduce((n, x) => n + x.amount, 0)

describe('prize plan', () => {
  for (const strategy of ['everyone', 'podium', 'spotlight'] as const) {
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
  it('a five-way dead heat needs only two questions: who wins the $50, then who drops to $10', () => {
    const five0 = ['A', 'B', 'C', 'D', 'E'].map((n) => fam(n, 0))
    const t1 = moneyTies(five0, PRIZES, 'everyone')
    expect(t1[0]).toMatchObject({ ask: 'win', high: 50 })
    const t2 = moneyTies(five0, PRIZES, 'everyone', ['C'])
    expect(t2[0]).toMatchObject({ ask: 'drop', low: 10, names: ['A', 'B', 'D', 'E'] })
    expect(moneyTies(five0, PRIZES, 'everyone', ['C', '!E'])).toEqual([])
    const plan = planPrizes(five0, PRIZES, 'everyone', ['C', '!E'])
    expect(plan.find((a) => a.amount === 50)!.family).toBe('C')
    expect(plan.find((a) => a.family === 'E')!.amount).toBe(10)
  })
  it('spotlight: $25s go to category champions', () => {
    const plan = planPrizes(five, PRIZES, 'spotlight')
    const t = Object.fromEntries(plan.filter((a) => a.amount === 25).map((a) => [a.title, a.family]))
    expect(t['Memory Masters']).toBe('Miller')
    expect(t['Trivia Titans']).toBe('Nguyen') // Miller already has the $50, so the next trivia leader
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
