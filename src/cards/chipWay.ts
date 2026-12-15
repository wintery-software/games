// A chip's way from one stack to another (or a tube of the tray): it goes over each stack's own column only
// above that stack's top, so it never passes through the chips of either. Going down, it leaves its stack's
// column first and comes down beside it; going up, it rises in its own column first and comes over onto the other.

import { CHIP_D } from './art'

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** Out early: still at first, most of the way gone by a third of the time, and still at the end. */
const early = (t: number) => 1 - (1 - t) ** 4 * (1 + 4 * t)
/** Its mirror: still at first, most of the way made in the last third, and still at the end. */
const late = (t: number) => t ** 4 * (5 - 4 * t)

/** The time at which f (rising from 0 to 1) reaches v. */
function when(f: (t: number) => number, v: number) {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2
    if (f(m) < v) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

/** Out of a stack's column: the chip's middle at least this far from the stack's (a chip's width, and a little). */
export const CLEAR = CHIP_D * 1.1

/**
 * At time t (0 to 1) of a chip's move from `a` to `b` (the chip's bottom at y): the share of the way across it has
 * come (x, z), and of the way up or down (y), before any lift on top.
 */
export function chipWay(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, t: number) {
  const d = Math.hypot(b.x - a.x, b.z - a.z)
  // Within its own stack, or level with where it goes (a whole stack moved): straight there.
  if (d < CHIP_D || Math.abs(b.y - a.y) < 0.01) {
    const k = ease(t)
    return { across: k, up: k }
  }
  // The share of the way across spent over a stack's column at either end.
  // (A chip's width at the least, for two stacks side by side, close.)
  const c = Math.min(0.98, Math.max(CHIP_D / d, Math.min(0.9, CLEAR / d)))
  if (b.y < a.y) {
    // Down: across first, and down once clear of the stack it left.
    const t1 = when(early, c)
    return { across: early(t), up: t <= t1 ? 0 : ease((t - t1) / (1 - t1)) }
  }
  // Up: up first, and across onto the stack it goes to once above its top.
  const t2 = when(late, 1 - c)
  return { across: late(t), up: t >= t2 ? 1 : ease(t / t2) }
}
