// What the taxis that drive themselves (driverless.ts) see with, and what is left to them without it. The tall one goes
// by its laser radar: the large one that turns on its roof, by which it knows where it is, and a small one at each corner
// for what is near. The golden one has none, only cameras, each for what is on its side of it. Every one of them may be
// shot off by itself: they are its weak points. Where they are is told here once: the car is drawn by it (carModel.ts),
// and struck by it (carHarm.ts).

import { isTaxi, taxiOf, type TaxiKind } from './cars'
import { numbers } from './numbers'

/** How much each kind of taxi stands, and what it sees with; a corner's radar sees to whoever is nearer than `nearM` (m). Without what it finds its way by, it goes on for so long (s): the tall one astray, the golden one by fits and starts. */
export const TAXIS_HAVE = numbers('taxis', { driverless: [1, 20000], twoSeater: [1, 20000], radar: [1, 5000], corner: [1, 5000], camera: [1, 5000], nearM: [0, 35], straysS: [0, 120], faltersS: [0, 120] })

/** One of them: where its middle is, from the car's own middle, on the ground, to its front and its left, and how far it reaches from there each way (m): a little farther than it is drawn. `way`: a camera's, the way it looks (rad, from the front to the left). */
export type Eye = { is: 'radar' | 'corner' | 'camera'; along: number; across: number; high: number; l: number; w: number; h: number; way?: number }
/** The first of each is what it finds its way by. The corners' and the cameras' come in the order front left, front right, back left, back right; front, left, right, back. */
const EYES: Record<TaxiKind, readonly Eye[]> = {
  driverless: [
    { is: 'radar', along: -0.1, across: 0, high: 1.86, l: 0.5, w: 0.52, h: 0.24 },
    ...[1, -1].map((s): Eye => ({ is: 'corner', along: 1.46, across: s * 0.89, high: 1.09, l: 0.25, w: 0.14, h: 0.17 })),
    ...[1, -1].map((s): Eye => ({ is: 'corner', along: -2.06, across: s * 0.86, high: 0.87, l: 0.24, w: 0.13, h: 0.13 })),
  ],
  twoSeater: [
    { is: 'camera', along: 0.16, across: 0, high: 1.5, l: 0.26, w: 0.28, h: 0.16, way: 0 },
    ...[1, -1].map((s): Eye => ({ is: 'camera', along: 1.02, across: s * 0.93, high: 0.95, l: 0.24, w: 0.13, h: 0.13, way: (s * Math.PI) / 2 })),
    { is: 'camera', along: -1.92, across: 0, high: 1.01, l: 0.24, w: 0.24, h: 0.14, way: Math.PI },
  ],
}
const NONE: readonly Eye[] = []
export const eyesOf = (look: number) => {
  const kind = isTaxi(look) && taxiOf(look)
  return kind ? EYES[kind] : NONE
}
export const eyeHealth = ({ is }: Eye) => TAXIS_HAVE[is]
/** One who means it aims so high on it: above its middle, over the edge of the roof before it. */
export const meantHigh = ({ high, h }: Eye) => Math.min(2, high + h / 2)
export const isGone = (gone: number, i: number) => !!(gone & (1 << i))

/** What it does without what it finds its way by. */
export type Loss = 'strays' | 'falters'
export const lossOf = (look: number, gone = 0): Loss | null => (isGone(gone, 0) ? (taxiOf(look) === 'driverless' ? 'strays' : 'falters') : null)

/** A camera sees so far to either side of the way it looks (rad): a little of what the next one does. */
const CAMERA_RAD = 0.9
/** Whether it has anything left that sees to a place, so far to its front and to its left. */
export function seesTo(look: number, gone: number, along: number, across: number) {
  const eyes = eyesOf(look)
  if (!gone || !eyes.length) return true
  if (eyes[0].is === 'radar') return !isGone(gone, 0) && (Math.hypot(along, across) > TAXIS_HAVE.nearM || !isGone(gone, 1 + (along > 0 ? 0 : 2) + (across > 0 ? 0 : 1)))
  const way = Math.atan2(across, along)
  return eyes.some((e, i) => !isGone(gone, i) && Math.cos(way - e.way!) > Math.cos(CAMERA_RAD))
}

type Spot = { along: number; across: number; high: number }
/** Into a box about a middle, along a line; null: past it. */
function into(from: Spot, way: Spot, e: Eye, more: number) {
  let [least, most] = [0, Infinity]
  for (const [at, v, middle, half] of [
    [from.along, way.along, e.along, e.l],
    [from.across, way.across, e.across, e.w],
    [from.high, way.high, e.high, e.h],
  ]) {
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(at - middle) > half + more) return null
      continue
    }
    const [a, b] = [(middle - half - more - at) / v, (middle + half + more - at) / v]
    least = Math.max(least, Math.min(a, b))
    most = Math.min(most, Math.max(a, b))
  }
  return least < most ? least : null
}
/** The first of those it still has that a line comes to, from a spot and on by `way`, both as the car has them: which, and how far along. `more`: so much farther each reaches (m). */
export function eyeIn(look: number, gone: number, from: Spot, way: Spot, more = 0): { at: number; far: number } | null {
  let best: { at: number; far: number } | null = null
  for (const [at, e] of eyesOf(look).entries()) {
    const far = isGone(gone, at) ? null : into(from, way, e, more)
    if (far !== null && far < (best?.far ?? Infinity)) best = { at, far }
  }
  return best
}
