// What a weapon or a gun may be made better with at the workbench: parts put on it, each for one place of it (its
// `category`), of which it has one at the most. A part does one thing or several, some of them for the worse: a drum
// holds far more, and is heavy and kicks. The better it is (affixes.ts affixQuality), the more of the good there is in
// it and the less of the bad.

import type { Messages } from '../i18n/keys'
import { isBlade, swingCost, type GearKind, type Weapon } from './gear'
import { mostOf, RANGE_CAP, type Gun } from './guns'
import { type At, type Bounds, numbersAt, presetFor } from './numbers'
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
type Effect = [stat: StatId, from: number, to: number]
/** What each is called is among the messages (i18n, weat/names.ts `affix`). `does`: what it changes, the first what it is rolled by; how much of each, at its worst and at its best (`effects`), is things.json's. `fits`: whether a weapon may have it; what makes one last is of no use to the best, never worn (`isWornOnly`). */
type Sort = { category: Category; does: readonly [StatId, ...StatId[]]; fits: (kind: GearKind, g: Armed) => boolean; isWornOnly?: boolean }

type Part = Omit<Sort, 'does'> & { effects: Effect[] }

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

const SORTS = {
  // ── Guns ──
  extendedMagazine: { category: 'feed', fits: isFed('magazine'), does: ['holds', 'kg'] },
  drum: { category: 'feed', fits: (kind, g) => isFast(kind, g) && gun(g).through < LARGE_THROUGH, does: ['holds', 'kg', 'spread', 'reload'] },
  quickMagazine: { category: 'feed', fits: isFed('magazine'), does: ['reload'] },
  coupledMagazines: { category: 'feed', fits: isCarbine, does: ['reload', 'kg'] },
  bigCylinder: { category: 'feed', fits: isFed('cylinder'), does: ['holds', 'kg'] },
  speedLoader: { category: 'feed', fits: isFed('cylinder'), does: ['reload'] },
  longTube: { category: 'feed', fits: isFed('tube'), does: ['holds', 'kg'] },
  shellCarrier: { category: 'feed', fits: isFed('tube'), does: ['reload', 'kg'] },
  deepMagazine: { category: 'feed', fits: isFed('internal'), does: ['holds', 'kg'] },
  stripperClip: { category: 'feed', fits: isFed('internal'), does: ['reload'] },
  clipPouch: { category: 'feed', fits: isFed('clip'), does: ['reload', 'kg'] },

  hotLoad: { category: 'round', fits: isGun, does: ['damage', 'push', 'spread', 'hits'] },
  hollowPoint: { category: 'round', fits: isBulletGun, does: ['damage', 'rending', 'range'] },
  piercing: { category: 'round', fits: isBulletGun, does: ['range', 'through', 'push'] },
  // (.300 Blackout is slower than sound already.)
  subsonic: { category: 'round', fits: (kind, g) => isBulletGun(kind, g) && gun(g).ammo !== 'blackoutRounds', does: ['heard', 'spread', 'damage'] },
  matchLoad: { category: 'round', fits: isBulletGun, does: ['spread', 'critical'] },
  bigBuckshot: { category: 'round', fits: isShotgun, does: ['damage', 'spread', 'reload'] },
  platedBuckshot: { category: 'round', fits: isShotgun, does: ['range', 'spread'] },

  longBarrel: { category: 'barrel', fits: isGun, does: ['range', 'damage', 'kg'] },
  heavyBarrel: { category: 'barrel', fits: isLong, does: ['spread', 'hits', 'kg'] },
  shortBarrel: { category: 'barrel', fits: isLong, does: ['rate', 'kg', 'range', 'heard'] },
  // (One is of no use on a revolver: it is loud at its cylinder too.)
  suppressor: { category: 'barrel', fits: (kind, g) => isGun(kind, g) && gun(g).feed !== 'cylinder', does: ['heard', 'kg', 'range'] },
  brake: { category: 'barrel', fits: isGun, does: ['spread', 'recoil', 'heard'] },
  choke: { category: 'barrel', fits: isShotgun, does: ['spread'] },

  redDot: { category: 'sight', fits: isGun, does: ['spread', 'rate'] },
  scope: { category: 'sight', fits: isScoped, does: ['range', 'spread', 'rate', 'kg'] },
  laser: { category: 'sight', fits: isGun, does: ['critical'] },

  foregrip: { category: 'ergonomics', fits: (kind, g) => isCarbine(kind, g) || isShotgun(kind, g), does: ['spread', 'kg'] },
  texturedGrip: { category: 'ergonomics', fits: isGun, does: ['reload', 'rate'] },
  recoilStock: { category: 'ergonomics', fits: isLong, does: ['spread', 'recoil', 'kg'] },
  skeletonStock: { category: 'ergonomics', fits: isLong, does: ['kg', 'reload', 'spread'] },
  largeGrip: { category: 'ergonomics', fits: isHandgun, does: ['spread', 'kg'] },

  lightBolt: { category: 'action', fits: isSelfLoading, does: ['rate', 'hits'] },
  polishedBolt: { category: 'action', fits: isManual, does: ['rate'] },
  matchTrigger: { category: 'action', fits: isGun, does: ['rate', 'critical'] },
  chromedAction: { category: 'action', fits: isGun, isWornOnly: true, does: ['hits'] },
  killCounter: { category: 'action', fits: isGun, does: ['moreXp'] },

  // ── What cuts ──
  honedEdge: { category: 'edge', fits: isSharp, does: ['damage', 'hits'] },
  razorEdge: { category: 'edge', fits: isSharp, does: ['critical', 'hits'] },
  serratedEdge: { category: 'edge', fits: isBladed, does: ['rending', 'rate'] },

  groovedBlade: { category: 'body', fits: isBladed, does: ['rending', 'kg'] },
  longBlade: { category: 'body', fits: isBladed, does: ['reach', 'kg', 'rate'] },
  thickBlade: { category: 'body', fits: isBladed, does: ['damage', 'push', 'kg'] },
  hollowBlade: { category: 'body', fits: isBladed, does: ['rate', 'kg', 'hits'] },
  carbonSteelBlade: { category: 'body', fits: isBladed, isWornOnly: true, does: ['hits'] },

  // ── What strikes ──
  thickFace: { category: 'face', fits: isBlunt, does: ['damage', 'push', 'kg', 'rate'] },
  rivetedFace: { category: 'face', fits: isBlunt, does: ['rending', 'kg'] },
  spikedFace: { category: 'face', fits: isBlunt, does: ['critical', 'hits'] },
  electrodes: { category: 'face', fits: among('stunBaton'), does: ['stunning', 'kg'] },

  longShaft: { category: 'shaft', fits: isShafted, does: ['reach', 'effort'] },
  carbonShaft: { category: 'shaft', fits: isShafted, does: ['rate', 'kg', 'hits'] },
  steelCoreShaft: { category: 'shaft', fits: isShafted, isWornOnly: true, does: ['hits', 'kg'] },

  // ── Both ──
  cordWrap: { category: 'grip', fits: isMelee, does: ['rate', 'effort'] },
  dampedGrip: { category: 'grip', fits: isMelee, does: ['effort'] },
  longGrip: { category: 'grip', fits: isBladed, does: ['reach', 'effort'] },

  forwardWeight: { category: 'weight', fits: isMelee, does: ['damage', 'push', 'effort'] },
  balancedWeight: { category: 'weight', fits: isMelee, does: ['critical', 'effort'] },
  lightWeight: { category: 'weight', fits: isMelee, does: ['rate', 'kg', 'push'] },

  rustproof: { category: 'finish', fits: isMelee, isWornOnly: true, does: ['hits'] },
  slickCoating: { category: 'finish', fits: isMelee, does: ['rate'] },
  killNotches: { category: 'finish', fits: isMelee, does: ['moreXp'] },

  lanyard: { category: 'extra', fits: isMelee, does: ['effort'] },
  spikedGuard: { category: 'extra', fits: isMelee, does: ['stunning', 'kg'] },
} satisfies Record<string, Sort>
export type WeaponAffixId = keyof typeof SORTS
export const WEAPON_AFFIX_IDS = Object.keys(SORTS) as WeaponAffixId[]
/** What makes a number less is never set to make it more, nor the other way round. */
const boundsBy = (stat: StatId, first: number): Bounds => {
  const { is } = STATS[stat]
  return is === 'count' ? [0, 20, 'whole'] : is === 'chance' ? [0, 1] : first < 0 ? [-0.9, 0] : [0, 5]
}
const PARTS = Object.fromEntries(
  WEAPON_AFFIX_IDS.map((id) => {
    const { does, ...sort }: Sort = SORTS[id]
    const preset = presetFor('affix', id)
    const effects = does.map((stat): Effect => [stat, preset[stat], preset[`${stat}Best`]])
    numbersAt(`affix-${id}`, Object.fromEntries(effects.flatMap((e) => [[e[0], [e, 1, ...boundsBy(e[0], e[1])] satisfies At], [`${e[0]}Best`, [e, 2, ...boundsBy(e[0], e[2])] satisfies At]])))
    return [id, { ...sort, effects }]
  }),
) as Record<WeaponAffixId, Part>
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
  // (One a weapon already has may lie outside of what its bounds are now.)
  const at = best === worst ? 1 : Math.min(1, Math.max(0, (by - worst) / (best - worst)))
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
