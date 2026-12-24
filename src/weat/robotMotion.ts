// How the robots move that are not shaped as a person is (robotShapes.ts): on wheels, on four legs, on tracks, or in the
// air. What it does is told by a few numbers, each drawn on from the place and the speed it has: how far it is thrust
// out or drawn back, how much power it gives. What is done to it swings it as on springs. From those, each kind's own
// function turns its bones, so that none of it ever jumps or stops dead.

import type { Bone } from 'three'

import { Fall } from './fall'
import { footOn, type Foot } from './gait'
import { LAND_S, THROUGH_S, type Blow, type Going, type Motion } from './motion'
import { BAR_EVERY, HOUND, HOUND_LEGS, HOVER_DROP, ROTORS, WHEEL_R, type OwnShape } from './robotShapes'

const { abs, acos, atan2, cos, exp, hypot, log, max, min, PI, sin } = Math
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (v: number, least: number, most: number) => max(least, min(most, v))
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1)
  return k * k * (3 - 2 * k)
}

/** What moves a body, whichever it is. */
export type Moves = Pick<Motion, 'yaw' | 'step' | 'strike' | 'knock' | 'pin' | 'free' | 'stand' | 'stop' | 'blow' | 'isFloored' | 'lying' | 'lands'>

/** A number drawn to where it is meant to be, that never jumps nor goes past it. */
class Eased {
  v = 0
  to = 0
  constructor(public at = 0) {}
  /** `k`: how soon (1/s). */
  step(dt: number, k: number) {
    const e = exp(-k * dt)
    const off = this.at - this.to
    const pull = this.v + k * off
    this.at = this.to + (off + pull * dt) * e
    this.v = (this.v - k * pull * dt) * e
    return this.at
  }
}
/** One that is struck, and swings back to 0. */
class Swung {
  at = 0
  v = 0
  /** `pull`: what it is drawn by, besides. */
  step(dt: number, k: number, damp: number, pull = 0) {
    // (In short steps: a spring that swings goes wild in long ones.)
    const n = max(1, Math.ceil(dt / 0.012))
    for (let i = 0; i < n; i++) {
      this.v += (pull - k * k * this.at - 2 * damp * k * this.v) * (dt / n)
      this.at += this.v * (dt / n)
    }
  }
}

/** `thrust`: drawn back (−1) or out (1); `power`: what it gives besides, 0 to 1; `k`: how soon (1/s). */
type Beat = { s: number; k: number; thrust: number; power: number }
/** A blow's: drawn back until just before it lands, at `s`; through. */
function beatsOf(what: Blow, s: number): Beat[] {
  const wind = max(0.05, s - LAND_S)
  if (what === 'call') return [{ s: s + 0.9, k: 8, thrust: 0, power: 1 }]
  if (what === 'aim') return [{ s: s + 0.6, k: 7, thrust: 0, power: 1 }]
  if (what === 'shot') return [{ s: 0.045, k: 70, thrust: -1, power: 1 }, { s: 0.7, k: 24, thrust: 0, power: 1 }]
  if (what === 'burst') return [{ s: s + 0.2, k: 4.5, thrust: 0, power: 1 }]
  return [{ s: wind, k: 13, thrust: -1, power: what === 'spray' ? 1 : 0 }, { s: THROUGH_S, k: 34, thrust: 1, power: what === 'spray' ? 1 : 0 }]
}
/** Out of what it did (1/s); how soon it faces where it means to; how it swings back from a blow, and what is loose on it, more slowly. */
const LET_GO_K = 8
const TURN_K = 9
const SPRING_K = 14
const SPRING_DAMP = 0.42
const LOOSE_K = 11
const LOOSE_DAMP = 0.22
/** How far a blow swings each: the light ones, and what hangs in the air, far. */
const SWAYS: Record<OwnShape, number> = { courier: 1.3, hound: 1, charger: 0.4, sprayer: 1.7, patrol: 0.55, sentry: 0.08, demolisher: 0.12 }
/** What turns on each by itself, rotors, a saw, a lamp: how fast (rad/s), and how much faster as it gives power. */
const SPINS: Record<OwnShape, readonly [number, number]> = { courier: [16, 0], hound: [0, 0], charger: [0, 0], sprayer: [34, 8], patrol: [3.2, 12], sentry: [2.2, 11], demolisher: [0, 0] }
/** A hound's step: how long (units), and longer the faster it goes; and how much of its stride a foot is down, walking and running. */
const PACE_L = 0.34
const PACE_K = 0.1
const PACE_DOWN = [0.58, 0.42] as const
/** How far its foot gets from its hip at the most, and over how much of that it slows (units). */
const LEG_MOST = HOUND.thigh + HOUND.shin - 0.008
const LEG_SOFT = 0.015

