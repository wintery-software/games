// The few shops still open: where they are, what each sells, and how much of it is there; at what price, and on what
// terms, is in the database (economy.ts). What is on the shelves is the same for everyone, and kept with the shop. A
// truck comes every so often; it brings of each thing some, or none, and what is sold is gone until the next.

import { valueOf } from './economy'
import { DAY_MS, GEAR_KINDS, gearIn, gearOf, isGraded, isSpoiled, type GearKind, type Stack } from './gear'
import { hash } from './land'
import { PRICE_TIMES, rollQuality, type Quality } from './quality'

export const SHOP_KINDS = ['relief', 'station', 'guns'] as const
export type ShopKind = (typeof SHOP_KINDS)[number]
/** The shelves a shop's goods stand on. */
export const SHELVES = ['fresh', 'food', 'drink', 'medicine', 'gun', 'ammo', 'weapon', 'clothing', 'material'] as const
export type Shelf = (typeof SHELVES)[number]

/** (`id`: the place's, rooms/shops.ts.) */
export type Shop = { id: string; kind: ShopKind }
/**
 * The large stores are shut (rooms/shops.ts): what they had, the army gives out at its aid station, for coins. Costco's
 * petrol station and the gun shop are where they really are.
 */
export const SHOPS: readonly Shop[] = [
  { id: 'aid', kind: 'relief' },
  { id: 'costco-gas', kind: 'station' },
  { id: 'reeds', kind: 'guns' },
  { id: 'aid-downtown', kind: 'relief' },
]
export const shopOf = (id: unknown) => SHOPS.find((s) => s.id === id)

const FRESH: readonly GearKind[] = ['milk', 'cheese', 'eggs', 'groundBeef', 'steak', 'chicken', 'salmon', 'bacon', 'hotDogs', 'duckNeck', 'frozenPizza', 'apple', 'banana', 'orange', 'lettuce', 'tomato', 'potato', 'onion']
const DRINKS: readonly GearKind[] = ['water', 'soda', 'sportsDrink', 'orangeJuice', 'coldBrew']
export function shelfOf(kind: GearKind): Shelf {
  const { is } = gearOf(kind)
  return is !== 'food' ? is : FRESH.includes(kind) ? 'fresh' : DRINKS.includes(kind) ? 'drink' : 'food'
}

/** What is sold by the box: how many in one, at its one price. */
const BOX: Partial<Record<GearKind, number>> = { rimfireRounds: 25, pistolRounds: 10, magnumRounds: 10, shells: 5, rifleRounds: 5, carbineRounds: 20, shortRifleRounds: 20, blackoutRounds: 20, heavyPistolRounds: 10, longRifleRounds: 5, springfieldRounds: 5, mauserRounds: 5, sniperRounds: 5, heavyRounds: 5 }
export const boxOf = (kind: GearKind) => BOX[kind] ?? 1
/** What one of a thing is worth, new and plain; 0: no shop knows it. */
export const worthOf = (kind: GearKind) => (valueOf(kind) ?? 0) / boxOf(kind)

/** What each kind of shop sells; and what it takes, where that is more. */
const TRADE: Record<ShopKind, { sells: (kind: GearKind) => boolean; takes?: (kind: GearKind) => boolean }> = {
  // (All one lives on, nothing to fight with; but it takes whatever there is.)
  relief: { sells: (k) => ['food', 'medicine', 'clothing'].includes(gearOf(k).is) && k !== 'stabVest', takes: () => true },
  station: { sells: (k) => (['drink', 'food'].includes(shelfOf(k)) && !['rice', 'pasta', 'cereal'].includes(k)) || ['banana', 'apple', 'hotDogs', 'milk', 'bandage', 'painkiller', 'cap'].includes(k) },
  guns: { sells: (k) => ['gun', 'ammo'].includes(shelfOf(k)) || (shelfOf(k) === 'weapon' && !['fryingPan', 'golfClub', 'wrench', 'kitchenKnife'].includes(k)) || k === 'stabVest' },
}

/** What may stand on a shop's shelves, whether it has a price or not. */
export const rangeOf = (kind: ShopKind): GearKind[] => GEAR_KINDS.filter(TRADE[kind].sells)
/** What of it has one, and so is sold. */
export const goodsOf = (shop: Shop): GearKind[] => rangeOf(shop.kind).filter((k) => priceAt(shop, k))
/** What a shop asks for what it has set no price of its own for: the one everywhere, at the shop's rate. (No shop asks more or less than that for a gun.) */
export const usualPriceAt = (shop: Shop, good: GearKind) => (valueOf(good) ?? 0) * (gearOf(good).is === 'gun' ? 1 : (valueOf('shop/priceRate', shop.id) ?? 0))
/** What a shop asks; 0: it is not sold. */
export function priceAt(shop: Shop, good: GearKind, q: Quality = 0): number {
  const price = valueOf(good, shop.id) ?? usualPriceAt(shop, good)
  return price && Math.max(1, Math.round(price * PRICE_TIMES[q]))
}
/** The least one of a thing is to be had for anywhere: no one gives more for it, whatever the prices are. */
export const cheapest = (kind: GearKind, q: Quality = 0) => Math.min(...SHOPS.filter((s) => TRADE[s.kind].sells(kind)).map((s) => priceAt(s, kind, q) / boxOf(kind) || Infinity))

