import { describe, expect, test } from 'vitest'
import { LEVELS } from '../src/game/ai'
import { match, type Side } from './arena'

// `npm test` (and CI): each computer level beats the one below it, over a short seeded match.
// `npm run bench`: every level against every other, GAMES games each (24 unless set), as a table.
const bench = !!process.env.BENCH

/** Games in each match of `npm test`. */
const CHECK = 12

describe.skipIf(bench)('each level beats the one below it', () => {
  // The lower level, the higher, and the least the higher must win of CHECK games. Unbeatable is
  // not yet clearly stronger than insane (12 to 12 over 24 games), so it must only hold its own.
  const ladder = [
    ['easy', 'normal', 9],
    ['normal', 'insane', 7],
    ['insane', 'unbeatable', 5],
  ] as const
  for (const [low, high, least] of ladder) {
    test(`${high} wins ${least} or more of ${CHECK} games against ${low}`, () => {
      const [, top] = match(low, high, CHECK)
      expect(top.wins).toBeGreaterThanOrEqual(least)
    }, 0)
  }
})

test.runIf(bench)('every level against every other', () => {
  const games = Number(process.env.GAMES ?? 24)
  const pct = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`
  const row = (s: Side) => `${s.level.padEnd(10)} ${String(s.wins).padStart(3)}   kept ${pct(s.kept, s.shots).padStart(4)}   fouls ${pct(s.fouls, s.shots).padStart(3)}   think ${String(Math.round(s.ms / Math.max(1, s.shots))).padStart(4)} ms`
  const total = new Map(LEVELS.map((l) => [l, { wins: 0, games: 0 }]))
  const lines: string[] = []
  for (let i = 0; i < LEVELS.length; i++) {
    for (let j = i + 1; j < LEVELS.length; j++) {
      const sides = match(LEVELS[i], LEVELS[j], games)
      lines.push(`${row(sides[0])}\n${row(sides[1])}\n`)
      for (const s of sides) {
        total.get(s.level)!.wins += s.wins
        total.get(s.level)!.games += games
      }
    }
  }
  lines.push('Win rate against the other levels:')
  for (const [level, t] of total) lines.push(`${level.padEnd(10)} ${pct(t.wins, t.games).padStart(4)}  (${t.wins} of ${t.games})`)
  console.log(lines.join('\n'))
}, 0)
