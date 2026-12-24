// How a body moves: a person's and a zombie's, on the same bones (figure.ts). What it does lies in three layers, one over
// another: how it goes (its steps, gait.ts, or its rest); what it is doing (a swing, a shot, a claw, a hand put out),
// told as a few poses it is drawn to one after another; and what is done to it (a blow, a hard landing). No part of it
// ever stops dead: each is drawn on from the place and the speed it has, and only nears its rest.

import { ANKLE_H, LEG_H, SHIN_L, THIGH_L, type Bones } from './figure'
import { footAt, runOf, type Foot } from './gait'
import { gearOf, type GearKind } from './gear'
import type { HeldKind } from './net'
import type { ZombieKind } from './zombies'

const { abs, acos, atan2, cos, exp, hypot, max, min, PI, sin } = Math

/**
 * What of a body is moved (units, rad). `…Pitch`: over to the front; `…Yaw`: to the left; `…Roll`: over to the right.
 * An arm: how far it is raised to the front, and held out from the side; an elbow, a knee: how far it is bent. `grip`: how
 * what is in the hand is turned, from along the arm. `swell`: how far what hangs on the trunk is blown up.
 */
const JOINTS = ['hipX', 'hipY', 'hipZ', 'hipPitch', 'hipYaw', 'hipRoll', 'chestPitch', 'chestYaw', 'chestRoll', 'headPitch', 'headYaw', 'headRoll', 'armR', 'outR', 'elbowR', 'armL', 'outL', 'elbowL', 'grip', 'swell'] as const
type Joint = (typeof JOINTS)[number]
const N = JOINTS.length
const J = Object.fromEntries(JOINTS.map((n, i) => [n, i])) as Record<Joint, number>
type Pose = Partial<Record<Joint, number>>
/** A pose a body is drawn to for `s` seconds, so hard (1/s). */
type Beat = { s: number; k: number; pose: Pose }

const mix = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (v: number, least: number, most: number) => max(least, min(most, v))
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1)
  return k * k * (3 - 2 * k)
}
const turnOf = (a: number, b: number) => atan2(sin(b - a), cos(b - a))
/** How far over what topples is, `k` of the time it takes: ever faster. */
const toppled = (k: number) => 0.12 * k + 0.88 * k ** 2.5

// ── What they do ──

/** How what is in the hand is turned as the arm hangs, and in line with the arm. */
const GRIP_REST = 1.25
const GRIP_OUT = 2.6

/** What someone has in their hand, for how they hold it: nothing, what one hand swings, what takes both, a pistol, or a long gun; or a crate, in both hands before them. */
export type Hold = 'none' | 'light' | 'heavy' | 'pistol' | 'long' | 'crate'
/** How each is carried; `swayR` and `swayL`: how much of an arm's swing is left to it. */
type Carried = { armR: number; outR: number; elbowR: number; grip: number; armL: number; outL: number; elbowL: number; swayR: number; swayL: number }
const HANGS = { armR: 0.04, outR: 0.09, elbowR: 0.2, grip: GRIP_REST, armL: 0.04, outL: 0.09, elbowL: 0.2, swayR: 1, swayL: 1 }
const CARRIED: Record<Hold, Carried> = {
  none: HANGS,
  light: { ...HANGS, armR: 0.12, elbowR: 0.7, swayR: 0.6 },
  heavy: { ...HANGS, armR: 0.3, outR: 0.14, elbowR: 0.95, grip: 1.1, swayR: 0.35 },
  pistol: { ...HANGS, armR: 0.28, elbowR: 0.55, grip: 2.9, swayR: 0.35 },
  long: { armR: 0.12, outR: 0.12, elbowR: 1.15, grip: 3.3, armL: 0.75, outL: -0.42, elbowL: 0.6, swayR: 0.15, swayL: 0.15 },
  crate: { armR: 0.35, outR: 0.06, elbowR: 1.05, grip: GRIP_REST, armL: 0.35, outL: 0.06, elbowL: 1.05, swayR: 0.03, swayL: 0.03 },
}
const CARRIED_KEYS = Object.keys(HANGS) as (keyof Carried)[]

export const holdOf = (kind: HeldKind | null): Hold => {
  if (kind === 'crate') return kind
  const gear = kind && gearOf(kind)
  if (!gear) return 'none'
  if (gear.is === 'gun') return gear.isLong ? 'long' : 'pistol'
  return gear.is === 'weapon' && gear.hands === 2 ? 'heavy' : 'light'
}
/** How a weapon is swung: a fist, or something thrust, straight out; a wide one, across; any other, down from over the head. */
export type Swinging = 'jab' | 'thrust' | 'across' | 'down'
export const swingingOf = (kind: GearKind | null): Swinging => {
  const gear = kind && gearOf(kind)
  if (!gear || gear.is !== 'weapon') return 'jab'
  return kind === 'ram' ? 'thrust' : gear.isSharp || gear.most > 1 ? 'across' : 'down'
}
/**
 * A swing's poses: drawn back, through, and on past it. The arm and the wrist do it: the trunk goes with it only a little,
 * a heavy one's a little more, and the feet stay. `isBack`: the other way than the last. `isBoth`: with both hands to it.
 */
