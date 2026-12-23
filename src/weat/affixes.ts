// What a weapon, a gun or a dish has besides its quality (词条): each one number, by chance within its bounds.
// A weapon is given them at the workbench at home (roomActs/forge.ts), a dish as it is cooked (roomActs/home.ts); what
// is found or bought has none. The page and the server go by the same: `withAffixes` puts them into a thing's own
// numbers, after its quality (gear.ts gearIn).

import type { EffectKind } from './effectKinds'
import type { Food, Gear, GearKind, Weapon } from './gear'
import type { Gun } from './guns'
import { QUALITIES, rollQuality, type Quality } from './quality'

type Armed = Weapon | Gun
/** `from` to `to`, by steps of `step`: how much of it one may have. `fits`: whether a weapon may have it at that quality. */
type WeaponAffix = { from: number; to: number; fits: (is: Armed['is'], q: Quality) => boolean; on: <T extends Armed>(gear: T, by: number) => T }
const any = () => true
const melee = (is: Armed['is']) => is === 'weapon'
const gun = (is: Armed['is']) => is === 'gun'
const onWeapon = (change: (w: Weapon, by: number) => Partial<Weapon>) => <T extends Armed>(gear: T, by: number): T => (gear.is === 'weapon' ? { ...gear, ...change(gear, by) } : gear)
const onGun = (change: (g: Gun, by: number) => Partial<Gun>) => <T extends Armed>(gear: T, by: number): T => (gear.is === 'gun' ? { ...gear, ...change(gear, by) } : gear)
/** (What is told of it is as long as can be read.) */
const neat = (v: number) => +v.toFixed(2)

const WEAPON_AFFIXES = {
  sharp: { from: 0.08, to: 0.15, fits: any, on: (g, by) => ({ ...g, damage: Math.max(g.damage + 1, Math.round(g.damage * (1 + by))) }) },
  quick: { from: 0.06, to: 0.12, fits: any, on: (g, by) => ({ ...g, everyS: g.everyS / (1 + by) }) },
  // (The best are never worn anyway.)
  sturdy: { from: 0.3, to: 0.6, fits: (_, q) => q < 4, on: (g, by) => ({ ...g, hits: Math.round(g.hits * (1 + by)) }) },
  critical: { from: 0.08, to: 0.15, fits: any, on: (g, by) => ({ ...g, critical: by }) },
  bounty: { from: 0.2, to: 0.4, fits: any, on: (g, by) => ({ ...g, bounty: by }) },
  rending: { from: 0.15, to: 0.3, fits: melee, on: onWeapon((_, by) => ({ rending: by })) },
  stunning: { from: 0.1, to: 0.2, fits: melee, on: onWeapon((_, by) => ({ stunning: by })) },
  long: { from: 0.1, to: 0.2, fits: melee, on: onWeapon((w, by) => ({ reach: neat(w.reach * (1 + by)) })) },
  easy: { from: 0.15, to: 0.3, fits: melee, on: onWeapon((_, by) => ({ easy: by })) },
  steady: { from: 0.2, to: 0.4, fits: gun, on: onGun((g, by) => ({ spreadDeg: neat(g.spreadDeg * (1 - by)) })) },
  deft: { from: 0.15, to: 0.3, fits: gun, on: onGun((g, by) => ({ reloadS: neat(g.reloadS * (1 - by)) })) },
  roomy: { from: 0.2, to: 0.4, fits: gun, on: onGun((g, by) => ({ holds: Math.max(g.holds + 1, Math.round(g.holds * (1 + by))) })) },
  silent: { from: 0.3, to: 0.5, fits: gun, on: onGun((g, by) => ({ heard: Math.round(g.heard * (1 - by)) })) },
} satisfies Record<string, WeaponAffix>
export type WeaponAffixId = keyof typeof WEAPON_AFFIXES
const WEAPON_IDS = Object.keys(WEAPON_AFFIXES) as WeaponAffixId[]

/** A blow that is one does so many times the harm. */
export const CRITICAL_TIMES = 2
/** One stunned stands so long (s); one bleeding loses so much health a second, for so long (s). */
export const STUN_S = 1
export const BLEED_HARM = 3
export const BLEED_S = 8

/** What a dish does besides: an effect for so long (s), or (`fuller`) its own, for longer. `step`: in kilograms it goes by halves. */
type FoodAffix = { from: number; to: number; step?: number; gives?: EffectKind; s?: number; cures?: readonly EffectKind[] }
const MINUTE_S = 60
const gives = (kind: EffectKind, minutes: number, from = 0, to = 0, more: Partial<FoodAffix> = {}): FoodAffix => ({ from, to, gives: kind, s: minutes * MINUTE_S, ...more })
const FOOD_AFFIXES = {
  strong: gives('strong', 5, 0.1, 0.2),
  tough: gives('tough', 5, 0.1, 0.2),
  tireless: gives('tireless', 8, 0.15, 0.3),
  filling: { from: 0.5, to: 1 },
  refreshing: gives('refreshed', 5, 0, 0, { cures: ['poison'] }),
  hearty: gives('hearty', 8, 5, 10, { step: 0.5 }),
} satisfies Record<string, FoodAffix>
export type FoodAffixId = keyof typeof FOOD_AFFIXES
const FOOD_IDS = Object.keys(FOOD_AFFIXES) as FoodAffixId[]

/** What a dish has of what it is mostly made of (recipes.ts `main`). */
const FROM_FOOD: Partial<Record<GearKind, FoodAffixId>> = {
  steak: 'strong', groundBeef: 'strong', bacon: 'strong',
  chicken: 'tough', eggs: 'tough',
  salmon: 'tireless', tunaCan: 'tireless',
  rice: 'filling', pasta: 'filling', potato: 'filling', bread: 'filling',
  tomato: 'refreshing', onion: 'refreshing', lettuce: 'refreshing',
  cheese: 'hearty', frozenPizza: 'hearty',
}
export const affixFrom = (kind: GearKind): FoodAffixId | undefined => FROM_FOOD[kind]