export class RobotMotion implements Moves {
  yaw = 0
  yawV = 0
  t: number
  readonly seed: number
  private isNew = true
  /** How fast it goes to its front and its left, evened, and how fast that grows. */
  front = 0
  left = 0
  more = 0
  /** How far it has rolled (units), its tracks each by itself; a hound's stride (turns), and how much of a stride it is in, 0 to 1. */
  rolled = 0
  tracks = [0, 0]
  stride = 0
  pacing = 0
  /** From a walk, 0, to a run, 1. */
  run = 0
  /** How far what turns by itself has, and how fast. */
  spun = 0
  private spin = new Eased()
  thrust = new Eased()
  power = new Eased()
  after = 0
  pitch = new Swung()
  roll = new Swung()
  shoveX = new Swung()
  shoveZ = new Swung()
  /** What is loose on it, over to the front and the left. */
  looseZ = new Swung()
  looseX = new Swung()
  /** Which way it goes over: to the front or the back, the left or the right (1, −1). */
  overZ: number
  overX: number
  readonly fall = new Fall()
  /** Dead: how far it is out, 0 to 1. */
  out = 0
  private beats: Beat[] = []
  private beatS = 0

  constructor(
    private kind: OwnShape,
    seed: number,
  ) {
    const part = sin(seed * 12.9898) * 43758.5453
    this.seed = part - Math.floor(part)
    this.t = this.seed * 100
    this.spun = this.seed * 6
    this.spin.at = SPINS[kind][0]
    this.overZ = this.seed > 0.5 ? 1 : -1
    this.overX = this.seed * 7 - Math.floor(this.seed * 7) > 0.5 ? 1 : -1
  }

  blow(what: Blow, s: number) {
    this.beats = beatsOf(what, s)
    this.beatS = 0
  }
  stop() {
    this.beats = []
  }
  /** Struck, the way (x, z) goes in the world, so hard (1: a good blow). */
  strike(x: number, z: number, k: number) {
    const [s, c] = [sin(this.yaw), cos(this.yaw)]
    const [front, left] = [x * s + z * c, x * c - z * s]
    if (!this.fall.isFloored) (this.overZ = front > 0 ? 1 : -1), (this.overX = left > 0 ? 1 : -1)
    const sway = SWAYS[this.kind] * k
    this.pitch.v += 2.6 * front * sway
    this.roll.v -= 2.6 * left * sway
    this.shoveZ.v += 1.2 * front * sway
    this.shoveX.v += 1.2 * left * sway
    this.looseZ.v += 7 * front * k
    this.looseX.v += 7 * left * k
  }
  knock(x: number, z: number, s: number, loft = 0) {
    this.stop()
    const v = hypot(x, z) || 1
    if (!this.fall.isFloored) this.strike(x / v, z / v, 1)
    this.fall.knock(s, loft)
  }
  pin = () => this.fall.pin()
  free = (s: number) => this.fall.free(s)
  stand = () => this.fall.stand()
  get isFloored() {
    return this.fall.isFloored
  }
  get lying() {
    return { over: this.fall.over, isOnFace: this.overZ > 0 }
  }
  lands = () => this.fall.lands()

