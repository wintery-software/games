import { describe, expect, test } from 'vitest'

import { fewestPlays, playAt } from '../src/cards/doudizhu/ai'
import { LEVELS } from '../src/shared/levels'
import { type Card, type Rank } from '../src/cards/deck'
import { seeded } from '../src/shared/random'
import { Table, value } from '../src/cards/doudizhu/game'
import { json, record } from './benchmark'
import { match } from './doudizhuArena'

const benchmark = !!process.env.BENCHMARK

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
})

describe.skipIf(benchmark)('each level beats the one below it', () => {
  test('normal over easy, insane over normal', () => {
    const share = (r: ReturnType<typeof match>) => r.a / r.games
    expect(share(match('normal', 'easy', 100))).toBeGreaterThan(0.85)
    expect(share(match('insane', 'normal', 300))).toBeGreaterThan(0.54)
  }, 60_000)
})

// `npm run benchmark`: every level against every other, DEALS deals each (both ways round; 300 unless set, a third of
// that against the search, which takes a while), as a table of win rates kept in benchmark/.
test.runIf(benchmark)('every level against every other', () => {
  const deals = Number(process.env.DEALS ?? 300)
  const pct = (n: number, of: number) => `${((n / Math.max(1, of)) * 100).toFixed(1)}%`
  const wins = LEVELS.map(() => LEVELS.map(() => 0))
  const games = LEVELS.map(() => LEVELS.map(() => 0))
  const matches: unknown[] = []
  for (let i = 0; i < LEVELS.length; i++) {
    for (let j = i + 1; j < LEVELS.length; j++) {
      const [a, b] = [LEVELS[i], LEVELS[j]]
      const r = match(a, b, a === 'unbeatable' || b === 'unbeatable' ? Math.ceil(deals / 3) : deals)
      wins[i][j] = r.a
      wins[j][i] = r.b
      games[i][j] = games[j][i] = r.games
      matches.push({ levels: [a, b], ...r })
      console.log(`${b} against ${a}: ${pct(r.b, r.games)} of ${r.games} games`)
    }
  }
  const cell = (i: number, j: number) => (i === j ? '—' : pct(wins[i][j], games[i][j]))
  record('ddz-levels.json', json({ deals, levels: LEVELS, wins, games, matches }))
  record('ddz-win-rates.md', [
    '# Dou dizhu: win rates',
    '',
    `Written by \`npm run benchmark\`. Each level against each other over ${deals} deals (${Math.ceil(deals / 3)} against unbeatable, the search), each deal played twice: once with one level as the landlord and the other as both farmers, once the other way round; the bidding by the plain robot, so both get the same hands. Each cell is the share of the games the row's side won against the column's.`,
    '',
    `| | ${LEVELS.join(' | ')} |`,
    `|---|${LEVELS.map(() => '---:').join('|')}|`,
    ...LEVELS.map((level, i) => `| **${level}** | ${LEVELS.map((_, j) => cell(i, j)).join(' | ')} |`),
  ].join('\n'))
}, 0)
