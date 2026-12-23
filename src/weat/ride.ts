// A ride in a building's lift: between a building of flats' door and the home in it. It goes on until what is at its
// other end is there to be seen, then stops at a floor and opens. When all of it happens is told here; how it looks,
// in liftModel.ts.

import { stepOn, type Stride } from './gait'
import { idHash } from './model'

const { ceil, exp, max, min, PI, round, sin } = Math

/** From one floor to the next (m). */
export const FLOOR_H = 3
/** The homes are on these floors, each player's always on the same one. */
export const HOME_FLOORS = [3, 4, 5] as const
export const homeFloorOf = (id: string) => HOME_FLOORS[idHash(id) % HOME_FLOORS.length]

/** It goes so fast at the most (floors/s), and comes to that and to rest so soon (floors/s²). */
const V = 3.2
const A = 7
/** They come in for so long, the doors shut from then on for so long, and it goes (s). */
const COME_S = 0.75
const SHUT_AT = 0.45
const DOORS_S = 0.6
const GO_AT = SHUT_AT + DOORS_S + 0.08
/** They turn to the doors (s). */
const TURN_AT = 1.05
/** At rest, the doors open after so long; they go out, and the picture goes over to where they are, so long after that begins, for so long (s). */
const OPEN_AFTER = 0.12
const OUT_AFTER = 0.3
export const FADE_S = 0.4
const FADE_AFTER = 0.42
/** The picture comes to the lift in so long (s). */
const CUT_S = 0.18
/** Where they come in from, stand, and go out to, from the middle of its floor to its doors (−, m). */
const FROM_Z = -1.15
const STAND_Z = 0.12
const TO_Z = -1.7

const smooth = (from: number, s: number, at: number) => {
  const k = max(0, min(1, (at - from) / s))
  return k * k * (3 - 2 * k)
}

export type RideSound = 'lift-shut' | 'lift-ding' | 'lift-open'

export class Ride {
  /** Since it began, and since it stopped (s). */
  private s = 0
  private stoppedS = -1
  /** How far it has gone, and goes in all (floors; null: not known yet), and how fast. */
  gone = 0
  v = 0
  private to: number | null = null
  private slows = 0
  /** How hard it sets off and stops, 1 to −1, a little late. */
  pull = 0
  private hasShut = false
  /** Who is in it: how far from its middle to its doors (−), and how they walk. */
  person: Stride & { z: number; v: number; facing: number } = { z: FROM_Z, v: 0, facing: 0, stride: 0, step: 0 }

  /** Up to a home on a floor, or down from it to the street. */
  constructor(
    readonly isUp: boolean,
    readonly floor: number,
    private sound: (name: RideSound) => void,
  ) {}

  /** On by `dt` (s). `isReady`: what is at its other end is there to be seen. */
  step(dt: number, isReady: boolean) {
    this.s += dt
    if (!this.hasShut && this.s > SHUT_AT) (this.hasShut = true), this.sound('lift-shut')
    this.go(dt, isReady)
    const p = this.person
    const was = p.z
    const out = max(0, this.stoppedS - OPEN_AFTER - OUT_AFTER)
    p.z = FROM_Z + (STAND_Z - FROM_Z) * (1 - (1 - min(1, this.s / COME_S)) ** 2) + (TO_Z - STAND_Z) * min(1, out * out * 1.9)
    p.v = dt ? (p.z - was) / dt : 0
    p.facing = this.s > TURN_AT ? PI : 0
    stepOn(p, Math.abs(p.z - was), dt)
  }
  private go(dt: number, isReady: boolean) {
    if (this.stoppedS >= 0) this.stoppedS += dt
    const wasV = this.v
    if (this.s > GO_AT && this.stoppedS < 0) {
      if (this.to === null) {
        this.v = min(V, this.v + A * dt)
        // (It stops at a floor, no nearer than it can, and no sooner than at the one it goes to.)
        const to = max(this.floor - 1, ceil(this.gone + (this.v * this.v) / (2 * A)))
        const slows = (this.v * this.v) / (2 * (to - this.gone))
        if (isReady && this.v > 0 && this.gone + this.v * dt + (this.v * this.v) / (2 * A) >= to) (this.to = to), (this.slows = slows)
      }
      if (this.to !== null) {
        this.v = Math.sqrt(max(0, 2 * this.slows * (this.to - this.gone)))
        if (this.v < 0.12) (this.gone = this.to), (this.v = 0), (this.stoppedS = 0), this.sound('lift-ding')
      }
      this.gone += this.v * dt
      if (this.to !== null) this.gone = min(this.gone, this.to)
    }
    const pull = dt ? max(-1, min(1, (this.v - wasV) / dt / A)) : 0
    this.pull += (pull - this.pull) * (1 - exp(-dt * 14))
    if (!this.hasOpened && this.stoppedS > OPEN_AFTER) (this.hasOpened = true), this.sound('lift-open')
  }
  private hasOpened = false

  /** How far its doors are open, 0 to 1. */
  get doors() {
    return this.stoppedS < 0 ? 1 - smooth(SHUT_AT, DOORS_S, this.s) : smooth(OPEN_AFTER, DOORS_S, this.stoppedS)
  }
  /** The floor it shows: it goes on for as long as it must, but shows no floor past the one before the last until it stops there. */
  get shown() {
    const n = this.floor - 1
    const left = this.to === null ? max(1, n - round(this.gone)) : max(0, min(n, round(this.to - this.gone)))
    return this.isUp ? this.floor - left : 1 + left
  }
  /** How much of the picture is the lift's, 0 to 1: the rest is the world's, as it was, then as it is there. */
  get share() {
    return min(smooth(0, CUT_S, this.s), 1 - smooth(OPEN_AFTER + FADE_AFTER, FADE_S, this.stoppedS))
  }
  get isOut() {
    return this.stoppedS >= 0 && this.share < 1
  }
  get isOver() {
    return this.stoppedS > OPEN_AFTER + FADE_AFTER + FADE_S
  }
  /** On its way, the doors shut: nothing of the world is seen. */
  get isShut() {
    return this.s > CUT_S && this.stoppedS < 0
  }
  /** How loud it is heard to go, 0 to 1. */
  get hum() {
    return min(1, this.v / V)
  }
  /** How it shakes, in small pixels: it trembles as it goes, and gives a little as it sets off and stops. */
  get shake() {
    const k = this.v / V
    return { x: round(sin(this.s * 31) * sin(this.s * 12.7) * 1.1 * k), y: round((this.isUp ? 1 : -1) * this.pull * 4 + sin(this.s * 43) * 0.9 * k) }
  }
}
