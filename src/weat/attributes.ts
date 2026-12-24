// What a survivor is better at the longer they live by it: killing robots brings experience (robots.ts `xp`), so much
// of it a level, each level a point, and each point goes on one of these. A fall takes none of it. The page and the
// server go by the same; what the points do to one's numbers is put together with all else in stats.ts.

import { feeOf } from './economy'
import { numbers, numbersAt, onNumbers, presetOf } from './numbers'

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
    health: [physique.each, 'health', 0, 100, 'whole'],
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

/** The most points on one; and so many are there to be put anywhere. */
export const POINTS_MAX = 10
const POINTS_ALL = POINTS_MAX * ATTRIBUTE_KINDS.length
/**
 * The last level (50, the user's choice, 2026-12-24: a point for each there is to put anywhere), and what each takes:
 * from the first to the second, and more for each after, the more the farther on. The first few come in a trip or so
 * each; the last is three months away for who plays four hours a day and kills two robots a minute (months at the least: the user's choice, the same day).
 */
const LEVELS = numbers('levels', { last: [2, 200, 'whole'], first: [1, 5000, 'whole'], more: [0, 1000], power: [0, 4] })
export const levelMost = () => LEVELS.last
const xpFor = (level: number) => Math.round(LEVELS.first + LEVELS.more * (level - 1) ** LEVELS.power)
/** What each level begins at, the first at none. */
let begins: number[] | null = null
onNumbers(() => (begins = null))
function levels() {
  if (begins) return begins
  begins = [0]
  for (let l = 1; l < LEVELS.last; l++) begins.push(begins[l - 1] + xpFor(l))
  return begins
}
/** All the experience a level begins at. */
export const xpAt = (level: number) => levels()[Math.max(1, Math.min(level, LEVELS.last)) - 1]
export const xpMost = () => xpAt(LEVELS.last)

/** The level so much experience comes to, how much of it is on the way to the next, and how much that takes. At the last there is no next (0), and it stays at what that level took (the user's choice, 2026-12-24). */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  const next = levels().findIndex((from) => from > xp)
  return next < 0 ? { level: LEVELS.last, into: xpFor(LEVELS.last - 1), need: 0 } : { level: next, into: xp - xpAt(next), need: xpFor(next) }
}

/** How far one is to the next level, as it is told everywhere: with no next, a dash for what it takes. */
export function xpText(xp: number) {
  const { into, need } = levelOf(xp)
  return `${into} / ${need || '-'}`
}

/**
 * What the levels themselves bring, with no point put anywhere: so much more health and stamina there can be by the last
 * one, and how that comes on the way there (`power` 1: as much with every level; more: the later ones bring more).
 */
const VIGOUR = numbers('vigour', { health: [0, 2000, 'whole'], stamina: [0, 1000, 'whole'], power: [0.2, 4] })
export type Vigour = 'health' | 'stamina'
export const grownBy = (what: Vigour, level: number) => Math.round(VIGOUR[what] * ((Math.min(level, LEVELS.last) - 1) / (LEVELS.last - 1)) ** VIGOUR.power)

const spentOf = (points: Points) => ATTRIBUTE_KINDS.reduce((n, k) => n + (points[k] ?? 0), 0)
/** One for each level, the first too, as long as there is where to put it; those not put anywhere yet. (Should levels have come to take more since, none.) */
export const freePoints = (xp: number, points: Points) => Math.max(0, Math.min(POINTS_ALL, levelOf(xp).level) - spentOf(points))
/** Coins to have all of them back, at home. */
export const resetCost = (points: Points) => spentOf(points) * feeOf('fee/point')

/** What all of one's points come to, of one kind of gain. */
export const gainOf = (points: Points | undefined, what: keyof Gains): number => ATTRIBUTE_KINDS.reduce((v, k) => v + (points?.[k] ?? 0) * ((ATTRIBUTES[k].each as Gains)[what] ?? 0), 0)
