// The computer against the computer with no screen: the game's own brain, physics and rules, shot
// by shot, as a game plays them.
import { plan } from '../src/billiards/ai'
import type { Level } from '../src/shared/levels'
import { simulate } from '../src/billiards/physics'
import { position, withRandom, type PositionKind } from '../src/billiards/position'
import { mulberry32 } from '../src/shared/random'
import { apply, judge, newBalls, newRules, type Player } from '../src/billiards/rules'

/** One side of a match: its level, its shots after the break, those that kept the table, its fouls, its wins, and its thinking time (ms). */
export type Side = { level: Level; shots: number; kept: number; fouls: number; wins: number; ms: number }

/**
 * Plays `games` games of level a against level b, the two taking turns to break. A game stops at
 * 300 shots with no winner. Math.random is seeded for the match, so a match plays the same on every
 * run while the code stays the same.
 */
export function match(a: Level, b: Level, games: number, seed = 1): [Side, Side] {
  const sides: [Side, Side] = [
    { level: a, shots: 0, kept: 0, fouls: 0, wins: 0, ms: 0 },
    { level: b, shots: 0, kept: 0, fouls: 0, wins: 0, ms: 0 },
  ]
  withRandom(mulberry32(seed), () => {
    for (let g = 0; g < games; g++) {
      let balls = newBalls()
      let rules = newRules((g % 2) as Player)
      for (let i = 0; i < 300 && rules.winner === null; i++) {
        const side = sides[rules.turn]
        const t0 = performance.now()
        const p = plan(rules, balls, side.level)
        const ms = performance.now() - t0
        if (p.place) {
          const cue = balls.find((x) => x.n === 0)!
          cue.x = p.place.x
          cue.y = p.place.y
          cue.on = true
        }
        const sim = simulate(balls, p.angle, p.power, p.spin)
        const v = judge(rules, balls, sim.ev)
        if (!rules.breaking) {
          side.shots++
          side.ms += ms
          if (v.keep) side.kept++
          if (v.foul) side.fouls++
        }
        balls = sim.balls
        rules = apply(rules, balls, v)
      }
      if (rules.winner !== null) sides[rules.winner].wins++
    }
  })
  return sides
}

/**
 * What one level did from each of these positions, playing on till it gave up the table: its first
 * shots that kept the table, all its shots that kept it (a run), its fouls, and the racks it won.
 */
export type Exam = { level: Level; positions: number; firstKept: number; run: number; fouls: number; won: number; shots: number; ms: number }

/** Shots one visit to the table may take, at most. */
const VISIT = 16

/**
 * Each position, played by this level till it gives up the table (or wins). The computer's hand is
 * seeded by the position, so an exam comes out the same on every run.
 */
export function exam(level: Level, seeds: number[], kind: PositionKind): Exam {
  const out: Exam = { level, positions: 0, firstKept: 0, run: 0, fouls: 0, won: 0, shots: 0, ms: 0 }
  for (const seed of seeds) {
    let { balls, rules } = position(seed, kind)
    const me = rules.turn
    out.positions++
    withRandom(mulberry32(seed ^ 0x9e3779b9), () => {
      for (let i = 0; i < VISIT && rules.turn === me && rules.winner === null; i++) {
        const t0 = performance.now()
        const p = plan(rules, balls, level)
        out.ms += performance.now() - t0
        out.shots++
        if (p.place) {
          const cue = balls.find((x) => x.n === 0)!
          cue.x = p.place.x
          cue.y = p.place.y
          cue.on = true
        }
        const sim = simulate(balls, p.angle, p.power, p.spin)
        const v = judge(rules, balls, sim.ev)
        if (v.keep) {
          out.run++
          if (i === 0) out.firstKept++
        }
        if (v.foul) out.fouls++
        balls = sim.balls
        rules = apply(rules, balls, v)
      }
      if (rules.winner === me) out.won++
    })
  }
  return out
}
