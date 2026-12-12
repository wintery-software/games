// The computer: finds pots by geometry, then plays each one out on a copy of the table and keeps
// the best result. How hard it looks, and how well its hand carries out what it chose, is its level.

import { cloneBalls, freeSpot, simulate, type Ball, type Spin } from './physics'
import { apply, groupBalls, judge, targets, type Rules } from './rules'
import { D, HEAD_X, L, POCKETS, R, W } from './table'

/** `hard`: how hard the chosen shot is, 0 to 1 (the game lets the computer look a hard one over longer). */
export type Plan = { angle: number; power: number; spin: Spin; place?: { x: number; y: number }; hard?: number }

type Line = { score: number; angle: number; target: number }

export type Level = 'easy' | 'normal' | 'insane' | 'unbeatable'

export const LEVELS: Level[] = ['easy', 'normal', 'insane', 'unbeatable']

/** As Warcraft III names its computer players, and one more past its hardest. */
export const LEVEL_NAME: Record<Level, string> = { easy: '简单的', normal: '中等难度的', insane: '令人发狂的', unbeatable: '无法战胜的' }

type Brain = {
  /** Pots played out, best first by geometry. */
  lines: number
  /** Spots tried with the cue ball in hand. */
  spots: number
  powers: number[]
  spins: Spin[]
  /** Weight on the table left behind, for itself or for the other player. 0: it only thinks of the pot. */
  leave: number
  /** With no pot worth playing it looks for a safe shot; else it just hits a ball it may hit. */
  safety: boolean
  /** The best few shots are played again this far off line, each way; the one that holds up best is taken. */
  check: number
  /**
   * How many of its best shots it plays one shot further: from where the balls stop, it looks for
   * its next shot, and the shot is worth what that next one is. 0: the table left is judged by its
   * lines alone.
   */
  ahead: number
  /** Breaks played out to choose one from, at each of five spots. 0: it breaks straight at the head ball. */
  breaks: number
  /** With no straight pot, shots fanned out over each ball it may hit. 0: none. */
  spray: number
  /** Errors of the hand: aim in radians, power as a fraction. */
  aim: number
  power: number
}

const CENTRE: Spin = { x: 0, y: 0 }
const FOLLOW: Spin = { x: 0, y: 0.55 }
const DRAW: Spin = { x: 0, y: -0.55 }

const BRAINS: Record<Level, Brain> = {
  easy: { lines: 2, spots: 2, powers: [0.32, 0.46], spins: [CENTRE], leave: 0, safety: false, check: 0, ahead: 0, breaks: 0, spray: 0, aim: 0.02, power: 0.14 },
  normal: { lines: 5, spots: 4, powers: [0.2, 0.3, 0.42, 0.58], spins: [CENTRE, FOLLOW, DRAW], leave: 1, safety: true, check: 0, ahead: 0, breaks: 0, spray: 0, aim: 0.006, power: 0.04 },
  insane: {
    lines: 6,
    spots: 5,
    powers: [0.16, 0.23, 0.31, 0.4, 0.52, 0.68],
    spins: [CENTRE, FOLLOW, DRAW, { x: 0, y: -0.85 }],
    leave: 1.4,
    safety: true,
    check: 0.004,
    ahead: 0,
    breaks: 0,
    spray: 0,
    aim: 0.0012,
    power: 0.015,
  },
  // Past Warcraft III's levels: it chooses its break, plans its next shot, fans out over the table
  // when no straight pot is left, and its hand never misses the line it chose.
  unbeatable: {
    lines: 8,
    spots: 6,
    powers: [0.14, 0.2, 0.27, 0.35, 0.44, 0.55, 0.7],
    spins: [CENTRE, FOLLOW, DRAW, { x: 0, y: -0.85 }],
    leave: 1.7,
    safety: true,
    check: 0,
    ahead: 5,
    breaks: 5,
    spray: 25,
    aim: 0,
    power: 0,
  },
}

/** The search for the shot after this one (see Brain.ahead): quick, and with no further look. */
const NEXT: Brain = { lines: 3, spots: 0, powers: [0.22, 0.36, 0.52], spins: [CENTRE, FOLLOW, DRAW], leave: 1, safety: false, check: 0, ahead: 0, breaks: 0, spray: 0, aim: 0, power: 0 }