function swingOf(how: Swinging, kg: number, isBack: boolean, isBoth: boolean): Beat[] {
  const heavy = min(1, kg / 4)
  const back = { s: 0.06 + heavy * 0.09, k: 46 - heavy * 14 }
  const through = { s: 0.12 + heavy * 0.05, k: 44 - heavy * 12 }
  const on = { s: 0.1 + heavy * 0.12, k: 16 }
  /** How far the trunk turns either way, and bends into it (rad). */
  const turn = 0.05 + heavy * 0.13
  const bend = 0.05 + heavy * 0.2
  if (how === 'jab') {
    // (Right, then left.)
    const [a, b] = isBack ? (['L', 'R'] as const) : (['R', 'L'] as const)
    const side = isBack ? -1 : 1
    const guard = { [`arm${b}`]: 0.75, [`elbow${b}`]: 1.9, [`out${b}`]: -0.1 }
    // (Out and back at once: the next is not long in coming.)
    return [
      { s: 0.04, k: 60, pose: { ...guard, [`arm${a}`]: 0.5, [`elbow${a}`]: 2.1, [`out${a}`]: 0.12, chestYaw: -0.08 * side } },
      { s: 0.085, k: 68, pose: { ...guard, [`arm${a}`]: 1.5, [`elbow${a}`]: 0.05, [`out${a}`]: -0.18, chestYaw: 0.14 * side, chestPitch: 0.07, hipZ: 0.03 } },
      { s: 0.14, k: 30, pose: { ...guard, [`arm${a}`]: 0.75, [`elbow${a}`]: 1.8, [`out${a}`]: -0.05, chestYaw: 0 } },
    ]
  }
  if (how === 'thrust')
    return [
      { ...back, pose: { armR: 0.1, elbowR: 1.35, armL: 0.5, elbowL: 1.1, outL: -0.5, grip: 2.9, chestYaw: -0.12, chestPitch: 0, hipZ: -0.05, hipY: -0.04 } },
      { ...through, pose: { armR: 1.25, elbowR: 0.25, armL: 1.4, elbowL: 0.1, outL: -0.5, grip: 2.95, chestYaw: 0.06, chestPitch: 0.24, hipZ: 0.1, hipY: -0.06 } },
      { ...on, pose: { armR: 0.9, elbowR: 0.6, armL: 1, elbowL: 0.5, outL: -0.5, grip: 2.9, chestPitch: 0.14, hipZ: 0.05 } },
    ]
  const both = (armL: number, elbowL: number, outL: number): Pose => (isBoth ? { armL, elbowL, outL } : { armL: 0.2, elbowL: 0.6, outL: 0.18 })
  if (how === 'across') {
    if (isBack)
      return [
        { ...back, pose: { armR: 1.35, outR: -1.05, elbowR: 1.2, grip: 2, ...both(1.2, 0.9, 0.3), chestYaw: turn } },
        { ...through, pose: { armR: 1.3, outR: 0.75, elbowR: 0.1, grip: GRIP_OUT, ...both(1.15, 0.35, -0.8), chestYaw: -turn, chestPitch: bend } },
        { ...on, pose: { armR: 0.95, outR: 1, elbowR: 0.45, grip: 2.2, chestYaw: -turn, chestPitch: bend * 0.6 } },
      ]
    return [
      { ...back, pose: { armR: 1.6, outR: 1.1, elbowR: 1.2, grip: 1.8, ...both(1.4, 0.7, -0.95), chestYaw: -turn } },
      { ...through, pose: { armR: 1.25, outR: -0.75, elbowR: 0.12, grip: GRIP_OUT, ...both(1.1, 0.5, 0.15), chestYaw: turn, chestPitch: bend } },
      { ...on, pose: { armR: 0.85, outR: -0.95, elbowR: 0.6, grip: 2.2, chestYaw: turn, chestPitch: bend * 0.6 } },
    ]
  }
  const aside = isBack ? -1 : 1
  return [
    { ...back, pose: { armR: 2.6, outR: 0.12 * aside, elbowR: 1.25, grip: 1.7, ...both(2.5, 1.1, -0.35), chestYaw: -turn * aside, chestPitch: -bend * 0.4 } },
    { ...through, pose: { armR: 0.95, outR: -0.15 * aside, elbowR: 0.1, grip: GRIP_OUT, ...both(0.95, 0.2, -0.45), chestYaw: turn * aside, chestPitch: bend, hipY: -heavy * 0.05 } },
    { ...on, pose: { armR: 0.55, outR: -0.25 * aside, elbowR: 0.3, grip: 2.2, chestYaw: turn * aside, chestPitch: bend * 0.8, hipY: -heavy * 0.04 } },
  ]
}
/** A gun held out, so its barrel is level: the hand turns as much back as the arm goes up. */
const level = (arm: number, elbow: number) => ({ armR: arm, elbowR: elbow, grip: PI / 2 + arm + elbow })
const AIMED: Record<'pistol' | 'long', Pose> = {
  pistol: { ...level(1.42, 0.12), outR: -0.2, armL: 1.38, outL: -0.42, elbowL: 0.25, headPitch: 0.05, chestPitch: 0, hipPitch: 0 },
  long: { ...level(0.85, 0.85), outR: 0.05, armL: 1.3, outL: -0.5, elbowL: 0.2, headPitch: 0.1, headRoll: 0.12, chestPitch: 0, hipPitch: 0 },
}
/** A gun being filled: the left hand to it and away, over and over. */
const FILLS: Pose[] = [
  { armR: 0.75, elbowR: 0.9, grip: 2.9, outR: -0.1, armL: 0.75, outL: -0.6, elbowL: 0.9, headPitch: 0.35, chestPitch: 0.08 },
  { armR: 0.75, elbowR: 0.95, grip: 3, outR: -0.1, armL: 0.15, outL: -0.1, elbowL: 1.3, headPitch: 0.35, chestPitch: 0.08 },
]
const FILL_BEAT_S = 0.34
/** Something eaten or drunk: what is in the right hand to the mouth, and a little down from it, over and over; or put on oneself, both hands to the left arm. */
const BITES: Pose[] = [
  { armR: 0.92, elbowR: 2.05, outR: -0.5, grip: 2.6, chestYaw: 0.32, headPitch: 0.06, chestPitch: 0 },
  { armR: 0.66, elbowR: 1.75, outR: -0.45, grip: 2.35, chestYaw: 0.28, headPitch: 0.18, chestPitch: 0.03 },
]
const TREATS: Pose[] = [
  { armR: 0.7, elbowR: 1.5, outR: -0.62, grip: 2.4, armL: 0.75, elbowL: 1.35, outL: -0.3, headPitch: 0.42, chestPitch: 0.1 },
  { armR: 0.95, elbowR: 1.1, outR: -0.55, grip: 2.4, armL: 0.7, elbowL: 1.45, outL: -0.3, headPitch: 0.42, chestPitch: 0.1 },
]
const BITE_S = 0.42
/** Something picked up in passing: down to it with the left hand, and up with it. */
const PICK_UP: Beat[] = [
  { s: 0.15, k: 24, pose: { armL: 0.95, elbowL: 0.12, outL: 0.05, chestPitch: 0.55, chestYaw: -0.4, chestRoll: -0.12, hipY: -0.17, headPitch: 0.1 } },
  { s: 0.16, k: 15, pose: { armL: 0.8, elbowL: 1.5, outL: -0.25, chestPitch: 0.16, chestYaw: -0.1, hipY: -0.05 } },
]

// ── How the zombies go ──

/**
 * `knee`: how low it goes on bent knees; `stoop` and `head`: how far its trunk hangs over and its head after it; `loll`: its
 * head to one side; `sway`: how far it rocks over each foot; `lurch`: how far it falls into every other step; `lift`: how high
 * each foot goes, of a person's; `swing`: its arms with its steps; `twitch`: what never leaves it still. `hang`: its arms as it
 * wanders, and `reach`, out for someone: the right, its elbow, the left, its elbow, and how far apart. `wide`: its feet.
 */
