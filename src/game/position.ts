// A table from a number: the same seed gives the same position on every run and every device. The
// tests play the computer levels on these; a player can type a seed to play one.
import { plan, type Plan } from './ai'
import { cloneBalls, freeSpot, simulate, type Ball } from './physics'
import { apply, judge, newBalls, newRules, type Group, type Player, type Rules } from './rules'
import { L, POCKETS, R, W } from './table'

/** One shot of a played position: the table it was played on, and how. */
export type ReplayShot = { from: { balls: Ball[]; rules: Rules }; plan: Plan }

/** The table, and for a `played` one the shots that led to it, from the rack on. */
export type Position = { balls: Ball[]; rules: Rules; replay?: ReplayShot[] }

/**
 * How the position is made. `played`: a break and a few shots by the easy computer, so it looks
 * like a real game part way through. `scattered`: the balls put anywhere on the table, so it can
 * also be an odd one (a cue ball on the cushion, a ball in the way).
 */
export type PositionKind = 'played' | 'scattered'

/** The largest seed (the seeds are whole numbers from 0 to this). */
export const MAX_SEED = 2 ** 32 - 1

/** The seed in a player's text, or null if it is not one: a whole number from 0 to MAX_SEED, in digits. */
export function parseSeed(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,10}$/.test(t)) return null
  const n = Number(t)
  return n <= MAX_SEED ? n : null
}

/** Random numbers that come out the same on every run for the same seed (mulberry32). */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Runs `f` with Math.random drawing from `random`, so that the computer's play in it is the same on every run. */
export function withRandom<T>(random: () => number, f: () => T): T {
  const was = Math.random
  Math.random = random
  try {
    return f()
  } finally {
    Math.random = was
  }
}

/** The position for this seed. The game is not over in it, and it is not a break. */
export function position(seed: number, kind: PositionKind = 'played'): Position {
  const random = seeded(seed)
  return kind === 'played' ? played(random) : scattered(random)
}

function played(random: () => number): Position {
  return withRandom(random, () => {
    let balls = newBalls()
    let rules = newRules(random() < 0.5 ? 0 : 1)
    const replay: ReplayShot[] = []
    // The break, then 2 to 11 shots; a shot that would end the game is not played.
    const shots = 3 + Math.floor(random() * 10)
    for (let i = 0; i < 40 && (i < shots || rules.breaking); i++) {
      const p = plan(rules, balls, 'easy')
      const table = balls.map((b) => ({ ...b }))
      if (p.place) {
        const cue = table.find((b) => b.n === 0)!
        cue.x = p.place.x
        cue.y = p.place.y
        cue.on = true
      }
      const sim = simulate(table, p.angle, p.power, p.spin)
      const v = judge(rules, table, sim.ev)
      const next = apply(rules, sim.balls, v)
      if (next.winner !== null) break
      replay.push({ from: { balls: cloneBalls(balls), rules }, plan: p })
      balls = sim.balls
      rules = next
    }
    return { balls, rules, replay }
  })
}

/** Clear of every pocket's hole, by this much more than a ball's radius (mm). */
const POCKET_CLEAR = 8

function scattered(random: () => number): Position {
  const pick = <T,>(list: T[], n: number) => {
    const left = [...list]
    const out: T[] = []
    while (out.length < n && left.length) out.push(left.splice(Math.floor(random() * left.length), 1)[0])
    return out
  }
  const turn: Player = random() < 0.5 ? 0 : 1
  // Mostly with the groups taken; else early in the rack, with most balls still on.
  const taken = random() < 0.8
  const least = taken ? 0 : 5
  const solids = pick([1, 2, 3, 4, 5, 6, 7], least + Math.floor(random() * (8 - least)))
  const stripes = pick([9, 10, 11, 12, 13, 14, 15], least + Math.floor(random() * (8 - least)))
  const on = new Set([0, 8, ...solids, ...stripes])

  const balls = newBalls().map((b) => ({ ...b, on: false, x: 0, y: 0 }))
  for (const n of [8, ...solids, ...stripes, 0]) {
    const b = balls.find((x) => x.n === n)!
    for (let tries = 0; tries < 500; tries++) {
      const x = R + 1 + random() * (L - 2 * R - 2)
      const y = R + 1 + random() * (W - 2 * R - 2)
      if (POCKETS.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + R + POCKET_CLEAR)) continue
      if (!freeSpot(balls, x, y, false, n)) continue
      b.x = x
      b.y = y
      b.on = true
      break
    }
  }
  for (const b of balls) if (!b.on && on.has(b.n)) throw new Error('no room for a ball')

  const first: Group = random() < 0.5 ? 'solid' : 'stripe'
  const groups: [Group | null, Group | null] = taken ? [first, first === 'solid' ? 'stripe' : 'solid'] : [null, null]
  const rules: Rules = { turn, groups, breaking: false, breaker: random() < 0.5 ? 0 : 1, ballInHand: random() < 0.2 ? 'any' : null, winner: null }
  return { balls, rules }
}