  step(dt: number, o: Going) {
    this.t += dt
    if (this.isNew) (this.yaw = o.facing), (this.isNew = false)
    const deadS = o.deadS ?? null
    // (Drawn there as by a spring that does not swing: exact, however long the frame.)
    const off = atan2(sin(o.facing - this.yaw), cos(o.facing - this.yaw))
    const e = exp(-TURN_K * dt)
    const pull = this.yawV - TURN_K * off
    this.yaw += off - (off - pull * dt) * e
    this.yawV = (this.yawV - TURN_K * pull * dt) * e

    const [s, c] = [sin(this.yaw), cos(this.yaw)]
    const near = 1 - exp(-dt * 12)
    const front = mix(this.front, o.vx * s + o.vz * c, near)
    this.more = mix(this.more, dt ? (front - this.front) / dt : 0, 1 - exp(-dt * 9))
    this.front = front
    this.left = mix(this.left, o.vx * c - o.vz * s, near)
    this.after = o.isAfter ?? 0
    this.rolled += front * dt
    this.tracks[0] += (front + this.yawV * 0.32) * dt
    this.tracks[1] += (front - this.yawV * 0.32) * dt
    const going = abs(front) + abs(this.left) + abs(this.yawV) * 0.25
    this.stride += (going / (2 * this.pace)) * dt
    this.run = mix(this.run, smooth(1.2, 3, front), 1 - exp(-dt * 3))
    this.pacing = mix(this.pacing, going > 0.12 ? 1 : 0, 1 - exp(-dt * 11))

    const beat = this.beats[0]
    if (beat && (this.beatS += dt) > beat.s) this.beats.shift(), (this.beatS = 0)
    const now = this.beats[0]
    this.thrust.to = now?.thrust ?? 0
    this.power.to = now?.power ?? 0
    const k = now?.k ?? LET_GO_K
    this.thrust.step(dt, k)
    this.power.step(dt, k)
    const [turns, more] = SPINS[this.kind]
    const isUp = deadS === null && !this.fall.isFloored
    this.spin.to = isUp ? turns + more * this.power.at : 0
    this.spun += this.spin.step(dt, isUp ? 7 : 4) * dt
    this.out = deadS === null ? 0 : smooth(0, 0.5, deadS)

    for (const swung of [this.pitch, this.roll, this.shoveX, this.shoveZ]) swung.step(dt, SPRING_K, SPRING_DAMP)
    this.looseZ.step(dt, LOOSE_K, LOOSE_DAMP, -clamp(this.more, -12, 12) * 1.6)
    this.looseX.step(dt, LOOSE_K, LOOSE_DAMP, clamp(this.yawV * this.front, -9, 9) * 1.6)
    this.fall.step(dt, deadS)
  }
  /** How long a hound's step is at the pace it goes. */
  get pace() {
    return PACE_L + PACE_K * abs(this.front)
  }
  /** The bones turned as it is now. */
  bend(b: Record<string, Bone>) {
    BENDS[this.kind](this, b)
  }
}

/** All of it turned over an edge it stands on: `pitch` to the front, `roll` to the right (rad); `z` and `x`: how far off the edges are. */
function lean(base: Bone, pitch: number, roll: number, z: number, x: number, m: RobotMotion) {
  const [p, r] = [abs(pitch), abs(roll)]
  base.rotation.set(pitch, 0, roll)
  base.position.set(-(Math.sign(roll) * x * (1 - cos(r))) + m.shoveX.at, z * sin(p) + x * sin(r) + m.fall.up, Math.sign(pitch) * z * (1 - cos(p)) + m.shoveZ.at)
}
const rock = (at: number) => clamp(at, -0.6, 0.6)

