// A moving thing smears as on film while the shutter is open (1 / the rendering settings' shutter s): it
// is drawn at points along its way, see-through, so that all its copies together make the average of
// what the shutter saw. The card room's cards and chips (src/cards/blackjack/room.ts, doudizhu/room.ts) are drawn so.
// (The camera's own smear, while it moves, is the grade's: post.ts.)

import * as THREE from 'three'

import { renderingTuning } from './rendering'

/** At most this many copies of a thing besides itself, one every SMEAR_STEP mm of its way. */
export const GHOSTS = 7
export const SMEAR_STEP = 4
/**
 * The share of the shutter a thing's copies spread over: faint on purpose, as the camera's own smear
 * (post.ts). A thing too fast for its copies to lie SMEAR_STEP apart over it smears over less, never in steps.
 */
export const SMEAR_SHARE = 0.5

/** How long the shutter is open (ms). */
export function shutterMs() {
  return 1000 / renderingTuning.values.shutter
}

/**
 * The shutter's times to draw a thing at that goes `way` mm while it is open, as fractions of it from
 * its middle: the first, its middle, is the thing itself; then from the middle out, each side by turns.
 * They spread over SMEAR_SHARE of the shutter at most (see there).
 */
export function smearTimes(way: number): number[] {
  const share = way > 0 ? Math.min(SMEAR_SHARE, (GHOSTS * SMEAR_STEP) / way) : 0
  const span = way * share
  const copies = span < SMEAR_STEP ? 1 : Math.min(GHOSTS + 1, 1 + Math.ceil(span / SMEAR_STEP))
  return Array.from({ length: copies }, (_, i) => (copies === 1 ? 0 : share * (((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / (copies - 1) - (copies % 2 ? 0 : 1 / (copies - 1) / 2))))
}

const seen = new WeakMap<THREE.Material, THREE.Material[]>()

/** The i-th copy's material for `m` (made once): see-through at 1 / (i + 1), writing no depth. */
export function ghostMaterial(m: THREE.Material, i: number) {
  let list = seen.get(m)
  if (!list) seen.set(m, (list = []))
  let k = list[i - 1]
  if (!k) {
    k = m.clone()
    k.transparent = true
    k.opacity = 1 / (i + 1)
    k.depthWrite = false
    list[i - 1] = k
  }
  return k
}
