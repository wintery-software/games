// What a weapon, a gun or a dish has besides its quality (词条): each has a name, and is as good as chance made it, within
// its bounds. A weapon is given them at the workbench at home (roomActs/forge.ts; weaponAffixes.ts tells them all), a
// dish as it is cooked (roomActs/home.ts); what is found or bought has none. The page and the server go by the same:
// `withAffixes` puts them into a thing's own numbers, after its quality (gear.ts gearIn).

import { said, type Said } from '../i18n/keys'
import type { EffectKind } from './effectKinds'
import { gearOf, type Food, type Gear, type GearKind } from './gear'
import { numbers, numbersAt, presetOf } from './numbers'
import { QUALITIES, rollQuality, type Quality } from './quality'
import { type Armed, type Category, openTo, partOf, type WeaponAffixId, withParts } from './weaponAffixes'

/** A critical blow does so many times the harm; one stunned stands so long (s); one bleeding loses so much health a second, for so long (s). */
export const STRIKES = numbers('strikes', { critical: [1, 20], stunS: [0, 20], bleedHarm: [0, 100], bleedS: [0, 120, 'whole'] })

/** What a dish does besides: an effect for so long (s), or (`fuller`) its own, for longer. `step`: in kilograms it goes by halves. */
type FoodAffix = { from: number; to: number; step?: number; gives?: EffectKind; s?: number; cures?: readonly EffectKind[] }
const MINUTE_S = 60
const DISH = presetOf('dishAffixes')
const FOOD_AFFIXES = {
  strong: { from: DISH.strong, to: DISH.strongBest, gives: 'strong', s: DISH.strongS },
  tough: { from: DISH.tough, to: DISH.toughBest, gives: 'tough', s: DISH.toughS },
  tireless: { from: DISH.tireless, to: DISH.tirelessBest, gives: 'tireless', s: DISH.tirelessS },
  filling: { from: DISH.filling, to: DISH.fillingBest },
  refreshing: { from: 0, to: 0, gives: 'refreshed', s: DISH.refreshingS, cures: ['poison'] },
  hearty: { from: DISH.hearty, to: DISH.heartyBest, step: 0.5, gives: 'hearty', s: DISH.heartyS },
} satisfies Record<string, FoodAffix>
const SHARE = [0, 5] as const
const LASTS = [1, 86_400, 'whole'] as const
numbersAt('dishAffixes', {
  ...Object.fromEntries((['strong', 'tough', 'tireless', 'filling'] as const).flatMap((id) => [[id, [FOOD_AFFIXES[id], 'from', ...SHARE]], [`${id}Best`, [FOOD_AFFIXES[id], 'to', ...SHARE]]])),
  ...Object.fromEntries((['strong', 'tough', 'tireless', 'refreshing', 'hearty'] as const).map((id) => [`${id}S`, [FOOD_AFFIXES[id], 's', ...LASTS]])),
  hearty: [FOOD_AFFIXES.hearty, 'from', 0, 100],
  heartyBest: [FOOD_AFFIXES.hearty, 'to', 0, 100],
})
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
/** One that a thing has, and how much of it, or of the first thing it does: a share, or kilograms; 0 where there is no more or less of it. */
export type Affix = { id: AffixId; by: number }
export const isFoodAffix = (id: AffixId): id is FoodAffixId => Object.hasOwn(FOOD_AFFIXES, id)
const boundsOf = (id: AffixId): { from: number; to: number; step?: number } => {
  if (isFoodAffix(id)) return FOOD_AFFIXES[id]
  const { effects } = partOf(id)
  return { from: effects[0][1], to: effects[0][2] }
}
/** What of a weapon it makes better; a dish's have none. */
export const affixCategory = (id: AffixId): Category | undefined => (isFoodAffix(id) ? undefined : partOf(id).category)

/** The most a thing may have, by its quality. */
const WEAPON_MOST = [1, 2, 3, 4, 5] as const
const FOOD_MOST = [1, 1, 2, 2, 3] as const
export const affixesMost = (is: Gear['is'], q: Quality = 0) => (is === 'weapon' || is === 'gun' ? WEAPON_MOST[q] : is === 'food' ? FOOD_MOST[q] : 0)

