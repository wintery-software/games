import { describe, expect, test } from 'vitest'

import { fewestPlays, playAt, type DdzLevel } from '../src/cards/ddzAi'
import { playBot } from '../src/cards/ddzBot'
import { seeded, type Card, type Rank } from '../src/cards/deck'
import { Table, value } from '../src/cards/doudizhu'

/** Cards by their names: 3–10, J, Q, K, A, 2, and the jokers as w (小王) and W (大王). */
function hand(names: string): Card[] {
  const rank: Record<string, Rank> = { J: 11, Q: 12, K: 13, A: 1, w: 14, W: 15 }
  return names
    .split(' ')
    .filter(Boolean)
    .map((n, i) => ({ rank: (rank[n] ?? Number(n)) as Rank, suit: (['s', 'h', 'c', 'd'] as const)[i % 4], id: i }))
}
const plays = (names: string) => {
  const c = new Array<number>(18).fill(0)
  for (const x of hand(names)) c[value(x)]++
  return fewestPlays(c)
}

describe('the fewest plays a hand needs', () => {
  test('a straight, a trio with one, a chain of pairs, a plane with wings: one each', () => {
    expect(plays('3 4 5 6 7')).toBe(1)
    expect(plays('3 3 3 4')).toBe(1)
    expect(plays('5 5 6 6 7 7')).toBe(1)
    expect(plays('8 8 8 9 9 9 3 K')).toBe(1)
  })
  test('the runs taken out the best way', () => {
    // 3–7 and a trio of 9s with the J: two plays.
    expect(plays('3 4 5 6 7 9 9 9 J')).toBe(2)
    // The rocket and a bomb: one each.
    expect(plays('w W 4 4 4 4')).toBe(2)
  })
})

/** Deals played out with the bidding by the plain robot, `a` in one side's seats and `b` in the other's, each deal both ways round: how often `a`'s side wins. */
function match(a: DdzLevel, b: DdzLevel, deals: number) {
  let wins = 0
  for (let d = 0; d < deals; d++) {
    const base = new Table({ rnd: seeded(500 + d) })
    base.deal()
    while (base.phase === 'bid') playBot(base, base.turn)
    for (const aLandlord of [true, false]) {
      const t = new Table({ rnd: seeded(d) }, base.state())
      const rnd = seeded(d * 7 + 1)
      for (let moves = 0; t.phase === 'play'; moves++) {
        const s = t.turn
        expect(playAt(t, s, (s === t.landlord) === aLandlord ? a : b, rnd)).toBe(true)
        expect(moves).toBeLessThan(400)
      }
      if (t.result!.landlordWins === aLandlord) wins++
    }
  }
  return wins / (deals * 2)
}

describe('the robots’ levels', () => {
  test('every level plays whole deals, every move allowed', () => {
    for (const level of ['easy', 'normal', 'insane'] as const) {
      for (let g = 0; g < 40; g++) {
        const t = new Table({ rnd: seeded(900 + g) })
        t.deal()
        const rnd = seeded(g)
        for (let moves = 0; t.phase !== 'done'; moves++) {
          expect(playAt(t, t.turn, level, rnd)).toBe(true)
          expect(moves).toBeLessThan(400)
        }
      }
    }
  })
  test('the search plays whole deals too', () => {
    for (let g = 0; g < 2; g++) {
      const t = new Table({ rnd: seeded(70 + g) })
      t.deal()
      const rnd = seeded(g)
      for (let moves = 0; t.phase !== 'done'; moves++) {
        expect(playAt(t, t.turn, t.turn === 0 ? 'unbeatable' : 'normal', rnd)).toBe(true)
        expect(moves).toBeLessThan(400)
      }
    }
  }, 60_000)
  test('each level beats the one below it', () => {
    expect(match('normal', 'easy', 100)).toBeGreaterThan(0.85)
    expect(match('insane', 'normal', 300)).toBeGreaterThan(0.53)
  }, 60_000)
})
