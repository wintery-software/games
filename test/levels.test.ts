import { describe, expect, test } from 'vitest'
import { LEVELS } from '../src/shared/levels'
import { match, type Side } from './arena'
import { json, record } from './benchmark'

// `npm test` (and CI): each computer level beats the one below it, over a short seeded match.
// `npm run benchmark`: every level against every other, GAMES games each (24 unless set), as a table
// and a matrix of win rates, both kept in benchmark/.
const benchmark = !!process.env.BENCHMARK

/** Games in each match of `npm test`. */
const CHECK = 12

describe.skipIf(benchmark)('each level beats the one below it', () => {
  // The lower level, the higher, and the least the higher must win of CHECK games.
  const ladder = [
    ['easy', 'normal', 9],
    ['normal', 'insane', 7],
    ['insane', 'unbeatable', 10],
  ] as const
  for (const [low, high, least] of ladder) {
    test(`${high} wins ${least} or more of ${CHECK} games against ${low}`, () => {
      const [, top] = match(low, high, CHECK)
      expect(top.wins).toBeGreaterThanOrEqual(least)
    }, 0)
  }
})

test.runIf(benchmark)('every level against every other', () => {
  const games = Number(process.env.GAMES ?? 24)
  const pct = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`
  const row = (s: Side) => `${s.level.padEnd(10)} ${String(s.wins).padStart(3)}   kept ${pct(s.kept, s.shots).padStart(4)}   fouls ${pct(s.fouls, s.shots).padStart(3)}   think ${String(Math.round(s.ms / Math.max(1, s.shots))).padStart(4)} ms`
  const matches: [Side, Side][] = []
  // wins[i][j]: the games level i won against level j.
  const wins = LEVELS.map(() => LEVELS.map(() => 0))
  const lines: string[] = []
  for (let i = 0; i < LEVELS.length; i++) {
    for (let j = i + 1; j < LEVELS.length; j++) {
      const sides = match(LEVELS[i], LEVELS[j], games)
      matches.push(sides)
      wins[i][j] = sides[0].wins
      wins[j][i] = sides[1].wins
      lines.push(`${row(sides[0])}\n${row(sides[1])}\n`)
    }
  }
  const all = wins.map((w) => w.reduce((a, b) => a + b, 0))
  const against = games * (LEVELS.length - 1)
  const cell = (i: number, j: number) => (i === j ? '—' : pct(wins[i][j], games))

  lines.push('Win rate of each row against each column:')
  lines.push(['', ...LEVELS, 'all'].map((s) => s.padStart(12)).join(''))
  LEVELS.forEach((level, i) => lines.push([level, ...LEVELS.map((_, j) => cell(i, j)), pct(all[i], against)].map((s) => s.padStart(12)).join('')))
  console.log(lines.join('\n'))

  record('levels.json', json({ games, levels: LEVELS, wins, matches }))
  record('win-rates.md', [
    '# Win rates',
    '',
    `Written by \`npm run benchmark\`. Each level against each other over ${games} games, the two taking turns to break; a game stops at 300 shots with no winner. Each cell is the share of the games the row won against the column.`,
    '',
    `| | ${LEVELS.join(' | ')} | All |`,
    `|---|${LEVELS.map(() => '---:').join('|')}|---:|`,
    ...LEVELS.map((level, i) => `| **${level}** | ${LEVELS.map((_, j) => cell(i, j)).join(' | ')} | ${pct(all[i], against)} |`),
  ].join('\n'))
}, 0)
