// How whatever stands goes over: struck dead, or knocked off its feet, and up again. Only how far along it is, for a
// person's body (motion.ts) and a robot's (robotMotion.ts) alike: each turns its own bones by it.

const { exp, max, min, PI, sin } = Math

/** It is down in so long (s), and comes up from the ground once more, so far (of a quarter turn), for so long (s). */
export const TOPPLE_S = 0.62
const BOUNCE = 0.045
const BOUNCE_S = 0.2
/** One knocked down gets up again in so long (s): the last of the time it is down for. */
export const GET_UP_S = 0.9
/** Thrown, its middle is off the ground so high (units), and for so long (s). */
const LOFT = 0.42
const LOFT_S = 0.5

const smooth = (a: number, b: number, v: number) => {
  const k = max(0, min(1, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
/** How far over what topples is, `k` of the time it takes: ever faster. */
const toppled = (k: number) => 0.12 * k + 0.88 * k ** 2.5

export class Fall {
  /** How far over it is, 0 to 1; how far what it stood on is slack, and has given way. */
  over = 0
  limp = 0
  give = 0
  /** How much of the time it takes to topple is gone, and how far it has come to rest since, 0 to 1; and how high it is thrown now (units). */
  k = 0
  rest = 0
  up = 0
  /** Knocked off its feet: for how long (s), when it begins to get up, how high it was thrown (0 to 1), and whether it has come down. */
  private floored: { s: number; upAt: number; loft: number; hasLanded: boolean } | null = null

  get isFloored() {
    return !!this.floored
  }
  /** Knocked off its feet: up again in `s`. `loft`: how high it is thrown, 0 to 1. */
  knock(s: number, loft = 0) {
    const upAt = max(TOPPLE_S, s - GET_UP_S)
    const f = this.floored
    // (Down already, it stays there longer; half up, it falls from where it is.)
    if (f && f.s < f.upAt) return void (f.upAt = max(f.upAt, f.s + upAt - TOPPLE_S))
    let from = 0
    while (f && from < 1 && toppled(from) < this.over) from += 0.02
    this.floored = { s: from * TOPPLE_S, upAt, loft: f ? 0 : loft, hasLanded: false }
  }
  /** Held down where it lies, until told (`free`). */
  pin() {
    if (this.floored) this.floored.upAt = Infinity
  }
  /** Let go: up again in `s`. */
  free(s: number) {
    if (this.floored) this.floored.upAt = this.floored.s + max(0, s - GET_UP_S)
  }
  /** On its feet at once. */
  stand() {
    this.floored = null
    this.over = this.limp = this.give = this.k = this.rest = this.up = 0
  }
  /** Knocked down, it meets the ground now. */
  lands() {
    const f = this.floored
    if (!f || f.hasLanded || f.s < TOPPLE_S) return false
    return (f.hasLanded = true)
  }
  /** On by `dt`; `deadS`: dead for so long (s), or, null, not. Whether it goes down or lies there, gets up, or, null, stands. */
  step(dt: number, deadS: number | null): 'down' | 'up' | null {
    const f = this.floored
    if (!f) return deadS === null ? null : this.topple(deadS)
    f.s += dt
    const u = deadS === null ? (f.s - f.upAt) / GET_UP_S : 0
    if (u >= 1) return this.stand(), null
    if (u <= 0) {
      const up = min(1, f.s / LOFT_S)
      this.up = f.loft * LOFT * 4 * up * (1 - up)
      return this.topple(f.s)
    }
    // (Slow to begin and to end.)
    this.over = this.k = this.rest = 1 - smooth(0, 1, u)
    this.limp = 1 - smooth(0.45, 1, u)
    this.give = sin(u * PI)
    this.up = 0
    return 'up'
  }
  private topple(s: number) {
    const k = (this.k = min(1, s / TOPPLE_S))
    const after = s - TOPPLE_S
    this.over = toppled(k) - (after > 0 && after < BOUNCE_S ? BOUNCE * sin((after / BOUNCE_S) * PI) : 0)
    this.limp = smooth(0, 0.3, k)
    this.give = sin(min(1, k * 1.05) * PI)
    this.rest = 1 - exp(-max(0, after) * 8)
    return 'down' as const
  }
}
