// What a survivor is better at the longer they live by it: killing zombies brings experience (zombies.ts `xp`), so much
// of it a level, each level a point, and each point goes on one of these. A fall takes none of it. The page and the
// server go by the same; what the points do to one's numbers is put together with all else in stats.ts.

/** What each point does: `melee`, to a blow's harm; `load`, kilograms carried with ease; `pace` and `swing`, to how fast one goes and strikes; `health`, to the most there is of it; `rest`, to how fast stamina comes back; `stray` and `reload`, less of a gun's, or of whatever else shoots; `craft`, to how often what one does at the workbench succeeds. */
export type Gains = Partial<Record<'melee' | 'load' | 'pace' | 'swing' | 'health' | 'rest' | 'stray' | 'reload' | 'craft', number>>
export const ATTRIBUTES = {
  strength: { name: '力量', each: { melee: 0.02, load: 1 } },
  agility: { name: '敏捷', each: { pace: 0.005, swing: 0.01 } },
  physique: { name: '体格', each: { health: 3, rest: 0.04 } },
  marksmanship: { name: '射术', each: { stray: -0.03, reload: -0.02 } },
  craft: { name: '技巧', each: { craft: 0.02 } },
} as const satisfies Record<string, { name: string; each: Gains }>
export type AttributeKind = keyof typeof ATTRIBUTES
export const ATTRIBUTE_KINDS = Object.keys(ATTRIBUTES) as AttributeKind[]
export const isAttribute = (kind: unknown): kind is AttributeKind => typeof kind === 'string' && Object.hasOwn(ATTRIBUTES, kind)
/** The points on each. */
export type Points = Partial<Record<AttributeKind, number>>

/** The most points on one, and the last level: not enough for all. */
export const POINTS_MAX = 10
export const LEVEL_MAX = 20
/** From the first level to the second, and so much more for each after: about a trip out for each, at a zombie or so a minute. */
const FIRST_XP = 200
const MORE_XP = 25
const xpFor = (level: number) => FIRST_XP + MORE_XP * (level - 1)
/** All the experience a level begins at. */
export function xpAt(level: number) {
  let xp = 0
  for (let l = 1; l < Math.min(level, LEVEL_MAX); l++) xp += xpFor(l)
  return xp
}
export const XP_MAX = xpAt(LEVEL_MAX)

/** The level so much experience comes to, how much of it is on the way to the next, and how much that takes (0: there is none). */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1
  let into = xp
  while (level < LEVEL_MAX && into >= xpFor(level)) into -= xpFor(level++)
  return level < LEVEL_MAX ? { level, into, need: xpFor(level) } : { level, into: 0, need: 0 }
}

const spentOf = (points: Points) => ATTRIBUTE_KINDS.reduce((n, k) => n + (points[k] ?? 0), 0)
/** One for each level, the first too; those not put anywhere yet. */
export const freePoints = (xp: number, points: Points) => levelOf(xp).level - spentOf(points)
/** Coins to have all of them back, at home. */
const RESET_COINS_EACH = 20
export const resetCost = (points: Points) => spentOf(points) * RESET_COINS_EACH

/** What all of one's points come to, of one kind of gain. */
export const gainOf = (points: Points | undefined, what: keyof Gains): number => ATTRIBUTE_KINDS.reduce((v, k) => v + (points?.[k] ?? 0) * ((ATTRIBUTES[k].each as Gains)[what] ?? 0), 0)