/** From one truck to the next. */
export const TRUCK_EVERY_MS = 30 * 60_000
/** How often a truck brings none of a thing: of what is cheap, and of what is dear. */
const LACK = [0.12, 0.45] as const
const DEAR = 200
/** And of a gun, the rarer the dearer the real one is, whatever is asked for it here. (Edited too: gunEdits.ts.) */
const [RARE_LACK, RAREST_LACK] = [0.75, 0.92]
export const LACKS: Partial<Record<GearKind, number>> = {
  ...Object.fromEntries((['ak47', 'ddm4', 'mcx', 'mp5', 'staccato', 'vector', 'm14'] as const).map((k) => [k, RARE_LACK])),
  ...Object.fromEntries((['sr25', 'svd', 'axmc', 'm82'] as const).map((k) => [k, RAREST_LACK])),
  // (The old ones come by ones and twos.)
  mosin: 0.6,
  sks: 0.6,
  garand: RARE_LACK,
  kar98k: RARE_LACK,
  glock18: 0.985,
}
/** What one lot of a thing is worth, about (coins): of what is dear there are few. */
const LOT_WORTH = 420
const LOT_MAX = 40
/** A shop has little that is better than plain. */
const SHOP_LUCK = 0.75

export const truckOf = (now: number) => Math.floor(now / TRUCK_EVERY_MS)
export const nextTruckAt = (now: number) => (truckOf(now) + 1) * TRUCK_EVERY_MS

const lotOf = (shop: Shop, good: GearKind) => [...`${shop.id}/${good}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
/** How good all are of a thing that a truck brought a shop. */
export const qualityOf = (shop: Shop, good: GearKind, truck: number): Quality => (isGraded(good) ? rollQuality(SHOP_LUCK, () => hash(lotOf(shop, good) + 2, truck)) : 0)
/** How often a truck brings none of a thing. */
export function lackOf(good: GearKind) {
  if (LACKS[good] !== undefined) return LACKS[good]
  return gearOf(good).is === 'gun' ? LACK[1] : LACK[0] + (LACK[1] - LACK[0]) * Math.min(1, (valueOf(good) ?? 0) / DEAR)
}
/** How many of a thing a truck brings a shop, by what it costs as it comes. */
export function broughtTo(shop: Shop, good: GearKind, truck: number) {
  const price = valueOf(good) ?? valueOf(good, shop.id)
  if (!price || !TRADE[shop.kind].sells(good)) return 0
  const lot = lotOf(shop, good)
  if (hash(lot, truck) < lackOf(good)) return 0
  const most = Math.min(LOT_MAX, (LOT_WORTH / price / PRICE_TIMES[qualityOf(shop, good, truck)]) * (valueOf('shop/stockRate', shop.id) ?? 0))
  return Math.max(1, Math.round(most * (0.4 + 0.6 * hash(lot + 1, truck))))
}

/** What a shop has, kept with its room: which truck brought it (counted from the epoch), what is left of each thing and how good it is, and the coins left for what it takes. */
export type Stock = { truck: number; goods: Partial<Record<GearKind, { n: number; q: Quality }>>; cash: number }
/** As it is now: as it was kept, or, with another truck come since, what that brought. (From then on no price changes how much there is.) */
export function stockNow(shop: Shop, kept: Stock | undefined, now: number): Stock {
  const truck = truckOf(now)
  if (kept?.truck === truck) return kept
  const goods = Object.fromEntries(rangeOf(shop.kind).flatMap((k) => (broughtTo(shop, k, truck) ? [[k, { n: broughtTo(shop, k, truck), q: qualityOf(shop, k, truck) }]] : [])))
  return { truck, goods, cash: valueOf('shop/cash', shop.id) ?? 0 }
}
export const leftAt = ({ goods }: Stock, good: GearKind) => goods[good]?.n ?? 0

// ── What a shop takes ──

/** What everyone has again with each life is worth nothing. */
const NOT_TAKEN: ReadonlySet<GearKind> = new Set<GearKind>(['knife'])
export const takesIn = (kind: ShopKind, good: GearKind) => !NOT_TAKEN.has(good) && worthOf(good) > 0 && (TRADE[kind].takes ?? TRADE[kind].sells)(good)
/** Food soon to go bad is still worth so much of its price. */
const OLD_FOOD_K = 0.5
/** What a shop gives for `n` of a stack: less for what is worn or old, nothing for what is spoiled; and never more for one than all the coins it may have, or than it is to be had for. */
export function offerFor(shop: Shop, s: Stack, n: number, now: number): number {
  if (!takesIn(shop.kind, s.kind) || isSpoiled(s, now)) return 0
  const gear = gearIn(s)
  const fresh = gear.is === 'food' && s.until !== undefined ? Math.min(1, (s.until - now) / (gear.roomDays * DAY_MS)) : 1
  const whole = (gear.is === 'weapon' || gear.is === 'gun') && s.left !== undefined && Number.isFinite(gear.hits) ? Math.min(1, s.left / gear.hits) : 1
  const each = worthOf(s.kind) * PRICE_TIMES[s.q ?? 0] * (valueOf('shop/buyRate', shop.id) ?? 0) * whole * (OLD_FOOD_K + (1 - OLD_FOOD_K) * fresh)
  return Math.floor(Math.min(valueOf('shop/cash', shop.id) ?? 0, cheapest(s.kind, s.q), each) * n)
}

/** The most of one thing bought at once. */
export const BUY_MAX = 50
/** What is asked at a shelf (the act `shop`): nothing, to see what is there; or to buy so many of a thing (or boxes of it), as good, and at such a price each, as it was seen to be. */
export type ShopAsk = { kind?: GearKind; n?: number; q?: Quality; price?: number }
/** Or to sell so many of what is in a place of the pack (`sells`), which is that thing. */
export type SaleAsk = { sells: number; kind: GearKind; n: number }
/** What a shelf shows; and what was just bought there, if that was what was asked. */
export type ShopShows = { shop: string; stock: Stock; bought?: { kind: GearKind; n: number }; /** Or whether something was just sold to it. */ isSale?: boolean }
