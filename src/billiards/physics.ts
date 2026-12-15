import { L, POCKETS, R, SEGMENTS, W, D } from './table'

export type Ball = {
  n: number
  x: number
  y: number
  vx: number
  vy: number
  on: boolean
  /** Distance rolled since the renderer last turned the ball, mm. */
  rx: number
  ry: number
}

export type Spin = { x: number; y: number }

export type ShotEvents = {
  /** First ball the cue ball touched, or -1. */
  first: number
  /** Any ball reached a cushion after the first contact. */
  cushionAfter: boolean
  /** Object balls that reached a cushion (the break rule counts them). */
  cushionBalls: Set<number>
  /** Balls pocketed, in order, cue ball included. */
  potted: number[]
  scratch: boolean
}

export type HitKind = 'ball' | 'cushion' | 'pocket'

export type Sim = {
  balls: Ball[]
  spin: Spin
  ev: ShotEvents
  onHit?: (kind: HitKind, speed: number, ball: Ball) => void
}

export const DT = 1 / 480
const ROLL = 150
const DRAG = 0.34
const STOP = 6
const BALL_RESTITUTION = 0.94
const CUSHION_RESTITUTION = 0.74
const CUSHION_SLIDE_KEPT = 0.93

export const MAX_SPEED = 8600
export const speedFor = (power: number) => 220 + (MAX_SPEED - 220) * Math.pow(Math.max(0, Math.min(1, power)), 1.55)

export function newEvents(): ShotEvents {
  return { first: -1, cushionAfter: false, cushionBalls: new Set(), potted: [], scratch: false }
}

export function cloneBalls(balls: Ball[]): Ball[] {
  return balls.map((b) => ({ ...b }))
}

export function isMoving(balls: Ball[]) {
  for (const b of balls) if (b.on && (b.vx !== 0 || b.vy !== 0)) return true
  return false
}

/** The cue ball's speed for a stroke. Online, the shooter works this out once and everybody plays from the same numbers. */
export function cueVelocity(angle: number, power: number) {
  const v = speedFor(power)
  return { vx: Math.cos(angle) * v, vy: Math.sin(angle) * v }
}

export function strike(sim: Sim, angle: number, power: number, spin: Spin) {
  const { vx, vy } = cueVelocity(angle, power)
  kick(sim, vx, vy, spin)
}

export function kick(sim: Sim, vx: number, vy: number, spin: Spin) {
  const cue = sim.balls.find((b) => b.n === 0)!
  cue.vx = vx
  cue.vy = vy
  sim.spin = { ...spin }
  sim.ev = newEvents()
}

/**
 * Lengths inside a step use only + - * / and sqrt, which every engine rounds the same way, so the
 * server and every browser play a shot to the same end from the same start.
 */
const len = (x: number, y: number) => Math.sqrt(x * x + y * y)