type Manner = { knee: number; stoop: number; head: number; loll: number; sway: number; lurch: number; lift: readonly [number, number]; swing: number; twitch: number; hang: readonly number[]; reach: readonly number[]; wide: number }
const MANNERS: Record<Exclude<ZombieKind, 'crawler'>, Manner> = {
  walker: { knee: 0.025, stoop: 0.2, head: 0.22, loll: 0.24, sway: 0.09, lurch: 0.16, lift: [0.9, 0.2], swing: 0.22, twitch: 0.6, hang: [0.16, 0.25, 0.02, 0.4, 0.1], reach: [1.35, 0.2, 1.05, 0.6, 0.04], wide: 0.015 },
  runner: { knee: 0.06, stoop: 0.3, head: -0.16, loll: 0.08, sway: 0.05, lurch: 0.05, lift: [1.1, 1], swing: 0.75, twitch: 1.6, hang: [0.35, 0.7, 0.2, 0.9, 0.14], reach: [0.75, 0.9, 0.7, 0.95, 0.16], wide: 0 },
  bloater: { knee: 0.03, stoop: -0.08, head: 0.2, loll: 0.1, sway: 0.17, lurch: 0.03, lift: [0.5, 0.5], swing: 0.18, twitch: 0.3, hang: [0.1, 0.35, 0.05, 0.3, 0.42], reach: [0.95, 0.5, 0.85, 0.65, 0.34], wide: 0.06 },
  spitter: { knee: 0.06, stoop: 0.5, head: -0.42, loll: 0.1, sway: 0.06, lurch: 0.08, lift: [0.8, 0.6], swing: 0.12, twitch: 0.9, hang: [0.45, 1.1, 0.35, 1.25, 0.1], reach: [0.95, 0.95, 0.75, 1.15, 0.12], wide: 0.01 },
  screamer: { knee: 0, stoop: -0.03, head: 0.12, loll: 0.42, sway: 0.07, lurch: 0.02, lift: [0.4, 0.4], swing: 0.08, twitch: 1.3, hang: [-0.12, 0.05, -0.05, 0.1, 0.06], reach: [0.75, 1.05, 0.5, 1.3, 0.2], wide: -0.02 },
  riot: { knee: 0.045, stoop: 0.12, head: 0.12, loll: 0.06, sway: 0.08, lurch: 0.07, lift: [0.7, 0.45], swing: 0.2, twitch: 0.35, hang: [0.2, 0.5, 0.12, 0.45, 0.2], reach: [1.2, 0.55, 0.85, 1, 0.1], wide: 0.035 },
  brute: { knee: 0.07, stoop: 0.3, head: -0.12, loll: 0.05, sway: 0.13, lurch: 0.06, lift: [0.8, 0.8], swing: 0.45, twitch: 0.3, hang: [0.25, 0.45, 0.15, 0.4, 0.3], reach: [0.85, 0.7, 0.7, 0.8, 0.28], wide: 0.03 },
}
/** Its blow lands so soon after it is let go (s), and its arms are through it so long. */
const LAND_S = 0.11
const THROUGH_S = 0.2
type Blow = 'strike' | 'spit' | 'burst' | 'scream'
/** A blow's poses: drawn back until just before it lands, at `s`; through; and on. */
function blowOf(kind: ZombieKind, what: Blow, s: number): Beat[] {
  const wind = max(0.05, s - LAND_S)
  const both = (back: Pose, through: Pose, k = 13): Beat[] => [{ s: wind, k, pose: back }, { s: THROUGH_S, k: 40, pose: through }]
  if (what === 'scream') return [{ s: 0.16, k: 16, pose: { chestPitch: 0.35, headPitch: 0.4, armR: 0.3, armL: 0.3, elbowR: 1.4, elbowL: 1.4, hipY: -0.06 } }, { s: s + 0.35, k: 15, pose: { chestPitch: -0.42, headPitch: -0.6, headRoll: 0, armR: 0.25, armL: 0.25, outR: 1.05, outL: 1.05, elbowR: 0.7, elbowL: 0.7, hipZ: 0.05 } }]
  if (what === 'burst') return [{ s: s + 0.2, k: 4.5, pose: { swell: 1, armR: 0.3, armL: 0.3, outR: 1, outL: 1, chestPitch: -0.3, headPitch: -0.35, hipY: -0.03 } }]
  if (what === 'spit') return both({ chestPitch: -0.32, headPitch: -0.55, armR: 0.1, armL: 0.1, elbowR: 1.5, elbowL: 1.5, swell: 0.9, hipZ: -0.05 }, { chestPitch: 0.62, headPitch: -0.3, armR: -0.3, armL: -0.3, elbowR: 0.5, elbowL: 0.5, swell: 0, hipZ: 0.1 })
  if (kind === 'crawler') return both({ chestPitch: -0.62, headPitch: -0.6, armR: 3.1, elbowR: 0.8, armL: 2.2, elbowL: 0.4 }, { chestPitch: -0.22, headPitch: -0.7, armR: 2.55, elbowR: 0, armL: 2.3, elbowL: 0.4 })
  if (kind === 'brute') return both({ armR: 2.85, armL: 2.8, outR: 0.12, outL: 0.12, elbowR: 0.95, elbowL: 0.95, chestPitch: -0.22, headPitch: -0.1, hipY: 0.03, hipZ: -0.08 }, { armR: 0.75, armL: 0.75, outR: -0.12, outL: -0.12, elbowR: 0.1, elbowL: 0.1, chestPitch: 0.62, headPitch: -0.35, hipY: -0.16, hipZ: 0.14 }, 11)
  if (kind === 'runner') return both({ armR: 1.1, armL: 0.9, outR: 0.5, outL: 0.5, elbowR: 1.7, elbowL: 1.7, chestPitch: 0.1, headPitch: -0.2, hipY: -0.11, hipZ: -0.06 }, { armR: 1.6, armL: 1.45, outR: -0.15, outL: -0.15, elbowR: 0.05, elbowL: 0.05, chestPitch: 0.5, headPitch: -0.45, hipY: -0.05, hipZ: 0.2 }, 16)
  if (kind === 'riot') return both({ armR: 2.5, outR: 0.5, elbowR: 1.2, armL: 1, elbowL: 1.5, chestYaw: -0.6, chestPitch: -0.08, hipZ: -0.05 }, { armR: 0.8, outR: -0.35, elbowR: 0.1, armL: 0.6, elbowL: 1.4, chestYaw: 0.55, chestPitch: 0.4, hipY: -0.08, hipZ: 0.12 })
  return both({ armR: 2.25, outR: 0.55, elbowR: 0.95, armL: 1.5, elbowL: 0.5, chestYaw: -0.5, chestPitch: -0.1, headPitch: -0.2, headRoll: 0, hipZ: -0.05 }, { armR: 0.85, outR: -0.45, elbowR: 0.1, armL: 1.15, elbowL: 0.15, chestYaw: 0.5, chestPitch: 0.42, headPitch: -0.3, headRoll: 0, hipZ: 0.14, hipY: -0.04 })
}

/** How soon a body faces where it means to (1/s), and as it strikes; how soon its hands are to what they now hold. */
const TURN_K = 15
const STRIKE_TURN_K = 34
const CARRY_K = 15
/** A swing goes to one side of where they face by the arms, the trunk and the head: how much of the way each; as far as this at most (rad), as soon as this (1/s). */
export const SWING_SIDE = 0.9
const SIDE_ARMS = 0.8
const SIDE_CHEST = 0.2
const SIDE_HEAD = 0.5
const SIDE_K = 30
/** How soon it is out of what it did (1/s). */
const LET_GO_K = 9
/** What is done to it: how it springs back (1/s), and how soon that dies away (of 1: not at all past its rest). */
const SPRING_K = 15
const SPRING_DAMP = 0.62
/** What hangs on the trunk does so more slowly. */
const LOOSE_K = 13
const LOOSE_DAMP = 0.28
/** Someone who turns where they stand takes steps to it: as long as this for each rad a second, this at most (units). */
const SHUFFLE = 0.055
const SHUFFLE_MAX = 0.3
/** On a seat: the hips so high over it, and the feet so far before them (units). On their back: the hips so high over what they lie on. */
const SEAT_T = 0.09
const SEAT_FOOT = 0.42
const BACK_T = 0.12
/** A dead one is down in so long (s), and comes up from the ground once more, so far (of a quarter turn), for so long (s). */
const TOPPLE_S = 0.62
const BOUNCE = 0.045
const BOUNCE_S = 0.2
/** One knocked down gets up again in so long (s): the last of the time it is down for. */
export const GET_UP_S = 0.9
/** Thrown, its middle is off the ground so high (units), and for so long (s). */
const LOFT = 0.42
const LOFT_S = 0.5

