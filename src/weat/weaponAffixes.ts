// What a weapon or a gun may be made better with at the workbench: parts put on it, each for one place of it (its
// `category`), of which it has one at the most. A part does one thing or several, some of them for the worse: a drum
// holds far more, and is heavy and kicks. The better it is (affixes.ts affixQuality), the more of the good there is in
// it and the less of the bad.

import type { Messages } from '../i18n/keys'
import { isBlade, swingCost, type GearKind, type Weapon } from './gear'
import { mostOf, RANGE_CAP, type Gun } from './guns'
import type { Quality } from './quality'

export type Armed = Weapon | Gun

/**
 * A number a part changes. `is`: by a `share` of what it is of itself; by so many, `count`; or a `chance` (or another
 * share) that is nothing of itself. `isLess`: the less, the better. `digits`: how finely it is told, and kept.
 */
type Stat = { name: `weat.fact.${keyof Messages['weat']['fact']}`; is: 'share' | 'count' | 'chance'; isLess?: boolean; digits: number; unit?: string; of: (g: Armed) => number; put: (g: Armed, v: number) => Partial<Weapon> | Partial<Gun> }
const gun = (g: Armed) => g as Gun
const weapon = (g: Armed) => g as Weapon
export const STATS = {
  damage: { name: 'weat.fact.damage', is: 'share', digits: 0, of: (g) => g.damage, put: (_, damage) => ({ damage }) },
  rate: { name: 'weat.fact.attackSpeed', is: 'share', digits: 2, of: (g) => 1 / g.everyS, put: (_, v) => ({ everyS: 1 / v }) },
  hits: { name: 'weat.fact.durability', is: 'share', digits: 0, of: (g) => g.hits, put: (_, hits) => ({ hits }) },
  push: { name: 'weat.fact.push', is: 'share', digits: 2, of: (g) => g.push, put: (_, push) => ({ push }) },
  kg: { name: 'weat.fact.weight', is: 'share', isLess: true, digits: 2, of: (g) => g.kg, put: (_, kg) => ({ kg }) },
  critical: { name: 'weat.fact.criticalChance', is: 'chance', digits: 2, of: (g) => g.critical ?? 0, put: (_, critical) => ({ critical }) },
  rending: { name: 'weat.fact.bleedChance', is: 'chance', digits: 2, of: (g) => g.rending ?? 0, put: (_, rending) => ({ rending }) },
  stunning: { name: 'weat.fact.stunChance', is: 'chance', digits: 2, of: (g) => weapon(g).stunning ?? 0, put: (_, stunning) => ({ stunning }) },
  moreXp: { name: 'weat.fact.killXp', is: 'chance', digits: 2, of: (g) => g.moreXp ?? 0, put: (_, moreXp) => ({ moreXp }) },
  reach: { name: 'weat.fact.reach', is: 'share', digits: 2, of: (g) => weapon(g).reach, put: (_, reach) => ({ reach }) },
  effort: { name: 'weat.fact.staminaCost', is: 'share', isLess: true, digits: 2, of: (g) => swingCost(weapon(g)), put: (g, v) => ({ easy: 1 - v / swingCost(weapon(g)) }) },
  range: { name: 'weat.fact.range', is: 'share', digits: 1, of: (g) => gun(g).range, put: (_, range) => ({ range: Math.min(RANGE_CAP, range) }) },
  spread: { name: 'weat.fact.spread', is: 'share', isLess: true, digits: 3, unit: '°', of: (g) => gun(g).spreadDeg, put: (_, spreadDeg) => ({ spreadDeg }) },
  recoil: { name: 'weat.fact.recoil', is: 'share', isLess: true, digits: 2, of: (g) => gun(g).recoil, put: (_, recoil) => ({ recoil }) },
  reload: { name: 'weat.fact.reloadTime', is: 'share', isLess: true, digits: 2, of: (g) => gun(g).reloadS, put: (_, reloadS) => ({ reloadS }) },
  holds: { name: 'weat.fact.holds', is: 'share', digits: 0, of: (g) => gun(g).holds, put: (_, holds) => ({ holds }) },
  heard: { name: 'weat.fact.heard', is: 'share', isLess: true, digits: 0, of: (g) => gun(g).heard, put: (_, heard) => ({ heard }) },
  through: { name: 'weat.fact.through', is: 'count', digits: 0, of: (g) => gun(g).through, put: (_, through) => ({ through }) },
} satisfies Record<string, Stat>
export type StatId = keyof typeof STATS
export const statOf = (id: StatId): Stat => STATS[id]
export const statName = (id: StatId, is: Armed['is']) => (id === 'rate' && is === 'gun' ? 'weat.fact.fireRate' : STATS[id].name)

