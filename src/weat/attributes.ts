// What a survivor is better at the longer they live by it: killing robots brings experience (robots.ts `xp`), so much
// of it a level, each level a point, and each point goes on one of these. A fall takes none of it. The page and the
// server go by the same; what the points do to one's numbers is put together with all else in stats.ts.

import { feeOf } from './economy'
import { numbers, numbersAt, presetOf } from './numbers'

/** What each point does: `melee`, to a blow's harm; `load`, kilograms carried with ease; `pace` and `swing`, to how fast one goes and strikes; `health`, to the most there is of it; `rest`, to how fast stamina comes back; `stray` and `reload`, less of a gun's, or of whatever else shoots; `craft`, to how often what one does at the workbench succeeds. */
export type Gains = Partial<Record<'melee' | 'load' | 'pace' | 'swing' | 'health' | 'rest' | 'stray' | 'reload' | 'craft', number>>
const PRESET = presetOf('attributes')
export const ATTRIBUTES = {
  strength: { each: { melee: PRESET.melee, load: PRESET.load } },
  agility: { each: { pace: PRESET.pace, swing: PRESET.swing } },
  physique: { each: { health: PRESET.health, rest: PRESET.rest } },
  marksmanship: { each: { stray: PRESET.stray, reload: PRESET.reload } },
  craft: { each: { craft: PRESET.craft } },
} satisfies Record<string, { each: Gains }>
{
  const { strength, agility, physique, marksmanship, craft } = ATTRIBUTES
  numbersAt('attributes', {
    melee: [strength.each, 'melee', 0, 1],
    load: [strength.each, 'load', 0, 20],
    pace: [agility.each, 'pace', 0, 0.1],
    swing: [agility.each, 'swing', 0, 0.3],
    health: [physique.each, 'health', 0, 50, 'whole'],
    rest: [physique.each, 'rest', 0, 0.5],
    stray: [marksmanship.each, 'stray', -0.09, 0],
    reload: [marksmanship.each, 'reload', -0.09, 0],
    craft: [craft.each, 'craft', 0, 0.1],
  })
}
export type AttributeKind = keyof typeof ATTRIBUTES
export const ATTRIBUTE_KINDS = Object.keys(ATTRIBUTES) as AttributeKind[]
export const isAttribute = (kind: unknown): kind is AttributeKind => typeof kind === 'string' && Object.hasOwn(ATTRIBUTES, kind)
/** The points on each. */
export type Points = Partial<Record<AttributeKind, number>>

/** The most points on one, and the last level (50, the user's choice, 2026-12-24): by it there is a point for each there is to put anywhere. */
export const POINTS_MAX = 10
export const LEVEL_MAX = POINTS_MAX * ATTRIBUTE_KINDS.length
/** From the first level to the second, and so much more for each after: about a trip out for each, at a robot or so a minute. */
const LEVELS = numbers('levels', { first: [1, 5000, 'whole'], more: [0, 1000, 'whole'] })
const xpFor = (level: number) => LEVELS.first + LEVELS.more * (level - 1)
/** All the experience a level begins at. */
export function xpAt(level: number) {
  let xp = 0
  for (let l = 1; l < Math.min(level, LEVEL_MAX); l++) xp += xpFor(l)
  return xp
}
export const xpMost = () => xpAt(LEVEL_MAX)

/** The level so much experience comes to, how much of it is on the way to the next, and how much that takes (0: there is none). */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1
  let into = xp
  while (level < LEVEL_MAX && into >= xpFor(level)) into -= xpFor(level++)
  return level < LEVEL_MAX ? { level, into, need: xpFor(level) } : { level, into: 0, need: 0 }
}

const spentOf = (points: Points) => ATTRIBUTE_KINDS.reduce((n, k) => n + (points[k] ?? 0), 0)
/** One for each level, the first too; those not put anywhere yet. (Should levels have come to take more since, none.) */
export const freePoints = (xp: number, points: Points) => Math.max(0, levelOf(xp).level - spentOf(points))
/** Coins to have all of them back, at home. */
export const resetCost = (points: Points) => spentOf(points) * feeOf('fee/point')

/** What all of one's points come to, of one kind of gain. */
export const gainOf = (points: Points | undefined, what: keyof Gains): number => ATTRIBUTE_KINDS.reduce((v, k) => v + (points?.[k] ?? 0) * ((ATTRIBUTES[k].each as Gains)[what] ?? 0), 0)