const cueOf = (balls: Ball[]) => balls.find((b) => b.n === 0)!

function pathClear(balls: Ball[], ax: number, ay: number, bx: number, by: number, skip: number[], width = D) {
  const ex = bx - ax
  const ey = by - ay
  const len2 = ex * ex + ey * ey
  for (const b of balls) {
    if (!b.on || skip.includes(b.n)) continue
    let t = ((b.x - ax) * ex + (b.y - ay) * ey) / len2
    if (t < 0 || t > 1) {
      if (t < 0 && Math.hypot(b.x - ax, b.y - ay) < width) return false
      continue
    }
    const px = ax + ex * t
    const py = ay + ey * t
    if (Math.hypot(b.x - px, b.y - py) < width - 0.5) return false
  }
  return true
}

/** Straight-line pots from where the cue ball is, best first. */
function lines(rules: Rules, balls: Ball[]): Line[] {
  const cue = cueOf(balls)
  const out: Line[] = []
  for (const n of targets(rules, balls)) {
    const t = balls.find((b) => b.n === n)!
    for (const p of POCKETS) {
      let ux = p.ax - t.x
      let uy = p.ay - t.y
      const dp = Math.hypot(ux, uy)
      ux /= dp
      uy /= dp
      // A middle pocket only takes a ball that comes at it steeply enough.
      if (p.middle && Math.abs(uy) < 0.55) continue
      const gx = t.x - ux * D
      const gy = t.y - uy * D
      let ax = gx - cue.x
      let ay = gy - cue.y
      const dc = Math.hypot(ax, ay)
      if (dc < 1) continue
      ax /= dc
      ay /= dc
      const cut = ax * ux + ay * uy
      if (cut < 0.2) continue
      if (!pathClear(balls, cue.x, cue.y, gx, gy, [0, n])) continue
      if (!pathClear(balls, t.x, t.y, p.ax, p.ay, [0, n])) continue
      const score = (cut * cut) / (1 + dc / 1600 + dp / 1300)
      out.push({ score, angle: Math.atan2(ay, ax), target: n })
    }
  }
  return out.sort((a, b) => b.score - a.score)
}

/**
 * How hard a pot is, 0 to 1: a short straight pot is 0, a long thin cut near 1. The black 8 is a
 * little harder still: it decides the game.
 */
function lineHard(c: Line) {
  return Math.min(1, Math.max(0, 1 - c.score / 0.7) + (c.target === 8 ? 0.25 : 0))
}

/** How good a table is for whoever shoots next. */
function ease(rules: Rules, balls: Ball[]) {
  const l = lines(rules, balls)
  return l.length ? l[0].score + Math.min(l.length, 4) * 0.05 : 0
}

function value(rules: Rules, before: Ball[], after: Ball[], ev: ReturnType<typeof simulate>['ev'], leave: number) {
  const v = judge(rules, before, ev)
  const me = rules.turn
  if (v.winner !== null) return v.winner === me ? 10000 : -10000
  if (v.rerack) return -50
  const next = leave ? ease(apply(rules, cloneBalls(after), v), after) * leave : 0
  if (v.foul) return -400 - next * 200
  if (v.keep) return 300 + next * 400 + (v.assign ? 20 : 0)
  // A miss: better if it leaves the other player little.
  return -next * 250
}

type Scored = { plan: Plan; score: number }

/**
 * The search, one simulated shot per step: the game runs it a few steps a frame, so the table
 * keeps moving while the computer thinks.
 */