export type AffixId = WeaponAffixId | FoodAffixId
/** One that a thing has, and how much of it: a share, or kilograms; 0 where there is no more or less of it. */
export type Affix = { id: AffixId; by: number }
const isFoodAffix = (id: AffixId): id is FoodAffixId => Object.hasOwn(FOOD_AFFIXES, id)
export const boundsOf = (id: AffixId): { from: number; to: number; step?: number } => (isFoodAffix(id) ? FOOD_AFFIXES[id] : WEAPON_AFFIXES[id])
/** The effect one gives, and for how long. */
export const affixGives = (id: AffixId): Pick<FoodAffix, 'gives' | 's'> => (isFoodAffix(id) ? (FOOD_AFFIXES[id] as FoodAffix) : {})

/** The most a thing may have, by its quality. */
const WEAPON_MOST = [1, 2, 3, 4, 5] as const
const FOOD_MOST = [1, 1, 2, 2, 3] as const
export const affixesMost = (is: Gear['is'], q: Quality = 0) => (is === 'weapon' || is === 'gun' ? WEAPON_MOST[q] : is === 'food' ? FOOD_MOST[q] : 0)
/** Those a weapon may still be given, besides the ones it is to keep. */
export const openTo = (is: Armed['is'], q: Quality, kept: readonly Affix[]) => WEAPON_IDS.filter((id) => WEAPON_AFFIXES[id].fits(is, q) && !kept.some((a) => a.id === id))

/** One of which there is no more or less is always of this quality. */
const EVEN_QUALITY: Quality = 1
/** The better qualities are so many times as common, at each step up, as among things found (quality.ts). */
const AFFIX_LUCK = 2
/** From the least to the most of it there may be, in how many steps. */
const stepsOf = (id: AffixId) => {
  const { from, to, step = 0.01 } = boundsOf(id)
  return { from, step, n: Math.round((to - from) / step) }
}
const qualityAt = (i: number, n: number): Quality => (n ? (Math.min(QUALITIES.length - 1, Math.max(0, Math.floor((i * QUALITIES.length) / n))) as Quality) : EVEN_QUALITY)
/** How good one is: a fifth of its bounds for each quality, the best at the top. It has nothing to do with how good the thing is that has it (the user's rule, 2026-12-23). */
export function affixQuality({ id, by }: Affix): Quality {
  const { from, step, n } = stepsOf(id)
  return qualityAt(Math.round((by - from) / step), n)
}
const pick = <T>(all: readonly T[], rnd: () => number) => all[Math.min(all.length - 1, Math.floor(rnd() * all.length))]
/** First how good it is, then how much of it there is, of what that quality may have. */
const roll = (id: AffixId, rnd: () => number): Affix => {
  const { from, step, n } = stepsOf(id)
  const q = n ? rollQuality(AFFIX_LUCK, rnd) : EVEN_QUALITY
  const at = pick(Array.from({ length: n + 1 }, (_, i) => i).filter((i) => qualityAt(i, n) === q), rnd)
  return { id, by: +(from + at * step).toFixed(2) }
}
/** One more for a weapon that has `kept`. */
export const rollWeaponAffix = (is: Armed['is'], q: Quality, kept: readonly Affix[], rnd: () => number) => roll(pick(openTo(is, q, kept), rnd), rnd)
/** All a dish has: the first of what it is mostly made of, the rest as they come. */
export function rollFoodAffixes(main: GearKind, q: Quality, rnd: () => number): Affix[] {
  const got: FoodAffixId[] = [affixFrom(main) ?? pick(FOOD_IDS, rnd)]
  while (got.length < affixesMost('food', q)) got.push(pick(FOOD_IDS.filter((id) => !got.includes(id)), rnd))
  return got.map((id) => roll(id, rnd))
}

/** A thing with what these do put into its numbers. */
export function withAffixes(gear: Gear, affixes: readonly Affix[]): Gear {
  if (gear.is === 'weapon' || gear.is === 'gun') return affixes.reduce<Armed>((g, { id, by }) => (isFoodAffix(id) ? g : (WEAPON_AFFIXES[id] as WeaponAffix).on(g, by)), gear)
  return gear.is === 'food' ? affixes.reduce<Food>((f, { id, by }) => (isFoodAffix(id) ? withFoodAffix(f, id, by) : f), gear) : gear
}
function withFoodAffix(food: Food, id: FoodAffixId, by: number): Food {
  if (id === 'filling') return { ...food, gives: { ...food.gives, ...(food.gives?.fed && { fed: Math.round(food.gives.fed * (1 + by)) }) } }
  const { gives: kind, s, cures = [] }: FoodAffix = FOOD_AFFIXES[id]
  return { ...food, gives: { ...food.gives, [kind!]: s }, ...(by && { powers: { ...food.powers, [kind!]: by } }), ...(cures.length && { cures: [...new Set([...(food.cures ?? []), ...cures])] }) }
}

/** How strong a dish makes an effect: between which bounds; none: it is as it is. */
export function powerBounds(kind: EffectKind): readonly [from: number, to: number] | undefined {
  const by = FOOD_IDS.map((id): FoodAffix => FOOD_AFFIXES[id]).find((a) => a.gives === kind)
  return by?.to ? [by.from, by.to] : undefined
}
/** An effect that only dishes with an affix give. */
export const isOfAffix = (kind: EffectKind) => FOOD_IDS.some((id) => (FOOD_AFFIXES[id] as FoodAffix).gives === kind)