/** One of which there is no more or less is always of this quality. */
const EVEN_QUALITY: Quality = 1
/** The better qualities are so many times as common, at each step up, as among things found (quality.ts). */
const AFFIXES = numbers('affixes', { luck: [0, 10] })
/** From the least to the most of it there may be, in how many steps. */
const stepsOf = (id: AffixId) => {
  const { from, to, step = 0.01 } = boundsOf(id)
  return { from, step: step * Math.sign(to - from), n: Math.round(Math.abs(to - from) / step) }
}
const qualityAt = (i: number, n: number): Quality => (n ? (Math.min(QUALITIES.length - 1, Math.max(0, Math.floor((i * QUALITIES.length) / n))) as Quality) : EVEN_QUALITY)
/** How good one is: a fifth of its bounds for each quality, the best at the top. It has nothing to do with how good the thing is that has it (the user's rule, 2026-12-23). */
export function affixQuality({ id, by }: Affix): Quality {
  const { from, step, n } = stepsOf(id)
  return qualityAt(Math.round((by - from) / step), n)
}
/** One as good as those of that quality are at their best. */
export function affixAt(id: AffixId, q: Quality): Affix {
  const { from, step, n } = stepsOf(id)
  const at = Array.from({ length: n + 1 }, (_, i) => i).findLast((i) => qualityAt(i, n) === q) ?? n
  return { id, by: +(from + at * step).toFixed(2) }
}
const pick = <T>(all: readonly T[], rnd: () => number) => all[Math.min(all.length - 1, Math.floor(rnd() * all.length))]
/** First how good it is, then how much of it there is, of what that quality may have. */
const roll = (id: AffixId, rnd: () => number): Affix => {
  const { from, step, n } = stepsOf(id)
  const q = n ? rollQuality(AFFIXES.luck, rnd) : EVEN_QUALITY
  const at = pick(Array.from({ length: n + 1 }, (_, i) => i).filter((i) => qualityAt(i, n) === q), rnd)
  return { id, by: +(from + at * step).toFixed(2) }
}
/** One more for a weapon that has `kept`: first what of it is made better, then with what. */
export function rollWeaponAffix(kind: GearKind, q: Quality, kept: readonly Affix[], rnd: () => number): Affix {
  const open = openTo(kind, gearOf(kind) as Armed, q, kept)
  const category = pick([...new Set(open.map((id) => partOf(id).category))], rnd)
  return roll(pick(open.filter((id) => partOf(id).category === category), rnd), rnd)
}
/** All a dish has: the first of what it is mostly made of, the rest as they come. */
export function rollFoodAffixes(main: GearKind, q: Quality, rnd: () => number): Affix[] {
  const got: FoodAffixId[] = [affixFrom(main) ?? pick(FOOD_IDS, rnd)]
  while (got.length < affixesMost('food', q)) got.push(pick(FOOD_IDS.filter((id) => !got.includes(id)), rnd))
  return got.map((id) => roll(id, rnd))
}

/** A thing with what these do put into its numbers. */
export function withAffixes(gear: Gear, affixes: readonly Affix[]): Gear {
  if (gear.is === 'weapon' || gear.is === 'gun') return withParts(gear, affixes)
  return gear.is === 'food' ? affixes.reduce<Food>((f, { id, by }) => (isFoodAffix(id) ? withFoodAffix(f, id, by) : f), gear) : gear
}
function withFoodAffix(food: Food, id: FoodAffixId, by: number): Food {
  if (id === 'filling') return { ...food, gives: { ...food.gives, ...(food.gives?.fed && { fed: Math.round(food.gives.fed * (1 + by)) }) } }
  const { gives: kind, s, cures = [] }: FoodAffix = FOOD_AFFIXES[id]
  return { ...food, gives: { ...food.gives, [kind!]: s }, ...(by && { powers: { ...food.powers, [kind!]: by } }), ...(cures.length && { cures: [...new Set([...(food.cures ?? []), ...cures])] }) }
}

const share = (v: number) => `${Math.round(v * 100)}%`
/** What a dish's does; with no `by`, between which bounds. */
export function foodAffixDoes(id: FoodAffixId, by?: number): Said {
  const { from, to, step, s = 0 }: FoodAffix = FOOD_AFFIXES[id]
  const n = by === undefined ? (step ? `${from}~${to}` : `${Math.round(from * 100)}~${share(to)}`) : step ? `${by}` : share(by)
  const minutes = s / MINUTE_S
  if (id === 'filling') return said('weat.affixDoes.filling', { n })
  return id === 'refreshing' ? said('weat.affixDoes.refreshing', { minutes }) : said(`weat.affixDoes.${id}`, { n, minutes })
}
/** How strong a dish makes an effect: between which bounds; none: it is as it is. */
export function powerBounds(kind: EffectKind): readonly [from: number, to: number] | undefined {
  const by = FOOD_IDS.map((id): FoodAffix => FOOD_AFFIXES[id]).find((a) => a.gives === kind)
  return by?.to ? [by.from, by.to] : undefined
}
/** An effect that only dishes with an affix give. */
export const isOfAffix = (kind: EffectKind) => FOOD_IDS.some((id) => (FOOD_AFFIXES[id] as FoodAffix).gives === kind)