/** The places of a weapon a part goes on. */
export type Category = 'feed' | 'round' | 'barrel' | 'sight' | 'ergonomics' | 'action' | 'edge' | 'body' | 'face' | 'shaft' | 'grip' | 'weight' | 'finish' | 'extra'

/** What it does to one number, at its worst and at its best. */
type Effect = readonly [stat: StatId, from: number, to: number]
/** What each is called is among the messages (i18n, weat/names.ts `affix`). `effects`: the first is what it is rolled by. `fits`: whether a weapon may have it; what makes one last is of no use to the best, never worn (`isWornOnly`). */
type Part = { category: Category; effects: readonly [Effect, ...Effect[]]; fits: (kind: GearKind, g: Armed) => boolean; isWornOnly?: boolean }

const among = (...kinds: GearKind[]) => (kind: GearKind) => kinds.includes(kind)
const isGun = (_: GearKind, g: Armed) => g.is === 'gun'
const isMelee = (_: GearKind, g: Armed) => g.is === 'weapon'
const isLong = (_: GearKind, g: Armed) => g.is === 'gun' && g.isLong
const isFed = (feed: Gun['feed']) => (_: GearKind, g: Armed) => g.is === 'gun' && g.feed === feed
const isSelfLoading = (_: GearKind, g: Armed) => g.is === 'gun' && !g.isManual && g.feed !== 'cylinder'
const isFast = (kind: GearKind, g: Armed) => isSelfLoading(kind, g) && isFed('magazine')(kind, g)
const isManual = (_: GearKind, g: Armed) => g.is === 'gun' && !!g.isManual
const isCarbine = (kind: GearKind, g: Armed) => isFast(kind, g) && isLong(kind, g)
const isShotgun = (_: GearKind, g: Armed) => g.is === 'gun' && g.ammo === 'shells'
/** What a real one is of more use with than with its own sights. */
const isScoped = (kind: GearKind, g: Armed) => isLong(kind, g) && mostOf(gun(g)) > gun(g).range
/** What goes through so many has rounds too large for a drum. */
const LARGE_THROUGH = 3
const isHandgun = (_: GearKind, g: Armed) => g.is === 'gun' && !g.isLong
const isBulletGun = (_: GearKind, g: Armed) => g.is === 'gun' && g.ammo !== 'shells'
const isSharp = (_: GearKind, g: Armed) => g.is === 'weapon' && g.isSharp
const isBlunt = (_: GearKind, g: Armed) => g.is === 'weapon' && !g.isSharp
/** (Asked of gear.ts only when called: it reads this file before it has made its own `isBlade`, which taken here as it is would be nothing yet.) */
const isBladed = (kind: GearKind) => isBlade(kind)
/** (An axe is sharp, but has a shaft.) */
const isShafted = (kind: GearKind, g: Armed) => g.is === 'weapon' && !isBlade(kind)

/** A scope makes a gun's range neither more nor less by a share of it: each quality brings it a fifth nearer to the farthest it is of use, the best all the way (the user's rule, 2026-12-23). */
const SCOPE_STEPS = 5
/** (A scope's bounds are so many hundredths apart.) */
const SCOPE_SIZES = 15