export type Going = {
  /** Where it faces, and how fast it goes along x and z, and up (rad, units/s). */
  facing: number
  vx: number
  vz: number
  vy: number
  /** Its steps (gait.ts), and how far it is off the ground, 0 to 1. */
  stride: number
  step: number
  leap: number
  /** A zombie's: how far its arms are out for someone, 0 to 1; and, dead, for how long (s). */
  isAfter?: number
  deadS?: number | null
}

export class Motion {
  /** Where the body faces now: where it means to, a little late. */
  yaw = 0
  private yawV = 0
  private isNew = true
  private t: number
  private seed: number
  /** How fast it goes, evened, to its front and its left; and how fast that grows. */
  private front = 0
  private left = 0
  private more = 0
  /** Turning where it stands: how far along its steps, and how long each. */
  private shuffle = 0
  private shuffleStep = 0
  private isAir = false
  private fallV = 0
  // Each joint's pose; what it is doing, how fast that goes, how much of it is seen; and what is done to it.
  private pose = new Float32Array(N)
  private act = new Float32Array(N)
  private actV = new Float32Array(N)
  private part = new Float32Array(N)
  private partV = new Float32Array(N)
  private hit = new Float32Array(N)
  private hitV = new Float32Array(N)
  private isHit = false
  private isActing = false
  private to = new Float32Array(N)
  private isIn = new Uint8Array(N)
  private beats: Beat[] = []
  private uses: Beat[] | null = null
  private fills: Beat[] | null = null
  /** On a seat whose top is so high over the floor (units), or, null, on their back where the body is put; and how far, 0 to 1. */
  rest: { seatH: number | null; k: number } | null = null
  private beat = -1
  private beatS = 0
  private swings = 0
  /** The way of the swing under way; null: none. How far to the left of the front the arms are for it (rad), and how fast that goes. */
  private way: number | null = null
  private side = 0
  private sideV = 0
  private hold: Hold = 'none'
  private carried: Carried = { ...HANGS }
  private carriedV: Carried = { armR: 0, outR: 0, elbowR: 0, grip: 0, armL: 0, outL: 0, elbowL: 0, swayR: 0, swayL: 0 }
  private loose = { x: 0, xV: 0, z: 0, zV: 0, upV: 0 }
  private feet: [Foot & { x: number }, Foot & { x: number }] = [{ x: 0, z: 0, y: 0, down: 0 }, { x: 0, z: 0, y: 0, down: 0 }]
  private isMirrored: boolean
  /** The way a dead one falls: on its face (1), or on its back (−1); and how. */
  private fallWay = 0
  /** Knocked off its feet: for how long (s), when it begins to get up, how high it was thrown (0 to 1), and whether it has come down. */
  private floored: { s: number; upAt: number; loft: number; hasLanded: boolean } | null = null

  /** `kind`: of zombie; null: a person. `seed`: no two alike. */
  constructor(
    private kind: ZombieKind | null,
    seed: number,
  ) {
    const part = sin(seed * 12.9898) * 43758.5453
    this.seed = part - Math.floor(part)
    this.t = this.seed * 100
    this.isMirrored = !!kind && this.seed > 0.5
  }

  // ── What they are told to do ──

  /** What is in the hand from now on. */
  holds(hold: Hold) {
    this.hold = hold
  }
  /** What they hold swung, that way (rad, in the world), with one hand or both. */
  swing(how: Swinging, kg: number, way: number, isBoth = false) {
    this.play(swingOf(how, kg, this.swings++ % 2 === 1, isBoth))
    this.way = way
  }
  /** The gun they hold out, and its kick; let down again after so long (s). */
  shoot(s: number, kick: number) {
    this.play([{ s, k: 34, pose: AIMED[this.hold === 'long' ? 'long' : 'pistol'] }])
    this.push('armR', 5 * kick)
    this.push('armL', 4.5 * kick)
    this.push('chestPitch', -2.2 * kick)
    this.push('headPitch', -1.5 * kick)
    this.push('hipZ', -0.35 * kick)
  }
  reload(s: number) {
    this.play((this.fills = Array.from({ length: max(1, Math.round(s / FILL_BEAT_S)) }, (_, i) => ({ s: FILL_BEAT_S, k: 17, pose: FILLS[i % 2] }))))
  }
  /** And no more of it. */
  stopReload() {
    if (this.beats === this.fills) this.stop()
  }
  /** Something to be eaten (`isSwallowed`) or put on themselves, for so long (s). */
  use(s: number, isSwallowed: boolean) {
    const poses = isSwallowed ? BITES : TREATS
    this.play((this.uses = Array.from({ length: max(1, Math.ceil(s / BITE_S)) }, (_, i) => ({ s: BITE_S, k: 13, pose: poses[i % 2] }))))
  }
  /** And no more of it; whatever else they are at by now goes on. */
  stopUse() {
    if (this.beats === this.uses) this.stop()
  }
  pickUp() {
    if (this.beat < 0) this.play(PICK_UP)
  }
  /** One of them raises its arms to a blow that lands in `s`. */
  blow(what: Blow, s: number) {
    if (this.kind) this.play(blowOf(this.kind, what, s))
  }
  /** What it was at is broken off. */
  stop() {
    this.beats = []
    this.beat = -1
    this.way = null
    this.isIn.fill(0)
  }
  /** Struck, the way (x, z) goes in the world, so hard (1: a good blow). */
  strike(x: number, z: number, k: number) {
    const [s, c] = [sin(this.yaw), cos(this.yaw)]
    const [front, left] = [x * s + z * c, x * c - z * s]
    if (k > 0 && !this.floored) this.fallWay = front > 0.2 ? 1 : -1
    this.push('chestPitch', 10 * front * k)
    this.push('chestRoll', -8 * left * k)
    this.push('chestYaw', (this.seed > 0.5 ? 4 : -4) * k)
    this.push('headPitch', 8 * front * k)
    this.push('headRoll', -8 * left * k)
    this.push('hipZ', 1.4 * front * k)
    this.push('hipX', 1.2 * left * k)
    this.push('hipY', -1.2 * k)
    for (const side of ['R', 'L'] as const) this.push(`out${side}`, 7 * k), this.push(`arm${side}`, 5 * -front * k), this.push(`elbow${side}`, 5 * k)
  }
  /** Knocked off its feet, the way (x, z) goes in the world: up again in `s`. `loft`: how high it is thrown, 0 to 1. */
  knock(x: number, z: number, s: number, loft = 0) {
    const upAt = max(TOPPLE_S, s - GET_UP_S)
    this.stop()
    const f = this.floored
    // (Down already, it stays there longer; half up, it falls from where it is.)
    if (f && f.s < f.upAt) return void (f.upAt = max(f.upAt, f.s + upAt - TOPPLE_S))
    const v = hypot(x, z) || 1
    if (!f) this.strike(x / v, z / v, 1)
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
    this.over = this.limp = this.give = 0
  }
  get isFloored() {
    return !!this.floored
  }
  /** How far over it is, 0 to 1; and whether on its face. */
  get lying() {
    return { over: this.over, isOnFace: this.fallWay > 0 }
  }
  /** Knocked down, it meets the ground now. */
  lands() {
    const f = this.floored
    if (!f || f.hasLanded || f.s < TOPPLE_S) return false
    return (f.hasLanded = true)
  }
  private push(joint: Joint, v: number) {
    this.hitV[J[joint]] += v
    this.isHit = true
  }
  private play(beats: Beat[]) {
    this.beats = beats
    this.way = null
    this.beat = -1
    this.beatS = 0
    this.next()
  }
  private next() {
    this.beat++
    this.isIn.fill(0)
    const b = this.beats[this.beat]
    if (!b) return (this.way = null), (this.beat = -1)
    this.isActing = true
    for (const n in b.pose) {
      const i = J[n as Joint]
      this.isIn[i] = 1
      this.to[i] = b.pose[n as Joint]!
      // (From where it is: nothing of what it last did is seen any more.)
      if (this.part[i] < 0.01) (this.act[i] = this.pose[i]), (this.actV[i] = 0)
    }
  }

