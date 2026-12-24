// How the camera turns about the player: by the keys, evenly; by a drag or two fingers, as far as they go; and by
// itself, to a way asked for, or after whoever it follows (following.ts). Angles in radians: 0 looks between the
// land's own x and z, and as it grows the picture turns clockwise.

import type { Lead } from './following'

/** Which way round the camera stands at 0, from +z toward +x. */
export const FIRST_WAY = Math.PI / 4

const QUARTER = Math.PI / 2
/** How fast a key turns it (rad/s), how soon it is at that speed, and at rest (1/s), and how closely it follows what turns it (1/s). */
const SPIN_V = 2.1
const SPIN_K = 14
const FOLLOW_K = 24
/** How far a drag of the mouse turns it, leftward clockwise (rad for each pixel). */
export const DRAG_RAD = 0.005
/** Let go so near a quarter turn (rad), come to from farther off, it settles on it: there the picture's lines are cleanest. */
const SETTLE_RAD = (3.5 * Math.PI) / 180
/** How long it takes to turn by itself (s): so much, and more for each radian. */
const GLIDE_S = 0.3
const GLIDE_EACH_S = 0.12
/** With no one to follow any more, how soon it is at rest (1/s); and slower than this it is (rad/s). */
const EASE_K = 30
const REST_V = 0.002

export class Turning {
  /** Whom it follows: how much further it is to turn by itself (following.ts), null: no one. And how far that has turned it in the last frame. */
  lead: Lead | null = null
  led = 0
  /** How far it has turned in the last frame to a way asked for. */
  glided = 0
  /** How fast it turns after them (rad/s). */
  private leadV = 0
  private to: number
  private v = 0
  /** Where it was when it was last taken hold of; null: not held. */
  private from: number | null = null
  private isHeld = false
  private glide: { from: number; to: number; v: number; s: number; for: number } | null = null

  /** `at`: the angle now. */
  constructor(public at = 0) {
    this.to = at
  }
  private take() {
    this.from ??= this.to
    this.glide = null
  }
  /** Turned by hand, so much more. */
  by(rad: number) {
    this.take()
    this.isHeld = true
    this.to += rad
  }
  /** The hand has let go. */
  letGo() {
    this.isHeld = false
  }
  /** The player turns it, or has it turn to a way. */
  get isTaken() {
    return this.from !== null || !!this.glide
  }
  /** The angle it is turning to of itself, or is at. */
  get goal() {
    return this.glide?.to ?? this.at
  }
  /** At an angle at once, at rest. */
  put(rad: number) {
    this.at = this.to = rad
    this.v = this.leadV = 0
    this.from = this.glide = null
    this.isHeld = false
  }
  /** Turns by itself to an angle, the short way round. */
  face(rad: number) {
    const far = Math.atan2(Math.sin(rad - this.at), Math.cos(rad - this.at))
    this.from = null
    this.isHeld = false
    this.v = 0
    // (On from as fast as it turns.)
    this.glide = { from: this.at, to: this.at + far, v: this.leadV, s: 0, for: GLIDE_S + GLIDE_EACH_S * Math.abs(far) }
    this.leadV = 0
  }
  /** A frame of `dt` s; `keys`: which way they turn it (−1, 0 or 1). Whether it has turned. */
  step(dt: number, keys: number) {
    const was = this.at
    this.led = this.glided = 0
    if (keys) this.take()
    if (this.glide) {
      const g = this.glide
      g.s = Math.min(g.for, g.s + dt)
      const k = g.s / g.for
      this.at = this.to = g.from + (g.to - g.from) * k * k * (3 - 2 * k) + g.v * g.for * k * (1 - k) ** 2
      if (k === 1) this.glide = null
      this.glided = this.at - was
      return this.at !== was
    }
    this.v += (keys * SPIN_V - this.v) * (1 - Math.exp(-dt * SPIN_K))
    if (!keys && Math.abs(this.v) < 0.02) this.v = 0
    this.to += this.v * dt
    this.led = this.follow(dt)
    this.to += this.led
    this.at += this.led
    if (this.from !== null && !keys && !this.v && !this.isHeld) {
      const near = Math.round(this.to / QUARTER) * QUARTER
      if (Math.abs(this.to - near) < SETTLE_RAD && Math.abs(this.from - near) > SETTLE_RAD) this.to = near
      this.from = null
    }
    this.at += (this.to - this.at) * (1 - Math.exp(-dt * FOLLOW_K))
    if (Math.abs(this.to - this.at) < 0.0003) this.at = this.to
    return this.at !== was
  }
  /** How far it turns in `dt` s after whom it follows: a spring that does not swing, and never a jump in its speed. */
  private follow(dt: number) {
    if (!this.lead) {
      this.leadV *= Math.exp(-dt * EASE_K)
      if (Math.abs(this.leadV) < REST_V) this.leadV = 0
      return this.leadV * dt
    }
    const { far, k, most } = this.lead
    // (From far off it pulls no harder than keeps it at its fastest.)
    const off = -Math.max((-2 * most) / k, Math.min((2 * most) / k, far))
    const pull = this.leadV + k * off
    const left = Math.exp(-k * dt)
    this.leadV = (this.leadV - k * pull * dt) * left
    return (off + pull * dt) * left - off
  }
}