/** One fixed step of the table. */
export function step(sim: Sim, dt = DT) {
  const { balls, ev, spin } = sim
  for (const b of balls) {
    if (!b.on) continue
    const v = len(b.vx, b.vy)
    if (v === 0) continue
    const nv = v - (ROLL + DRAG * v) * dt
    if (nv < STOP) {
      b.vx = 0
      b.vy = 0
      continue
    }
    const k = nv / v
    b.vx *= k
    b.vy *= k
    const dx = b.vx * dt
    const dy = b.vy * dt
    b.x += dx
    b.y += dy
    b.rx += dx
    b.ry += dy
  }
  // Spin on the cue ball wears off as it travels.
  spin.y *= 1 - 0.85 * dt
  spin.x *= 1 - 0.5 * dt

  // Cushions and jaws.
  for (const b of balls) {
    if (!b.on || (b.vx === 0 && b.vy === 0)) continue
    for (const s of SEGMENTS) {
      const ex = s.bx - s.ax
      const ey = s.by - s.ay
      const len2 = ex * ex + ey * ey
      let t = ((b.x - s.ax) * ex + (b.y - s.ay) * ey) / len2
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const px = s.ax + ex * t
      const py = s.ay + ey * t
      const dx = b.x - px
      const dy = b.y - py
      const d2 = dx * dx + dy * dy
      if (d2 >= R * R || d2 === 0) continue
      const d = Math.sqrt(d2)
      const nx = dx / d
      const ny = dy / d
      const vn = b.vx * nx + b.vy * ny
      if (vn >= 0) continue
      const tx = -ny
      const ty = nx
      const vt = b.vx * tx + b.vy * ty
      const inSpeed = len(b.vx, b.vy)
      const dirX = b.vx / inSpeed
      const dirY = b.vy / inSpeed
      b.vx = (-vn * CUSHION_RESTITUTION) * nx + vt * CUSHION_SLIDE_KEPT * tx
      b.vy = (-vn * CUSHION_RESTITUTION) * ny + vt * CUSHION_SLIDE_KEPT * ty
      // Side spin makes the cue ball run off the cushion to one side of its path.
      if (b.n === 0 && spin.x !== 0) {
        const k = spin.x * 0.38 * -vn
        b.vx += -dirY * k
        b.vy += dirX * k
        spin.x *= 0.4
      }
      if (b.n === 0) spin.y *= 0.3
      b.x = px + nx * R
      b.y = py + ny * R
      if (ev.first !== -1) ev.cushionAfter = true
      if (b.n !== 0) ev.cushionBalls.add(b.n)
      sim.onHit?.('cushion', -vn, b)
    }
  }

  // Ball against ball.
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]
    if (!a.on) continue
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]
      if (!b.on) continue
      if (a.vx === 0 && a.vy === 0 && b.vx === 0 && b.vy === 0) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d2 = dx * dx + dy * dy
      if (d2 >= D * D) continue
      const d = Math.sqrt(d2) || 0.0001
      const nx = dx / d
      const ny = dy / d
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
      const overlap = D - d
      a.x -= nx * overlap * 0.5
      a.y -= ny * overlap * 0.5
      b.x += nx * overlap * 0.5
      b.y += ny * overlap * 0.5
      if (rel <= 0) continue
      const cue = a.n === 0 ? a : b.n === 0 ? b : null
      const firstHit = cue && ev.first === -1
      let pre: [number, number, number] | null = null
      if (firstHit) {
        const s = len(cue.vx, cue.vy)
        if (s > 0) pre = [cue.vx / s, cue.vy / s, s]
      }
      const jn = ((1 + BALL_RESTITUTION) / 2) * rel
      a.vx -= jn * nx
      a.vy -= jn * ny
      b.vx += jn * nx
      b.vy += jn * ny
      if (firstHit) ev.first = cue === a ? b.n : a.n
      if (firstHit && pre) {
        // Follow or draw: the cue ball picks up speed along its old line, by what it gave away.
        const k = spin.y * 0.72 * jn
        cue.vx += pre[0] * k
        cue.vy += pre[1] * k
        spin.y = 0
      }
      sim.onHit?.('ball', rel, a)
    }
  }

  // Pockets: a ball drops when its centre passes the cushion line, or when its centre is over the
  // hole itself (past the edge where the slate is cut away) and it goes slowly enough to tip in,
  // not ride over: then nothing holds it up.
  for (const b of balls) {
    if (!b.on) continue
    if (b.x < 0 || b.x > L || b.y < 0 || b.y > W || overHole(b)) {
      b.on = false
      ev.potted.push(b.n)
      if (b.n === 0) ev.scratch = true
      sim.onHit?.('pocket', len(b.vx, b.vy), b)
    }
  }
}

/** A ball this slow (mm/s) or slower whose centre is over a pocket's hole falls in (see step). */
const TIP_IN = 1500

function overHole(b: Ball) {
  // Only near the cushions: the holes reach no further in.
  if (b.x > 80 && b.x < L - 80 && b.y > 80 && b.y < W - 80) return false
  if (b.vx * b.vx + b.vy * b.vy > TIP_IN * TIP_IN) return false
  const p = nearestPocket(b.x, b.y)
  return Math.hypot(b.x - p.x, b.y - p.y) < p.r
}

export function nearestPocket(x: number, y: number) {
  let best = POCKETS[0]
  let bd = Infinity
  for (const p of POCKETS) {
    const d = Math.hypot(p.x - x, p.y - y)
    if (d < bd) {
      bd = d
      best = p
    }
  }
  return best
}

/** Runs a shot to rest without drawing. */
export function simulate(balls: Ball[], angle: number, power: number, spin: Spin, maxSeconds = 16) {
  const sim: Sim = { balls: cloneBalls(balls), spin: { x: 0, y: 0 }, ev: newEvents() }
  strike(sim, angle, power, spin)
  const steps = Math.ceil(maxSeconds / DT)
  for (let i = 0; i < steps; i++) {
    step(sim)
    if (!isMoving(sim.balls)) break
  }
  return sim
}

/** Is this spot free for the cue ball? */
export function freeSpot(balls: Ball[], x: number, y: number, kitchen: boolean, ignore = 0) {
  if (x < R + 1 || x > L - R - 1 || y < R + 1 || y > W - R - 1) return false
  if (kitchen && x > L / 4) return false
  for (const b of balls) {
    if (!b.on || b.n === ignore) continue
    if (Math.hypot(b.x - x, b.y - y) < D + 0.5) return false
  }
  return true
}