  // ── Each frame ──

  step(dt: number, o: Going) {
    this.t += dt
    if (this.isNew) (this.yaw = o.facing), (this.isNew = false)
    this.turn(dt, o)
    this.goAt(dt, o)
    const isDead = o.deadS !== undefined && o.deadS !== null
    if (this.kind === 'crawler') this.crawl(o)
    else this.go(dt, o)
    // (Whatever the trunk turns to, the eyes stay on what is before it.)
    const p = this.pose
    const facing = p[J.hipYaw] + p[J.chestYaw]
    this.doing(dt)
    this.aside(dt)
    p[J.headYaw] -= (p[J.hipYaw] + p[J.chestYaw] - facing) * 0.8
    this.done(dt)
    if (this.floored) this.down(dt, this.floored, isDead)
    else if (isDead) this.fall(o.deadS!)
    this.hang(dt)
  }
  private turn(dt: number, o: Going) {
    const k = this.beat >= 0 && !this.kind && this.way === null ? STRIKE_TURN_K : this.kind ? TURN_K * 0.7 : TURN_K
    const off = turnOf(this.yaw, o.facing)
    // (Drawn there as by a spring that does not swing: exact, however long the frame.)
    const e = exp(-k * dt)
    const pull = this.yawV - k * off
    this.yaw += off - (off - pull * dt) * e
    this.yawV = (this.yawV - k * pull * dt) * e
  }
  private goAt(dt: number, o: Going) {
    const [s, c] = [sin(this.yaw), cos(this.yaw)]
    const e = 1 - exp(-dt * 12)
    const front = mix(this.front, o.vx * s + o.vz * c, e)
    this.more = mix(this.more, dt ? (front - this.front) / dt : 0, 1 - exp(-dt * 9))
    this.front = front
    this.left = mix(this.left, o.vx * c - o.vz * s, e)
    const turning = min(SHUFFLE_MAX, abs(this.yawV) * SHUFFLE)
    this.shuffleStep = mix(this.shuffleStep, o.step > 0.1 || turning < 0.06 ? 0 : turning, 1 - exp(-dt * 10))
    if (this.shuffleStep > 0.01) this.shuffle += dt * 13
    // Off the ground, and down on it again: the knees take it.
    if (o.leap > 0.6) (this.isAir = true), (this.fallV = min(this.fallV, o.vy))
    else if (this.isAir) {
      const k = min(1.6, -this.fallV / 6)
      this.isAir = false
      this.fallV = 0
      this.push('hipY', -3.4 * k)
      this.push('chestPitch', 4 * k)
      this.push('headPitch', 2.5 * k)
      this.push('outR', 3 * k)
      this.push('outL', 3 * k)
    }
  }