function* bestShot(rules: Rules, balls: Ball[], brain: Brain, lineCount: number, ahead = brain.ahead, spray = brain.spray): Generator<void, Scored> {
  const cue = cueOf(balls)
  const tried: Scored[] = []
  const score = (angle: number, power: number, spin: Spin) => {
    const sim = simulate(balls, angle, power, spin)
    return value(rules, balls, sim.balls, sim.ev, brain.leave)
  }
  // A shot with no pot in it (a safety) is the hardest to choose.
  function* tryShot(angle: number, power: number, spin: Spin, hard = 1) {
    tried.push({ plan: { angle, power, spin, hard }, score: score(angle, power, spin) })
    yield
  }
  const top = () => tried.reduce<Scored | null>((a, b) => (!a || b.score > a.score ? b : a), null)

  for (const c of lines(rules, balls).slice(0, lineCount)) {
    for (const power of brain.powers) {
      for (const spin of brain.spins) yield* tryShot(c.angle, power, spin, lineHard(c))
    }
  }
  if (spray && (top()?.score ?? -Infinity) < 300) {
    // No straight pot keeps the table: fans out over every ball it may hit, and the table finds the
    // banks, kisses and plants that geometry does not. The fan thins out over many balls.
    const all = targets(rules, balls)
    const fan = Math.max(9, Math.min(spray, Math.round((spray * 5) / all.length)))
    for (const n of all) {
      const t = balls.find((b) => b.n === n)!
      const base = Math.atan2(t.y - cue.y, t.x - cue.x)
      const half = Math.asin(Math.min(1, D / Math.max(Math.hypot(t.x - cue.x, t.y - cue.y), D))) * 0.97
      for (let i = 0; i < fan; i++) {
        const angle = base + half * ((2 * i) / (fan - 1) - 1)
        for (const power of [0.3, 0.5, 0.75]) yield* tryShot(angle, power, CENTRE)
      }
    }
  }
  if ((top()?.score ?? -Infinity) < 100) {
    // No pot worth playing: touch a legal ball, and if it can, look for a safe leave.
    for (const n of targets(rules, balls)) {
      const t = balls.find((b) => b.n === n)!
      const base = Math.atan2(t.y - cue.y, t.x - cue.x)
      const dist = Math.hypot(t.x - cue.x, t.y - cue.y)
      const off = Math.asin(Math.min(1, R / Math.max(dist, D)))
      if (!brain.safety) {
        yield* tryShot(base, 0.32, CENTRE)
        continue
      }
      for (const o of [-off, 0, off]) {
        for (const power of [0.16, 0.26, 0.38]) yield* tryShot(base + o, power, CENTRE)
      }
    }
    if (brain.safety) for (let i = 0; i < 16; i++) yield* tryShot((i / 16) * Math.PI * 2, 0.4, CENTRE)
  }
  if (!tried.length) return { plan: { angle: 0, power: 0.4, spin: CENTRE }, score: -Infinity }

  if (!brain.check && !ahead) return top()!
  const best = [...tried].sort((a, b) => b.score - a.score).slice(0, Math.max(4, ahead))
  if (brain.check) {
    // A shot that only works dead on line is a gamble: the best few are played a hair off it
    // both ways, and each is worth its worst result.
    for (const b of best) {
      for (const d of [-brain.check, brain.check]) {
        b.score = Math.min(b.score, score(b.plan.angle + d, b.plan.power, b.plan.spin))
        yield
      }
    }
    best.sort((a, b) => b.score - a.score)
  }
  // The best few that keep the table (and do not win it) are worth what the shot after them is.
  for (const b of best.slice(0, ahead)) {
    if (b.score < 300 || b.score >= 10000) continue
    const sim = simulate(balls, b.plan.angle, b.plan.power, b.plan.spin)
    const table = cloneBalls(sim.balls)
    const after = apply(rules, table, judge(rules, balls, sim.ev))
    yield
    if (after.turn !== rules.turn || after.winner !== null) continue
    const next = yield* bestShot(after, table, NEXT, NEXT.lines)
    b.score = 300 + Math.max(-300, next.score)
  }
  return best.reduce((a, b) => (b.score > a.score ? b : a))
}