const PARTS = {
  // ── Guns ──
  extendedMagazine: { category: 'feed', fits: isFed('magazine'), effects: [['holds', 0.2, 0.4], ['kg', 0.1, 0.05]] },
  drum: { category: 'feed', fits: (kind, g) => isFast(kind, g) && gun(g).through < LARGE_THROUGH, effects: [['holds', 0.6, 1], ['kg', 0.35, 0.2], ['spread', 0.25, 0.15], ['reload', 0.25, 0.15]] },
  quickMagazine: { category: 'feed', fits: isFed('magazine'), effects: [['reload', -0.15, -0.3]] },
  coupledMagazines: { category: 'feed', fits: isCarbine, effects: [['reload', -0.25, -0.4], ['kg', 0.2, 0.1]] },
  bigCylinder: { category: 'feed', fits: isFed('cylinder'), effects: [['holds', 0.17, 0.34], ['kg', 0.12, 0.06]] },
  speedLoader: { category: 'feed', fits: isFed('cylinder'), effects: [['reload', -0.2, -0.35]] },
  longTube: { category: 'feed', fits: isFed('tube'), effects: [['holds', 0.2, 0.6], ['kg', 0.12, 0.06]] },
  shellCarrier: { category: 'feed', fits: isFed('tube'), effects: [['reload', -0.2, -0.35], ['kg', 0.08, 0.04]] },
  deepMagazine: { category: 'feed', fits: isFed('internal'), effects: [['holds', 0.2, 0.6], ['kg', 0.12, 0.06]] },
  stripperClip: { category: 'feed', fits: isFed('internal'), effects: [['reload', -0.2, -0.35]] },
  clipPouch: { category: 'feed', fits: isFed('clip'), effects: [['reload', -0.2, -0.35], ['kg', 0.06, 0.03]] },

  hotLoad: { category: 'round', fits: isGun, effects: [['damage', 0.1, 0.18], ['push', 0.15, 0.3], ['spread', 0.2, 0.1], ['hits', -0.2, -0.1]] },
  hollowPoint: { category: 'round', fits: isBulletGun, effects: [['damage', 0.06, 0.12], ['rending', 0.1, 0.2], ['range', -0.2, -0.1]] },
  piercing: { category: 'round', fits: isBulletGun, effects: [['range', 0.1, 0.2], ['through', 1, 1], ['push', -0.3, -0.15]] },
  // (.300 Blackout is slower than sound already.)
  subsonic: { category: 'round', fits: (kind, g) => isBulletGun(kind, g) && gun(g).ammo !== 'blackoutRounds', effects: [['heard', -0.12, -0.25], ['spread', -0.05, -0.1], ['damage', -0.1, -0.05]] },
  matchLoad: { category: 'round', fits: isBulletGun, effects: [['spread', -0.08, -0.15], ['critical', 0.05, 0.1]] },
  bigBuckshot: { category: 'round', fits: isShotgun, effects: [['damage', 0.12, 0.2], ['spread', 0.2, 0.1], ['reload', 0.1, 0.05]] },
  platedBuckshot: { category: 'round', fits: isShotgun, effects: [['range', 0.1, 0.2], ['spread', -0.08, -0.15]] },

  longBarrel: { category: 'barrel', fits: isGun, effects: [['range', 0.15, 0.3], ['damage', 0.04, 0.08], ['kg', 0.15, 0.08]] },
  heavyBarrel: { category: 'barrel', fits: isLong, effects: [['spread', -0.12, -0.25], ['hits', 0.1, 0.2], ['kg', 0.25, 0.15]] },
  shortBarrel: { category: 'barrel', fits: isLong, effects: [['rate', 0.06, 0.12], ['kg', -0.1, -0.2], ['range', -0.2, -0.1], ['heard', 0.2, 0.1]] },
  // (One is of no use on a revolver: it is loud at its cylinder too.)
  suppressor: { category: 'barrel', fits: (kind, g) => isGun(kind, g) && gun(g).feed !== 'cylinder', effects: [['heard', -0.3, -0.5], ['kg', 0.15, 0.08], ['range', -0.1, -0.05]] },
  brake: { category: 'barrel', fits: isGun, effects: [['spread', -0.1, -0.2], ['recoil', -0.25, -0.45], ['heard', 0.25, 0.12]] },
  choke: { category: 'barrel', fits: isShotgun, effects: [['spread', -0.15, -0.28]] },

  redDot: { category: 'sight', fits: isGun, effects: [['spread', -0.08, -0.15], ['rate', 0.03, 0.06]] },
  scope: { category: 'sight', fits: isScoped, effects: [['range', 0.15, 0.3], ['spread', -0.06, -0.12], ['rate', -0.1, -0.05], ['kg', 0.15, 0.08]] },
  laser: { category: 'sight', fits: isGun, effects: [['critical', 0.08, 0.15]] },

  foregrip: { category: 'ergonomics', fits: (kind, g) => isCarbine(kind, g) || isShotgun(kind, g), effects: [['spread', -0.1, -0.2], ['kg', 0.06, 0.03]] },
  texturedGrip: { category: 'ergonomics', fits: isGun, effects: [['reload', -0.1, -0.2], ['rate', 0.03, 0.06]] },
  recoilStock: { category: 'ergonomics', fits: isLong, effects: [['spread', -0.12, -0.22], ['recoil', -0.15, -0.3], ['kg', 0.12, 0.06]] },
  skeletonStock: { category: 'ergonomics', fits: isLong, effects: [['kg', -0.15, -0.3], ['reload', -0.05, -0.1], ['spread', 0.15, 0.08]] },
  largeGrip: { category: 'ergonomics', fits: isHandgun, effects: [['spread', -0.12, -0.22], ['kg', 0.1, 0.05]] },

  lightBolt: { category: 'action', fits: isSelfLoading, effects: [['rate', 0.1, 0.18], ['hits', -0.2, -0.1]] },
  polishedBolt: { category: 'action', fits: isManual, effects: [['rate', 0.08, 0.15]] },
  matchTrigger: { category: 'action', fits: isGun, effects: [['rate', 0.06, 0.12], ['critical', 0.03, 0.06]] },
  chromedAction: { category: 'action', fits: isGun, isWornOnly: true, effects: [['hits', 0.3, 0.6]] },
  killCounter: { category: 'action', fits: isGun, effects: [['moreXp', 0.2, 0.4]] },

  // ── What cuts ──
  honedEdge: { category: 'edge', fits: isSharp, effects: [['damage', 0.08, 0.15], ['hits', -0.1, -0.05]] },
  razorEdge: { category: 'edge', fits: isSharp, effects: [['critical', 0.1, 0.18], ['hits', -0.2, -0.1]] },
  serratedEdge: { category: 'edge', fits: isBladed, effects: [['rending', 0.2, 0.35], ['rate', -0.08, -0.04]] },

  groovedBlade: { category: 'body', fits: isBladed, effects: [['rending', 0.15, 0.3], ['kg', -0.05, -0.1]] },
  longBlade: { category: 'body', fits: isBladed, effects: [['reach', 0.12, 0.22], ['kg', 0.2, 0.1], ['rate', -0.08, -0.04]] },
  thickBlade: { category: 'body', fits: isBladed, effects: [['damage', 0.06, 0.12], ['push', 0.2, 0.4], ['kg', 0.3, 0.15]] },
  hollowBlade: { category: 'body', fits: isBladed, effects: [['rate', 0.06, 0.12], ['kg', -0.15, -0.3], ['hits', -0.2, -0.1]] },
  carbonSteelBlade: { category: 'body', fits: isBladed, isWornOnly: true, effects: [['hits', 0.3, 0.6]] },

  // ── What strikes ──
  thickFace: { category: 'face', fits: isBlunt, effects: [['damage', 0.1, 0.18], ['push', 0.15, 0.3], ['kg', 0.2, 0.1], ['rate', -0.08, -0.04]] },
  rivetedFace: { category: 'face', fits: isBlunt, effects: [['rending', 0.15, 0.3], ['kg', 0.1, 0.05]] },
  spikedFace: { category: 'face', fits: isBlunt, effects: [['critical', 0.1, 0.18], ['hits', -0.2, -0.1]] },
  electrodes: { category: 'face', fits: among('stunBaton'), effects: [['stunning', 0.15, 0.3], ['kg', 0.1, 0.05]] },

  longShaft: { category: 'shaft', fits: isShafted, effects: [['reach', 0.1, 0.2], ['effort', 0.15, 0.08]] },
  carbonShaft: { category: 'shaft', fits: isShafted, effects: [['rate', 0.06, 0.12], ['kg', -0.15, -0.3], ['hits', -0.2, -0.1]] },
  steelCoreShaft: { category: 'shaft', fits: isShafted, isWornOnly: true, effects: [['hits', 0.3, 0.6], ['kg', 0.15, 0.08]] },

  // ── Both ──
  cordWrap: { category: 'grip', fits: isMelee, effects: [['rate', 0.05, 0.1], ['effort', -0.05, -0.1]] },
  dampedGrip: { category: 'grip', fits: isMelee, effects: [['effort', -0.15, -0.3]] },
  longGrip: { category: 'grip', fits: isBladed, effects: [['reach', 0.1, 0.2], ['effort', 0.15, 0.08]] },

  forwardWeight: { category: 'weight', fits: isMelee, effects: [['damage', 0.06, 0.12], ['push', 0.2, 0.4], ['effort', 0.2, 0.1]] },
  balancedWeight: { category: 'weight', fits: isMelee, effects: [['critical', 0.08, 0.15], ['effort', -0.05, -0.1]] },
  lightWeight: { category: 'weight', fits: isMelee, effects: [['rate', 0.06, 0.12], ['kg', -0.1, -0.2], ['push', -0.3, -0.15]] },

  rustproof: { category: 'finish', fits: isMelee, isWornOnly: true, effects: [['hits', 0.3, 0.6]] },
  slickCoating: { category: 'finish', fits: isMelee, effects: [['rate', 0.06, 0.12]] },
  killNotches: { category: 'finish', fits: isMelee, effects: [['moreXp', 0.2, 0.4]] },

  lanyard: { category: 'extra', fits: isMelee, effects: [['effort', -0.1, -0.2]] },
  spikedGuard: { category: 'extra', fits: isMelee, effects: [['stunning', 0.1, 0.2], ['kg', 0.08, 0.04]] },
} satisfies Record<string, Part>
export type WeaponAffixId = keyof typeof PARTS
export const WEAPON_AFFIX_IDS = Object.keys(PARTS) as WeaponAffixId[]
export const partOf = (id: WeaponAffixId): Part => PARTS[id]
export const isWeaponAffix = (id: string): id is WeaponAffixId => Object.hasOwn(PARTS, id)