  /** On its feet: how they go, and all of it with them. */
  private go(dt: number, o: Going) {
    const { pose: p, t, seed } = this
    const manner = this.kind && this.kind !== 'crawler' ? MANNERS[this.kind] : null
    const isShuffle = o.step < 0.12 && this.shuffleStep > o.step
    const at = isShuffle ? this.shuffle : o.stride + (this.isMirrored ? PI : 0)
    const step = max(o.step, this.shuffleStep)
    const run = manner && this.kind !== 'runner' ? 0 : runOf(step)
    const isIn = min(1, step / 0.6)
    const after = o.isAfter ?? 0
    const v = max(0.01, hypot(this.front, this.left))
    // The way the feet go, to the front and the left (turning, to the front).
    const [wayZ, wayX] = isShuffle || v < 0.15 ? [1, 0] : [this.front / v, this.left / v]
    const [s, c] = [sin(at), cos(at)]
    const still = 1 - isIn

    for (const side of [0, 1] as const) {
      const f = this.feet[side]
      footAt(at, side, step, f, manner ? manner.lift[side] : 1)
      const out = (side ? 1 : -1) * ((manner?.wide ?? 0) + 0.018 * still)
      f.x = f.z * wayX + out
      f.z = f.z * wayZ + (side ? 0.045 : -0.035) * still
      f.down *= wayZ
      // (What drags does so on its toes.)
      if (manner && manner.lift[side] < 0.3) f.down += (f.y > 0.001 ? 0.35 : 0) * isIn * smooth(0, 0.03, f.y)
    }

    const breath = sin(t * (manner ? 1.1 : 1.7))
    const slow = sin(t * 0.43 + seed * 9)
    const sway = (manner?.sway ?? 0.045) * isIn
    const knee = 0.003 + (manner?.knee ?? 0) * (0.45 + 0.55 * isIn)
    p[J.hipX] = -s * (0.024 + (manner ? manner.sway * 0.35 : 0)) * isIn * (1 - run * 0.6) + slow * 0.02 * still
    p[J.hipY] = -knee - isIn * (mix(0.045 + 0.022 * cos(2 * (at - 0.19)), 0.075 + 0.05 * cos(2 * (at - 1.07)), run)) - abs(slow) * 0.004 * still
    p[J.hipZ] = 0
    p[J.hipYaw] = c * mix(0.09, 0.17, run) * isIn * wayZ
    p[J.hipPitch] = 0.02 * isIn + 0.12 * run
    p[J.hipRoll] = -s * sway * 0.7 - slow * 0.025 * still
    const lean = clamp(this.more * 0.014, -0.16, 0.2)
    const bank = -clamp(this.yawV * this.front * 0.011, -0.2, 0.2)
    p[J.chestPitch] = breath * 0.014 + 0.05 * isIn + 0.17 * run + lean
    p[J.chestYaw] = -c * mix(0.16, 0.42, run) * isIn * wayZ
    p[J.chestRoll] = s * sway * 0.55 + slow * 0.03 * still + bank
    // The head goes ahead of the body into a turn, and the eyes keep level.
    const ahead = clamp(turnOf(this.yaw, o.facing), -0.9, 0.9)
    p[J.chestYaw] += ahead * 0.3
    const about = still * (0.35 * sin(t * 0.31 + seed * 20) * smooth(0.2, 0.9, sin(t * 0.23 + seed * 7)))
    p[J.headYaw] = ahead * 0.45 - (p[J.hipYaw] + p[J.chestYaw] - ahead * 0.3) * 0.85 + about
    p[J.headPitch] = -(p[J.chestPitch] + p[J.hipPitch]) * 0.7 + 0.02
    p[J.headRoll] = -(p[J.chestRoll] + p[J.hipRoll]) * 0.7
    p[J.swell] = 0

    // Each arm goes against the leg of its side, a little after it, and bends as it comes forward.
    const late = cos(at - 0.22)
    if (manner) this.lumber(manner, late, s, isIn, after, step)
    else {
      this.carry(dt)
      const h = this.carried
      const far = mix(0.46, 0.85, run) * isIn * wayZ
      const bend = mix(0.12, 1.05, run) * isIn
      const [r, l] = [-late * far, late * far]
      p[J.armR] = h.armR + r * h.swayR + 0.12 * run
      p[J.elbowR] = h.elbowR + (bend + max(0, r) * 0.5) * h.swayR
      p[J.outR] = h.outR + 0.05 * run + breath * 0.012
      p[J.armL] = h.armL + l * h.swayL + 0.12 * run
      p[J.elbowL] = h.elbowL + (bend + max(0, l) * 0.5) * h.swayL
      p[J.outL] = h.outL + 0.05 * run + breath * 0.012
      p[J.grip] = h.grip
    }
    if (this.rest) this.settle(this.rest.seatH, this.rest.k, breath)
    if (o.leap > 0.001) this.fly(o)
  }
  /** One of them: how it lurches, and its arms. */
  private lumber(m: Manner, late: number, s: number, isIn: number, after: number, step: number) {
    const { pose: p, t, seed } = this
    const is = (a: number, b: number) => mix(a, b, after)
    // (It falls into the step on its good foot, and drags the other after.)
    const fallen = max(0, s) ** 2 * isIn
    const twitch = m.twitch * (sin(t * 7.3 + seed * 40) * sin(t * 2.1 + seed * 11)) ** 3
    const drift = sin(t * 1.35 + seed * 30)
    const run = this.kind === 'runner' ? smooth(0.9, 1.4, step) : 0
    p[J.hipY] -= fallen * m.lurch * 0.16
    p[J.hipX] -= fallen * m.lurch * 0.12
    p[J.chestPitch] += m.stoop * is(1, 0.85) + fallen * m.lurch + drift * 0.03 + run * 0.12
    p[J.chestRoll] += fallen * m.lurch * 0.6 + twitch * 0.12
    p[J.chestYaw] += drift * 0.05 + twitch * 0.1
    p[J.headPitch] = m.head * is(1, 0.2) - m.stoop * is(0.2, 0.75) - fallen * m.lurch * 0.5 + twitch * 0.1
    p[J.headRoll] = m.loll * is(1, 0.55) * (1 + drift * 0.25) - fallen * m.lurch * 0.4 + twitch * 0.25
    p[J.headYaw] = p[J.headYaw] * 0.6 + drift * 0.12 * (1 - after) + twitch * 0.2
    const [r, l] = [-late * m.swing * isIn, late * m.swing * isIn]
    // (Out for someone, the hands grope, one and then the other.)
    const grope = sin(t * 3.1 + seed * 17) * after * (1 - run)
    p[J.armR] = is(m.hang[0], m.reach[0]) + r * is(1, 0.35 + run) + grope * 0.14 + drift * 0.04
    p[J.elbowR] = max(0, is(m.hang[1], m.reach[1]) - grope * 0.16 + twitch * 0.35 + r * run * 0.4)
    p[J.armL] = is(m.hang[2], m.reach[2]) + l * is(1, 0.35 + run) - grope * 0.14 - drift * 0.04
    p[J.elbowL] = max(0, is(m.hang[3], m.reach[3]) + grope * 0.16 - twitch * 0.35 + l * run * 0.4)
    p[J.outR] = m.hang[4] + (m.reach[4] - m.hang[4]) * after + fallen * m.lurch * 0.5
    p[J.outL] = m.hang[4] + (m.reach[4] - m.hang[4]) * after + drift * 0.03
  }
  /** On its belly: one arm out and drawn in, then the other, and the legs after it. */
  private crawl(o: Going) {
    const { pose: p, t, seed } = this
    const at = o.stride
    const isIn = min(1, o.step / 0.6)
    const [s, c] = [sin(at), cos(at)]
    const drift = sin(t * 1.3 + seed * 30)
    const twitch = (sin(t * 6.1 + seed * 40) * sin(t * 1.9 + seed * 11)) ** 3
    // (It comes on as an arm is drawn in.)
    const heave = sin(2 * at - 0.5) * isIn
    p.fill(0)
    p[J.hipY] = -LEG_H + 0.15 + heave * 0.012
    p[J.hipZ] = -0.1 + heave * 0.05
    p[J.hipPitch] = 1.46
    p[J.hipRoll] = s * 0.12 * isIn
    p[J.hipYaw] = c * 0.13 * isIn
    p[J.chestPitch] = -0.3 - heave * 0.07 - (o.isAfter ?? 0) * 0.12 + drift * 0.02
    p[J.chestRoll] = -s * 0.2 * isIn + drift * 0.03
    p[J.chestYaw] = c * 0.12 * isIn
    p[J.headPitch] = -0.72 + heave * 0.12 + twitch * 0.2
    p[J.headRoll] = drift * 0.14 + twitch * 0.4
    p[J.headYaw] = -c * 0.16 * isIn + drift * 0.1
    for (const [side, way] of [['R', 1], ['L', -1]] as const) {
      const pull = c * way
      p[J[`arm${side}`]] = 2.25 + pull * 0.6 * isIn - drift * way * 0.05
      p[J[`elbow${side}`]] = 0.75 - pull * 0.6 * isIn
      p[J[`out${side}`]] = 0.3 + s * way * 0.16 * isIn
    }
    // Its legs trail, one still helping: of each, how far out it lies, and how far its knee is bent.
    const [a, b] = this.feet
    a.x = -0.12 - max(0, -c) * 0.35 * isIn
    b.x = 0.09 + s * 0.05 * isIn
    a.y = 0.12 + max(0, -c) * 0.7 * isIn
    b.y = 0.08 + max(0, c) * 0.1 * isIn
  }
  /** Off the ground: up with a knee before it, and down with both legs under it and its arms out. */
  private fly(o: Going) {
    const { pose: p } = this
    const k = o.leap
    const down = smooth(1, -5, o.vy)
    const [a, b] = this.feet
    a.z = mix(a.z, mix(0.3, 0.16, down), k)
    a.y = mix(a.y, mix(0.34, 0.14, down), k)
    b.z = mix(b.z, mix(-0.3, -0.12, down), k)
    b.y = mix(b.y, mix(0.16, 0.05, down), k)
    a.down = mix(a.down, 0.25, k)
    b.down = mix(b.down, 0.55, k)
    p[J.armR] = mix(p[J.armR], mix(1.2, 0.7, down), k * 0.85)
    p[J.armL] = mix(p[J.armL], mix(0.5, 0.75, down), k * 0.85)
    p[J.outR] = mix(p[J.outR], mix(0.3, 1.05, down), k)
    p[J.outL] = mix(p[J.outL], mix(0.4, 1.05, down), k)
    p[J.elbowR] = mix(p[J.elbowR], 0.6, k)
    p[J.elbowL] = mix(p[J.elbowL], 0.6, k)
    p[J.chestPitch] = mix(p[J.chestPitch], mix(-0.02, 0.2, down), k)
    p[J.hipY] = mix(p[J.hipY], 0.01, k)
  }
  /** On a seat, their hands on their knees; or on their back. */
  private settle(seatH: number | null, k: number, breath: number) {
    const { pose: p } = this
    const isBack = seatH === null
    const to = (n: Joint, v: number) => (p[J[n]] = mix(p[J[n]], v, k))
    to('hipX', 0)
    to('hipYaw', 0)
    to('hipRoll', 0)
    to('chestRoll', 0)
    to('hipY', (isBack ? BACK_T : seatH + SEAT_T) - LEG_H)
    to('hipPitch', isBack ? -PI / 2 : -0.12)
    to('chestPitch', breath * 0.02 + (isBack ? 0 : 0.04))
    to('headPitch', isBack ? 0.22 : 0.06)
    if (isBack) to('headYaw', 0.25), to('chestYaw', 0)
    for (const [side, i] of [['R', 0], ['L', 1]] as const) {
      const f = this.feet[i]
      f.z = mix(f.z, isBack ? THIGH_L + SHIN_L : SEAT_FOOT - i * 0.05, k)
      f.y = mix(f.y, isBack ? BACK_T - ANKLE_H : 0, k)
      f.down *= 1 - k
      f.x = mix(f.x, (i ? 1 : -1) * 0.03, k)
      to(`arm${side}`, isBack ? 0.1 : 0.42)
      to(`elbow${side}`, isBack ? 0.25 : 0.95)
      to(`out${side}`, isBack ? 0.16 : 0.02)
    }
  }
  private carry(dt: number) {
    const [h, v, to] = [this.carried, this.carriedV, CARRIED[this.hold]]
    const e = exp(-CARRY_K * dt)
    for (const n of CARRIED_KEYS) {
      const off = h[n] - to[n]
      if (abs(off) < 1e-4 && abs(v[n]) < 1e-3) continue
      const pull = v[n] + CARRY_K * off
      h[n] = to[n] + (off + pull * dt) * e
      v[n] = (v[n] - CARRY_K * pull * dt) * e
    }
  }

