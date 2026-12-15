import { describe, expect, test } from 'vitest'
import { LEVELS, type Level } from '../src/shared/levels'
import type { PositionKind } from '../src/billiards/position'
import { exam, type Exam } from './arena'
import { json, record } from './benchmark'

/** Positions in each exam. */
const EXAM = 40

// Each level plays the same positions till it gives up the table. A stronger level keeps the table
// for more shots in all: by these factors over the level below it.
const LADDER: [Level, Level, number][] = [
  ['easy', 'normal', 1.3],
  ['normal', 'insane', 1.3],
  ['insane', 'unbeatable', 1.3],
]

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

/**
 * The exam on one kind of position. `npm test`: each level runs the table further than the one
 * below it. `npm run benchmark`: a table of what each level did (POSITIONS positions, 40 unless set), kept in benchmark/.
 * One file a kind, so the kinds run side by side.
 */
export function examTests(kind: PositionKind) {
  const benchmark = !!process.env.BENCHMARK

  describe.skipIf(benchmark)(`each level runs the table further than the one below it, from ${kind} positions`, () => {
    test(`${EXAM} positions`, () => {
      const runs = new Map(LEVELS.map((l) => [l, exam(l, seeds(EXAM), kind).run]))
      for (const [low, high, factor] of LADDER) {
        expect(runs.get(high), `${high} against ${low}`).toBeGreaterThanOrEqual(runs.get(low)! * factor)
      }
    }, 0)
  })

  test.runIf(benchmark)(`every level on the same ${kind} positions`, () => {
    const n = Number(process.env.POSITIONS ?? EXAM)
    const row = (e: Exam) =>
      `${e.level.padEnd(10)} first shot kept ${String(e.firstKept).padStart(3)}   run ${String(e.run).padStart(4)}   won ${String(e.won).padStart(3)}   fouls ${String(e.fouls).padStart(3)}   think ${String(Math.round(e.ms / Math.max(1, e.shots))).padStart(4)} ms`
    const exams = LEVELS.map((level) => exam(level, seeds(n), kind))
    console.log([`${n} ${kind} positions:`, ...exams.map(row)].join('\n'))
    record(`exam-${kind}.json`, json({ positions: n, exams }))
  }, 0)
}