/** Spots worth putting the cue ball on with ball in hand. */
function placements(rules: Rules, balls: Ball[]): { x: number; y: number }[] {
  const kitchen = rules.ballInHand === 'kitchen'
  const spots: { x: number; y: number; s: number }[] = []
  for (const n of targets(rules, balls)) {
    const t = balls.find((b) => b.n === n)!
    for (const p of POCKETS) {
      let ux = p.ax - t.x
      let uy = p.ay - t.y
      const dp = Math.hypot(ux, uy)
      ux /= dp
      uy /= dp
      if (p.middle && Math.abs(uy) < 0.55) continue
      if (!pathClear(balls, t.x, t.y, p.ax, p.ay, [0, n])) continue
      for (const back of [180, 320, 480]) {
        for (const tilt of [0, 0.25, -0.25]) {
          const c = Math.cos(tilt)
          const s = Math.sin(tilt)
          const dx = ux * c - uy * s
          const dy = ux * s + uy * c
          const x = t.x - dx * (D + back)
          const y = t.y - dy * (D + back)
          if (!freeSpot(balls, x, y, kitchen, 0)) continue
          spots.push({ x, y, s: (1 - Math.abs(tilt)) / (1 + dp / 1300 + back / 2000) })
        }
      }
    }
  }
  if (kitchen) for (let y = 160; y < W - 100; y += 160) spots.push({ x: HEAD_X - 120, y, s: 0 })
  else spots.push({ x: L / 4, y: W / 2, s: 0 })
  return spots
    .filter((p) => freeSpot(balls, p.x, p.y, kitchen, 0))
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
}

/** Thinks about the shot, one simulated shot per step, and returns it carried out by the level's hand. */
export function* think(rules: Rules, table: Ball[], level: Level): Generator<void, Plan> {
  const brain = BRAINS[level]
  const balls = cloneBalls(table)
  if (rules.breaking) {
    const cue = cueOf(balls)
    const apex = balls.find((b) => b.n === 1)!
    let place: Plan['place']
    let from = { x: cue.x, y: cue.y }
    if (rules.ballInHand) {
      from = { x: HEAD_X - 120, y: W / 2 + (Math.random() - 0.5) * 300 }
      place = from
    }
    const angle = Math.atan2(apex.y - from.y, apex.x - from.x) + (Math.random() - 0.5) * 0.004
    let best: Scored = { plan: { angle, power: 0.96, spin: { x: 0, y: -0.15 }, place, hard: 0 }, score: -Infinity }
    if (brain.breaks) {
      // Plays a few breaks out and keeps the one that pots a ball and leaves the best shot after it.
      const spots = rules.ballInHand ? [-240, -120, 0, 120, 240].map((d) => ({ x: HEAD_X - 120, y: W / 2 + d })) : [from]
      for (const at of spots) {
        const moved = cloneBalls(balls)
        const cue = cueOf(moved)
        cue.x = at.x
        cue.y = at.y
        const aim = Math.atan2(apex.y - at.y, apex.x - at.x)
        for (let k = 0; k < brain.breaks; k++) {
          const p: Plan = { angle: aim + (k / (brain.breaks - 1) - 0.5) * 0.02, power: 0.96, spin: { x: 0, y: -0.15 }, place: rules.ballInHand ? at : undefined, hard: 0 }
          const sim = simulate(moved, p.angle, p.power, p.spin)
          const score = value(rules, moved, sim.balls, sim.ev, brain.leave)
          if (score > best.score) best = { plan: p, score }
          yield
        }
      }
    }
    return wobble(best.plan, brain.aim, brain.power)
  }
  if (rules.ballInHand) {
    let best: Scored | null = null
    for (const spot of placements(rules, balls).slice(0, brain.spots)) {
      const moved = cloneBalls(balls)
      const cue = cueOf(moved)
      cue.x = spot.x
      cue.y = spot.y
      // Each spot is put behind a pot, so it plays no fan from there.
      const r = yield* bestShot(rules, moved, brain, Math.min(3, brain.lines), Math.min(2, brain.ahead), 0)
      if (!best || r.score > best.score) best = { plan: { ...r.plan, place: spot }, score: r.score }
    }
    if (best) return wobble(best.plan, brain.aim, brain.power)
  }
  return wobble((yield* bestShot(rules, balls, brain, brain.lines)).plan, brain.aim, brain.power)
}

/** All at once. */
export function plan(rules: Rules, balls: Ball[], level: Level): Plan {
  const g = think(rules, balls, level)
  for (;;) {
    const r = g.next()
    if (r.done) return r.value
  }
}

/** Adds human error to a plan. */
export function wobble(p: Plan, aim: number, power: number): Plan {
  const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5
  return { ...p, angle: p.angle + g() * aim, power: Math.min(1, p.power * (1 + g() * power)) }
}