  /** What it is doing, over how it goes. */
  private doing(dt: number) {
    if (!this.isActing) return
    if (this.beat >= 0 && (this.beatS += dt) > this.beats[this.beat].s) (this.beatS = 0), this.next()
    const k = this.beat >= 0 ? this.beats[this.beat].k : LET_GO_K
    const { act, actV, part, partV, to, isIn, pose } = this
    let isSeen = this.beat >= 0
    for (let i = 0; i < N; i++) {
      if (!isIn[i] && part[i] < 1e-4) continue
      const kPart = isIn[i] ? k * 1.4 : min(k, LET_GO_K)
      const ePart = exp(-kPart * dt)
      const offPart = part[i] - isIn[i]
      const pullPart = partV[i] + kPart * offPart
      part[i] = isIn[i] + (offPart + pullPart * dt) * ePart
      partV[i] = (partV[i] - kPart * pullPart * dt) * ePart
      const e = exp(-k * dt)
      // (Let go, it goes on as it went, slower and slower.)
      const off = isIn[i] ? act[i] - to[i] : 0
      const pull = actV[i] + k * off
      act[i] += (off + pull * dt) * e - off
      actV[i] = (actV[i] - k * pull * dt) * e
      if (part[i] > 1e-4) isSeen = true
      else part[i] = partV[i] = 0
      pose[i] = mix(pose[i], act[i], part[i])
    }
    this.isActing = isSeen
  }
  /** A swing to one side of where they face. */
  private aside(dt: number) {
    const to = this.way === null ? 0 : clamp(turnOf(this.yaw, this.way), -SWING_SIDE, SWING_SIDE)
    if (!to && abs(this.side) < 1e-4 && abs(this.sideV) < 1e-3) return
    const k = this.way === null ? LET_GO_K : SIDE_K
    const e = exp(-k * dt)
    const off = this.side - to
    const pull = this.sideV + k * off
    this.side = to + (off + pull * dt) * e
    this.sideV = (this.sideV - k * pull * dt) * e
    const p = this.pose
    p[J.outR] -= this.side * SIDE_ARMS
    p[J.outL] += this.side * SIDE_ARMS
    p[J.chestYaw] += this.side * SIDE_CHEST
    p[J.headYaw] += this.side * SIDE_HEAD
  }
  /** What is done to it, over all. */
  private done(dt: number) {
    if (!this.isHit) return
    const { hit, hitV, pose } = this
    let isLeft = false
    // (In short steps: a spring that swings goes wild in long ones.)
    const n = max(1, Math.ceil(dt / 0.012))
    const d = dt / n
    for (let i = 0; i < N; i++) {
      if (!hit[i] && !hitV[i]) continue
      for (let q = 0; q < n; q++) {
        hitV[i] += (-SPRING_K * SPRING_K * hit[i] - 2 * SPRING_DAMP * SPRING_K * hitV[i]) * d
        hit[i] += hitV[i] * d
      }
      if (abs(hit[i]) < 1e-4 && abs(hitV[i]) < 1e-3) hit[i] = hitV[i] = 0
      else isLeft = true
      pose[i] += clamp(hit[i], -1.2, 1.2)
    }
    this.isHit = isLeft
  }
  /** What hangs on the trunk comes after it. */
  private hang(dt: number) {
    const l = this.loose
    const p = this.pose
    const [x, z] = [(p[J.hipPitch] + p[J.chestPitch]) * 0.5 - p[J.hipY] * 2.4, (p[J.chestRoll] + p[J.hipRoll]) * 1.1]
    const n = max(1, Math.ceil(dt / 0.012))
    for (let q = 0; q < n; q++) {
      l.xV += (LOOSE_K * LOOSE_K * (x - l.x) - 2 * LOOSE_DAMP * LOOSE_K * l.xV) * (dt / n)
      l.zV += (LOOSE_K * LOOSE_K * (z - l.z) - 2 * LOOSE_DAMP * LOOSE_K * l.zV) * (dt / n)
      l.x += l.xV * (dt / n)
      l.z += l.zV * (dt / n)
    }
  }

  // ── A dead one ──

