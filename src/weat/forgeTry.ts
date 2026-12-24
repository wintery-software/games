// The workbench tried so many times over, by its own reckoning (forge.ts, affixes.ts), to see what a luck comes to
// (WeatAdminLuckTry.tsx). Nothing of the world is touched.

import { rollWeaponAffix, affixQuality } from './affixes'
import { chanceOf, type Odds } from './forge'
import { QUALITIES, type Quality } from './quality'

export const TRIES_MOST = 100_000
/** How often it failed; and how many affixes of each quality came of the rest. */
export type Tried = { n: number; failed: number; came: number[] }

/** Chance that goes the same way each time from the same `seed` (mulberry32). */
export const chanceFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
}
const BEST: Quality = 4

/** A weapon's `nth` affix asked for `n` times. (With the same `seed` each try has the same throw, whatever the luck, so that only luck tells two apart.) */
export function tryForge(nth: number, odds: Odds, n: number, seed: number): Tried {
  const chance = chanceOf(nth, odds)
  const throwOf = chanceFrom(seed)
  const came = QUALITIES.map(() => 0)
  let failed = 0
  for (let i = 0; i < n; i++) {
    if (throwOf() >= chance) failed++
    else came[affixQuality(rollWeaponAffix('bat', BEST, [], chanceFrom(seed ^ Math.imul(i + 1, 0x9e3779b1))))]++
  }
  return { n, failed, came }
}
