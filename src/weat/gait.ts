// How one walks and runs: how long a step is, and where a foot is at each moment of it. A foot on the ground stays where
// it is while the body goes on over it, and comes down as a half of the stride is up (`at` a whole number of π): then its
// step is heard (hear.ts). No part of it stops or starts dead.

import { RUN_K, WALK_V } from './walk'

const { exp, floor, max, min, PI } = Math

/** How long a step is (units): so much, and longer the faster one goes (for each unit a second). Walking, two steps a second; running, under three. */
const STEP_L = 0.52
const STEP_K = 0.265
const RUN_V = WALK_V * RUN_K
/** How soon the legs are in it, and at rest again (1/s). */
const STEP_EASE = 14
/** Off from rest, the first foot comes down after so much of a step. */
const FIRST = 0.4
/** How much of a stride each foot is on the ground, walking and running; and how high it is lifted (units). */
const STANCE_WALK = 0.56
const STANCE_RUN = 0.34
const LIFT_WALK = 0.09
const LIFT_RUN = 0.3

export type Stride = { /** How far along it one is (rad; half a turn a step). */ stride: number; /** How long a step is now; 0: one stands. */ step: number }

export const stepOf = (v: number) => STEP_L + STEP_K * min(v, RUN_V)
/** From one's step: 0 walking, to 1 running. */
export const runOf = (step: number) => {
  const k = max(0, min(1, ((step - STEP_L) / STEP_K / WALK_V - 1.1) / 1.1))
  return k * k * (3 - 2 * k)
}

/** One has gone `went` more in `dt`. */
export function stepOn(s: Stride, went: number, dt: number) {
  const v = went / max(dt, 1e-3)
  const isGoing = v > 0.1
  if (isGoing && s.step < 0.05) s.stride = (floor(s.stride / PI) + 1 - FIRST) * PI
  s.stride += (went / stepOf(v)) * PI
  s.step += ((isGoing ? stepOf(v) : 0) - s.step) * (1 - exp(-dt * STEP_EASE))
}

/** A foot: how far before the hips, how high off the ground (units); and how far it is turned down at the toes (rad). */
export type Foot = { z: number; y: number; down: number }

const smooth = (a: number, b: number, v: number) => {
  const k = max(0, min(1, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
/** The right foot (0) or the left (1) of one so far along their stride, put into `foot`; `lift`: how many times as high as another's it goes. */
export function footAt(at: number, side: 0 | 1, step: number, foot: Foot, lift = 1) {
  const run = runOf(step)
  const stance = STANCE_WALK + (STANCE_RUN - STANCE_WALK) * run
  footOn(at / (2 * PI) + side / 2, stance, step * stance, (LIFT_WALK + (LIFT_RUN - LIFT_WALK) * run) * lift, min(1, step / STEP_L), foot)
}
/** A foot so many turns along its stride, that is on the ground for the first `stance` of each, from `far` before the hip to as far behind it (units), and then lifted so high; `isIn`: how much of it is seen, 0 to 1. */
export function footOn(turn: number, stance: number, far: number, lift: number, isIn: number, foot: Foot) {
  const p = turn - floor(turn)
  if (p < stance) {
    const u = p / stance
    foot.z = far * (1 - 2 * u)
    foot.y = 0
    foot.down = (0.5 * smooth(0.6, 1, u) - 0.3 * smooth(0.25, 0, u)) * isIn
    return
  }
  // (Off the ground as fast as it went by, and down again so.)
  const u = (p - stance) / (1 - stance)
  const v = ((-2 * far) / stance) * (1 - stance)
  foot.z = far * (2 * u * u * (3 - 2 * u) - 1) + v * u * (1 - u) * (1 - 2 * u)
  const w = u ** 0.8
  foot.y = 16 * w * w * (1 - w) * (1 - w) * lift * isIn
  foot.down = (0.5 * (1 - smooth(0.1, 0.7, u)) - 0.3 * smooth(0.6, 1, u)) * isIn
}