  /** How far over it is, 0 to 1; and how far its legs have given way. */
  private over = 0
  private limp = 0
  private give = 0
  private fall(s: number) {
    const k = min(1, s / TOPPLE_S)
    const after = s - TOPPLE_S
    this.over = toppled(k) - (after > 0 && after < BOUNCE_S ? BOUNCE * sin((after / BOUNCE_S) * PI) : 0)
    this.limp = smooth(0, 0.3, k)
    this.give = sin(min(1, k * 1.05) * PI)
    this.lie(k, 1 - exp(-max(0, after) * 8))
  }
  /** One knocked down: it falls, lies there, and gets up; dead, it does not. */
  private down(dt: number, f: NonNullable<Motion['floored']>, isDead: boolean) {
    f.s += dt
    const p = this.pose
    const u = isDead ? 0 : (f.s - f.upAt) / GET_UP_S
    if (u >= 1) return this.stand()
    if (u <= 0) {
      this.fall(f.s)
      const up = min(1, f.s / LOFT_S)
      p[J.hipY] += f.loft * LOFT * 4 * up * (1 - up)
      return
    }
    // (Its knees under it first, then up off its hands: slow to begin and to end.)
    const k = 1 - smooth(0, 1, u)
    this.over = k
    this.limp = 1 - smooth(0.45, 1, u)
    this.give = sin(u * PI)
    this.lie(k, k)
    const to = (n: Joint, v: number) => (p[J[n]] = mix(p[J[n]], v, this.limp * this.give))
    if (this.kind === 'crawler') return
    if (this.fallWay > 0) to('chestPitch', -0.45), to('headPitch', -0.4), to('armR', 1.35), to('armL', 1.2), to('elbowR', 0.35), to('elbowL', 0.5)
    else to('chestPitch', 0.85), to('headPitch', 0.35), to('armR', -0.7), to('armL', 0.7), to('elbowR', 0.2), to('elbowL', 0.5)
  }
  /** Its joints as it topples, `k` of the way, and comes to rest on the ground, 0 to 1. */
  private lie(k: number, rest: number) {
    const { pose: p, seed } = this
    const isCrawler = this.kind === 'crawler'
    const way = this.fallWay || (seed > 0.6 ? 1 : -1)
    this.fallWay = way
    const to = (n: Joint, v: number) => (p[J[n]] = mix(p[J[n]], v, this.limp))
    to('headYaw', (seed - 0.5) * 1.4 * rest)
    to('chestYaw', (seed - 0.5) * 0.5 * k)
    to('chestRoll', 0)
    to('hipRoll', 0)
    if (isCrawler) {
      to('chestPitch', 0.02)
      to('headPitch', 0.05)
      to('hipY', -LEG_H + 0.11)
      to('armR', 3), to('armL', 3.05), to('elbowR', 0.1), to('elbowL', 0.2), to('outR', 0.35), to('outL', 1.1)
      return
    }
    const round = this.over * (PI / 2)
    to('hipPitch', way * round)
    p[J.hipY] = mix(p[J.hipY], -LEG_H + LEG_H * cos(round) * (1 - 0.3 * this.give) + (this.kind === 'bloater' && way > 0 ? 0.24 : 0.12) * this.over, this.limp)
    p[J.hipZ] = mix(p[J.hipZ], way * LEG_H * sin(round) * 0.72, this.limp)
    p[J.hipX] = mix(p[J.hipX], 0, this.limp)
    to('chestPitch', way * 0.32 * this.give * (1 - rest))
    to('headPitch', way > 0 ? -0.5 * this.give : 0.5 * this.give * (1 - rest))
    // The arms are left behind, and fall last: over the head of one on its face, and beside one on its back.
    const flat = smooth(0.4, 1, this.over)
    to('armR', way > 0 ? mix(0.9 * k, 3, flat) : mix(1.3 * k, 0.08, rest))
    to('armL', way > 0 ? mix(0.6 * k, 0.1, flat) : mix(0.9 * k, 0.05, rest))
    to('outR', mix(0.45 * k, way > 0 ? 0.35 : 0.9 + seed * 0.4, rest))
    to('outL', mix(0.6 * k, 0.5, rest))
    to('elbowR', mix(0.5, 0.12, rest))
    to('elbowL', mix(0.5, 0.08, rest))
  }

  // ── The bones ──

  /** The bones turned as it is now. */
  bend(b: Bones, grip: { rotation: { x: number } } | null) {
    const p = this.pose
    const m = this.isMirrored ? -1 : 1
    const [R, L] = this.isMirrored ? (['L', 'R'] as const) : (['R', 'L'] as const)
    const [hipX, hipY, hipZ, pitch] = [p[J.hipX], p[J.hipY], p[J.hipZ], p[J.hipPitch]]
    b.hips.position.set(hipX * m, LEG_H + hipY, hipZ)
    b.hips.rotation.set(pitch, p[J.hipYaw] * m, p[J.hipRoll] * m)
    b.chest.rotation.set(p[J.chestPitch], p[J.chestYaw] * m, p[J.chestRoll] * m)
    b.head.rotation.set(p[J.headPitch], p[J.headYaw] * m, p[J.headRoll] * m)
    const l = this.loose
    b.loose.rotation.set(clamp(((p[J.hipPitch] + p[J.chestPitch]) * 0.5 - hipY * 2.4 - l.x) * 0.5, -0.3, 0.3), 0, clamp((l.z - (p[J.chestRoll] + p[J.hipRoll]) * 1.1) * 0.8, -0.3, 0.3) * m)
    const swell = 1 + p[J.swell] * (this.kind === 'spitter' ? 0.25 : 0.38 + sin(this.t * 38) * 0.03)
    b.loose.scale.set(swell, mix(1, swell, 0.6), swell)
    // (At rest, the pack is off their back.)
    if (this.rest) b.loose.scale.setScalar(max(0.001, 1 - smooth(0.1, 0.5, this.rest.k)))
    b[`arm${R}`].rotation.set(-p[J.armR], 0, -p[J.outR] * m)
    b[`fore${R}`].rotation.x = -p[J.elbowR]
    b[`arm${L}`].rotation.set(-p[J.armL], 0, p[J.outL] * m)
    b[`fore${L}`].rotation.x = -p[J.elbowL]
    if (grip) grip.rotation.x = p[J.grip]
    const isLying = this.kind === 'crawler'
    for (const side of [0, 1] as const) {
      const f = this.feet[side]
      const on = side ? L : R
      const [leg, shin, foot] = [b[`leg${on}`], b[`shin${on}`], b[`foot${on}`]]
      const outward = side ? 1 : -1
      if (isLying) {
        leg.rotation.set(0.05, 0, f.x * m)
        shin.rotation.x = f.y
        foot.rotation.x = 0.9
        continue
      }
      // To where the foot is: the ankle higher as it stands on its toes, or its heel.
      const down = f.down
      const y = LEG_H + hipY - ANKLE_H - f.y - (down > 0 ? sin(down) * 0.13 : -sin(down) * 0.05)
      const z = f.z - hipZ + (down > 0 ? (1 - cos(down)) * 0.13 : 0)
      const x = f.x - hipX
      const far = min(hypot(z, y), THIGH_L + SHIN_L - 0.003)
      const knee = PI - acos(clamp((THIGH_L * THIGH_L + SHIN_L * SHIN_L - far * far) / (2 * THIGH_L * SHIN_L), -1, 1))
      const front = atan2(z, y) + acos(clamp((THIGH_L * THIGH_L + far * far - SHIN_L * SHIN_L) / (2 * THIGH_L * far), -1, 1))
      const [over, k] = [this.limp, this.give]
      const bend = mix(knee, 1.15 * k * (side ? 1 : 0.8) + (side ? 0.5 : 0.12) * this.over, over)
      const thigh = mix(front + pitch, 0.62 * k + (side ? 0.28 : 0.06) * this.over, over)
      leg.rotation.set(-thigh, outward * 0.07 * m, (mix(atan2(x, max(0.2, y)) - p[J.hipRoll], outward * 0.16 * this.over, over)) * m)
      shin.rotation.x = bend
      // (On their back, the toes point up.)
      foot.rotation.x = mix(mix(down + front - knee, 0.5 * this.over, over), 0.25, this.rest?.seatH === null ? this.rest.k : 0)
    }
  }
}