const BENDS: Record<OwnShape, (m: RobotMotion, b: Record<string, Bone>) => void> = {
  courier(m, b) {
    const { over, limp } = m.fall
    const back = max(0, -m.thrust.at)
    // (Dead, some sink down on their wheels; the rest lie on their side, as all do that are knocked over.)
    const side = m.out && !m.isFloored && m.seed > 0.5 ? 0.09 : 1.55
    lean(b.base, rock(m.pitch.at) - back * 0.16 + max(0, m.thrust.at) * 0.03, rock(m.roll.at) - m.overX * over * side, 0.3, 0.27, m)
    b.base.position.z += m.thrust.at * (m.thrust.at > 0 ? 0.32 : 0.1)
    const bumps = sin(m.rolled * 9 + m.seed * 9) * 0.006 * m.pacing
    b.body.position.y = 0.12 + bumps - 0.05 * m.out
    b.body.rotation.set(-clamp(m.more * 0.012, -0.08, 0.08), 0, m.looseX.at * 0.04)
    for (const axle of ['axleF', 'axleM', 'axleB']) b[axle].rotation.x = m.rolled / WHEEL_R
    b.mast.rotation.set(m.looseZ.at * 0.9, 0, -m.looseX.at * 0.9)
    b.lid.rotation.z = min(0.5, abs(m.looseX.at) * 0.6 + abs(m.looseZ.at) * 0.3) + limp * 0.35 * m.out
    b.saw.rotation.y = m.spun
  },

  hound(m, b) {
    const { over, limp, give } = m.fall
    const { run } = m
    const [out, back] = [max(0, m.thrust.at), max(0, -m.thrust.at)]
    const at = m.stride * PI * 2
    const go = m.pacing
    const bob = cos(at * 2) * 0.012 * go * (1 - run) + sin(at) * 0.035 * run
    const drop = limp * mix(0.2, 0.43, over)
    const y = -0.03 + bob - back * 0.13 + out * 0.03 - drop - m.after * 0.03
    const pitch = rock(m.pitch.at) + cos(at) * 0.1 * run - back * 0.12 + out * 0.1 + sin(m.t * 0.9 + m.seed * 9) * 0.012
    lean(b.base, 0, -m.overX * over * 1.5, 0, 0.2, m)
    b.body.position.set(sin(at) * 0.012 * go, HOUND.h + y, m.thrust.at * (out ? 0.3 : 0.1))
    b.body.rotation.set(pitch, clamp(m.yawV * 0.05, -0.2, 0.2), rock(m.roll.at) * (1 - over) - clamp(m.yawV * m.front * 0.02, -0.18, 0.18))
    const stance = mix(PACE_DOWN[0], PACE_DOWN[1], run)
    for (const [i, [n, x, z]] of HOUND_LEGS.entries()) {
      // (Walking, one foot goes with the one across from it; running, the hind two come under it together, and the front two after them.)
      const trot = (x > 0 ? 0.5 : 0) + (z < 0 ? 0.5 : 0)
      const bound = (x > 0 ? 0.14 : 0) + (z < 0 ? 0.42 : 0)
      footOn(m.stride + mix(trot, bound, run), stance, m.pace * stance, mix(0.07, 0.15, run), go, foot)
      const down = HOUND.h + y - z * HOUND.z * pitch - foot.y * go - HOUND.foot
      const ahead = foot.z * go - b.body.position.z - 0.02 + (z > 0 ? out * 0.25 : 0)
      // (Never quite straight, and slower the nearer to it: a knee would snap there.)
      const far = LEG_MOST - LEG_SOFT * log(1 + exp((LEG_MOST - hypot(down, ahead)) / LEG_SOFT))
      const hip = acos(clamp((HOUND.thigh ** 2 + far ** 2 - HOUND.shin ** 2) / (2 * HOUND.thigh * far), -1, 1))
      const knee = PI - acos(clamp((HOUND.thigh ** 2 + HOUND.shin ** 2 - far ** 2) / (2 * HOUND.thigh * HOUND.shin), -1, 1))
      // (Slack, they fold any way.)
      const [slackHip, slackKnee] = [0.35 + 0.35 * sin(i * 2.4 + m.seed * 9) + give * 0.3, -0.7 - 0.5 * sin(i * 1.7 + m.seed * 5) - give * 0.3]
      b[`hip${n}`].rotation.set(mix(hip - atan2(ahead, down) - pitch, slackHip, over), 0, x * 0.05)
      b[`knee${n}`].rotation.x = mix(-knee, slackKnee, over)
    }
    const looks = sin(m.t * 0.7 + m.seed * 20) * 0.25 * (1 - m.after) * (1 - limp)
    b.arm.rotation.set(m.after * 0.15 - back * 0.55 + out * 1 + m.looseZ.at * 0.12 - limp * 0.4, looks, m.looseX.at * 0.12)
    b.fore.rotation.x = -m.after * 0.12 + back * 0.35 - out * 0.45 + m.looseZ.at * 0.18 + limp * 0.7
    b.jaw.rotation.set(-back * 0.5 + out * 0.2, 0, looks * 2 + m.thrust.at * 0.7)
  },

  charger(m, b) {
    const { over } = m.fall
    const p = m.power.at
    const shiver = sin(m.t * 38) * p
    lean(b.base, rock(m.pitch.at) * 0.8 + m.overZ * over * 1.6, rock(m.roll.at) * 0.8 + shiver * 0.006, 0.3, 0.27, m)
    for (const axle of ['axleF', 'axleB']) b[axle].rotation.x = m.rolled / WHEEL_R
    // (So tall on so small wheels, it rocks as it goes.)
    b.body.rotation.set(m.looseZ.at * 0.1 + sin(m.rolled * 5) * 0.012 * m.pacing, 0, -m.looseX.at * 0.1 + sin(m.rolled * 3.1 + m.seed * 9) * 0.02 * m.pacing)
    const heat = 0.02 * sin(m.t * 1.6 + m.seed * 9)
    b.cells.scale.set(1 + 0.14 * p, 1 + 0.05 * p, 1 + heat + p * 0.85 + shiver * 0.06)
    b.sides.scale.set(1 + 0.02 * heat + p * 0.2 + shiver * 0.012, 1, 1 + p * 0.06)
    b.cable.rotation.set(m.looseZ.at * 0.7 + sin(m.t * 1.1) * 0.03, 0, 0.06 + max(-0.15, -m.looseX.at * 0.7))
    b.plug.rotation.set(m.looseZ.at * 0.9, 0, -m.looseX.at * 0.5)
    b.arm.rotation.set(0.35 - m.after * 0.35 - p * 0.5 + sin(m.t * 0.8 + m.seed * 9) * 0.06 + over * 0.6, sin(m.t * 0.6) * 0.1, 0)
  },

  sprayer(m, b) {
    const { over, limp, give } = m.fall
    const { t, seed } = m
    const up = 1 - over
    b.base.rotation.set(0, 0, 0)
    b.base.position.set(m.shoveX.at + sin(t * 0.8 + seed * 9) * 0.04 * up, (sin(t * 1.9 + seed * 20) * 0.035 + sin(t * 0.7) * 0.025) * up - (HOVER_DROP - 0.05) * over + m.fall.up, m.shoveZ.at + m.thrust.at * -0.08 + cos(t * 0.6 + seed * 9) * 0.03 * up)
    // (It leans into its way; falling, it turns round itself, and comes down on a broken foot.)
    const pitch = clamp(m.front * 0.16, -0.3, 0.35) - clamp(m.more * 0.02, -0.15, 0.15) + m.thrust.at * 0.24
    b.body.rotation.set(pitch * up + rock(m.pitch.at) + m.overZ * (over * 0.2 + give * 0.3), m.overX * limp * over * 2.2, -clamp(m.left * 0.16 + m.yawV * m.front * 0.04, -0.3, 0.3) * up + rock(m.roll.at) - m.overX * (over * 0.36 + give * 0.2))
    for (const i of ROTORS) b[`rotor${i}`].rotation.y = m.spun * (i % 2 ? 1 : -1)
    b.boom.rotation.set(-pitch * 0.4 * up - m.power.at * 0.45 + m.looseZ.at * 0.3, 0, -m.looseX.at * 0.3 + m.overX * over * 0.2)
  },

  patrol(m, b) {
    const { over } = m.fall
    const ahead = max(0, m.thrust.at)
    lean(b.base, rock(m.pitch.at) + m.overZ * over * 1.61 + clamp(m.front * 0.03, -0.06, 0.08) + m.thrust.at * 0.16, rock(m.roll.at), 0.33, 0.33, m)
    b.base.position.z += ahead * 0.3 - max(0, -m.thrust.at) * 0.08
    b.body.rotation.set(m.looseZ.at * 0.06, 0, -m.looseX.at * 0.06)
    // (Its cameras go round as it looks for someone, and are on them once it has.)
    b.head.rotation.y = sin(m.t * 0.55 + m.seed * 9) * 1.1 * (1 - m.after) * (1 - over)
    b.head.position.y = 1.04 + 0.05 * m.power.at
    b.lamp.rotation.y = m.spun
    b.horns.scale.setScalar(1 + 0.22 * m.power.at + sin(m.t * 31) * 0.03 * m.power.at)
  },

  sentry(m, b) {
    const { t, seed, out } = m
    // (It stands bolted down: dead, its guns hang.)
    const on = m.power.at
    b.base.rotation.set(0, 0, 0)
    b.base.position.set(0, 0, 0)
    // (It looks along the wall and back, until it has someone.)
    b.turret.rotation.set(rock(m.pitch.at), sin(t * 0.45 + seed * 9) * 0.75 * (1 - max(m.after, on)) * (1 - out), rock(m.roll.at))
    b.guns.rotation.x = mix(0.04 + sin(t * 0.7 + seed * 5) * 0.05, 0.2, max(m.after * 0.7, on)) * (1 - out) + out * 0.62
    b.barrels.position.z = 0.16 + m.thrust.at * 0.11
    b.lamp.rotation.y = m.spun
  },

  demolisher(m, b) {
    const { over } = m.fall
    const { t, seed, out } = m
    // (Nothing throws it over: knocked, it comes up on one track; dead, it sinks on it, and its arm comes down.)
    const slack = over * mix(0.45, 1, out)
    const [down, back] = [max(0, m.thrust.at), max(0, -m.thrust.at)]
    // (Its engine is felt in all of it; and the breaker, as it strikes.)
    const runs = 1 - out
    const beats = sin(t * 62) * down * runs
    lean(b.base, rock(m.pitch.at) - back * 0.03 + down * 0.05, rock(m.roll.at) - m.overX * over * mix(0.2, 0.07, out), 0.45, 0.42, m)
    b.trackR.position.z = wrap(m.tracks[0])
    b.trackL.position.z = wrap(m.tracks[1])
    const looks = sin(t * 0.4 + seed * 9) * 0.35 * (1 - m.after)
    b.turret.rotation.set(sin(t * 44) * 0.0015 * runs + m.looseZ.at * 0.02 + slack * 0.05, (looks + clamp(m.yawV * 0.12, -0.25, 0.25)) * runs + slack * m.overX * 0.25, m.looseX.at * 0.02)
    const sway = sin(t * 0.8 + seed * 5) * 0.03 * runs + m.looseZ.at * 0.05
    b.boom.rotation.x = sway - back * 0.3 + down * 0.42 + slack * 0.6
    b.stick.rotation.x = sway - back * 0.55 + down * 0.3 + slack * 0.45
    b.breaker.rotation.x = -sway + back * 0.35 - down * 0.35 - slack * 0.75
    b.breaker.position.set(0, 0.3 + beats * 0.012, 0.62 - beats * 0.004)
    b.claw.rotation.set(sway - m.after * 0.2 - back * 0.3 + down * 0.5 + slack * 0.7, 0, 0)
    b.grab.rotation.x = -sway * 2 - back * 0.3 - down * 0.25 + slack * 0.5
  },
}
const foot: Foot = { z: 0, y: 0, down: 0 }
/** The bars of a track, that look the same each time one has come to where the next was. */
const wrap = (at: number) => ((at % BAR_EVERY) + BAR_EVERY) % BAR_EVERY