/** Whether where a gun with these on it would shoot is shown (aimLine.ts): only with something to aim by (the user's rule, 2026-12-23). */
export const hasSight = (affixes: readonly { id: string }[] = []) => affixes.some(({ id }) => isWeaponAffix(id) && partOf(id).category === 'sight')

/** Those a weapon may still be given, besides the ones it is to keep: none for a place that has one. */
export const openTo = (kind: GearKind, g: Armed, q: Quality, kept: readonly { id: string }[]) => {
  const taken = new Set(kept.flatMap(({ id }) => (isWeaponAffix(id) ? [partOf(id).category] : [])))
  return WEAPON_AFFIX_IDS.filter((id) => {
    const { category, fits, isWornOnly } = partOf(id)
    return !taken.has(category) && fits(kind, g) && !(isWornOnly && q === 4)
  })
}

/** All that one does to a weapon, by how much of the first of it there is; of what lasts for ever, none of how long it lasts. */
export function effectsOn(g: Armed, id: WeaponAffixId, by: number): { stat: StatId; by: number }[] {
  const { effects } = partOf(id)
  const [, worst, best] = effects[0]
  const at = (by - worst) / (best - worst)
  // (How good it is, by fifths of its bounds: affixes.ts affixQuality.)
  const step = Math.min(SCOPE_STEPS, Math.floor((Math.round(at * SCOPE_SIZES) * SCOPE_STEPS) / SCOPE_SIZES) + 1)
  const more = id === 'scope' ? ((mostOf(gun(g)) - gun(g).range) * step) / SCOPE_STEPS / gun(g).range : by
  return effects.flatMap(([stat, from, to], i) => (stat === 'hits' && g.hits === Infinity ? [] : [{ stat, by: i ? +(from + (to - from) * at).toFixed(2) : more }]))
}
/** How much that comes to in the weapon's own number, to so many digits; of what is whole, one at the least. */
export function changeOf(g: Armed, stat: StatId, by: number): number {
  const { is, of, digits } = statOf(stat)
  if (is !== 'share') return by
  return +(of(g) * by).toFixed(digits) || (digits ? 0 : Math.sign(by))
}
/** Whatever is taken off a number, so much of it is left. */
const LEAST = 0.2
/** A weapon with these on it. Each does what it does to the weapon as it is without any, and all of it is added up: what each is told to do comes to what the weapon does. */
export function withParts(g: Armed, affixes: readonly { id: string; by: number }[]): Armed {
  const sums = new Map<StatId, number>()
  for (const { id, by } of affixes) if (isWeaponAffix(id)) for (const e of effectsOn(g, id, by)) sums.set(e.stat, (sums.get(e.stat) ?? 0) + changeOf(g, e.stat, e.by))
  // (What else makes it shoot farther, or less far, does so with any scope.)
  const farther = affixes.reduce((sum, { id, by }) => sum + (id === 'scope' || !isWeaponAffix(id) ? 0 : effectsOn(g, id, by).reduce((n, e) => n + (e.stat === 'range' ? changeOf(g, 'range', e.by) : 0), 0)), 0)
  const bare: Armed = farther ? { ...gun(g), rangeMost: Math.max(gun(g).range, gun(g).rangeMost) + farther } : g
  return [...sums].reduce<Armed>((now, [stat, sum]) => {
    const { of, put } = statOf(stat)
    return { ...now, ...put(g, +Math.max(of(g) * LEAST, of(g) + sum).toFixed(4)) } as Armed
  }, bare)
}
