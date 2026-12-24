// The few shops still open: where they are, what each sells, at what price, and how much of it is there. What is on
// the shelves is the same for everyone. A truck comes every so often; it brings of each thing some, or none, and what
// is sold is gone until the next. The page and the server go by the same.

import { DAY_MS, GEAR_KINDS, gearIn, gearOf, isGraded, isSpoiled, type GearKind, type Stack } from './gear'
import { hash } from './land'
import { PRICE_TIMES, rollQuality, type Quality } from './quality'

export const SHOP_KINDS = ['relief', 'station', 'guns'] as const
export type ShopKind = (typeof SHOP_KINDS)[number]
/** The shelves a shop's goods stand on. */
export const SHELVES = ['fresh', 'food', 'drink', 'medicine', 'gun', 'ammo', 'weapon', 'clothing', 'material'] as const
export type Shelf = (typeof SHELVES)[number]
export const SHELF_NAMES: Record<Shelf, string> = { fresh: '生鲜', food: '食品', drink: '饮料', medicine: '药品', gun: '枪械', ammo: '弹药', weapon: '武器', clothing: '服装', material: '材料' }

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

/** What each costs in coins, at the aid station. (What brings them in: errands.ts, and what is sold here.) What has no price is not sold. */
export const PRICES: Partial<Record<GearKind, number>> = {
  water: 6, soda: 7, sportsDrink: 14, orangeJuice: 14, coldBrew: 16,
  energyBar: 8, chips: 6, cookies: 9, chocolate: 10, jerky: 14, bread: 12, sandwich: 20, cereal: 14, peanutButter: 20, cannedBeans: 18, soupCan: 20, tunaCan: 18, rice: 10, pasta: 9,
  apple: 6, banana: 6, orange: 7, lettuce: 5, tomato: 5, potato: 4, onion: 4,
  milk: 14, cheese: 18, eggs: 4, hotDogs: 18, duckNeck: 16, bacon: 18, groundBeef: 18, chicken: 18, steak: 30, salmon: 32, frozenPizza: 22,
  bandage: 14, painkiller: 24, splint: 26, antibiotics: 60, firstAidKit: 85,
  knife: 18, kitchenKnife: 30, fryingPan: 45, wrench: 65, baton: 75, bat: 90, golfClub: 80, crowbar: 110, shovel: 120, machete: 190, fireAxe: 280, sledgehammer: 340, katana: 520,
  cap: 15, beanie: 18, bikeHelmet: 60, motorHelmet: 170, tee: 15, hoodie: 45, denimJacket: 90, leatherJacket: 220, stabVest: 320, jeans: 50, joggers: 45, workPants: 95, sneakers: 110, hikingBoots: 130, workBoots: 120, daypack: 90, hikingPack: 260,
  // (A gun is what the real one is in a shop there, in dollars, at the end of 2026; and no shop asks more or less for it.)
  rimfireRifle: 360, pistol: 600, revolver: 850, shotgun: 530, huntingRifle: 1170, t3x: 800, ar15: 1130, ak47: 1270, ddm4: 2010, mcx: 2500, mp5: 3000,
  p320: 650, p365: 550, pdp: 700, staccato: 2500, glock18: 20000, vector: 1600, sr25: 6500, m14: 1900, svd: 8500, axmc: 8200, m82: 9500,
  rimfireRounds: 14, pistolRounds: 16, magnumRounds: 26, shells: 18, rifleRounds: 24, carbineRounds: 20, shortRifleRounds: 22, blackoutRounds: 34, heavyPistolRounds: 24, longRifleRounds: 26, sniperRounds: 60, heavyRounds: 75,
}

/** What is sold by the box: how many in one, at its one price. */
const BOX: Partial<Record<GearKind, number>> = { rimfireRounds: 25, pistolRounds: 10, magnumRounds: 10, shells: 5, rifleRounds: 5, carbineRounds: 20, shortRifleRounds: 20, blackoutRounds: 20, heavyPistolRounds: 10, longRifleRounds: 5, sniperRounds: 5, heavyRounds: 5 }
export const boxOf = (kind: GearKind) => BOX[kind] ?? 1
/** What one of a thing is worth, new and plain; 0: no shop knows it. */
export const worthOf = (kind: GearKind) => (PRICES[kind] ?? 0) / boxOf(kind)

/** What each kind of shop sells, how many times that price it asks, and how many times as much of each it has; and what it takes, where that is more than it sells: `cash`, so many coins it has for that from one truck to the next, for everyone together; `gives`, such a share of what a thing is worth. */
const TRADE: Record<ShopKind, { dear: number; plenty: number; sells: (kind: GearKind) => boolean; takes?: (kind: GearKind) => boolean; cash: number; gives: number }> = {
  // (All one lives on, nothing to fight with; but it takes whatever there is.)
  relief: { dear: 1, plenty: 1, sells: (k) => ['food', 'medicine', 'clothing'].includes(gearOf(k).is) && k !== 'stabVest', takes: () => true, cash: 90, gives: 0.2 },
  station: { dear: 1.4, plenty: 0.5, cash: 45, gives: 0.25, sells: (k) => ['drink', 'food'].includes(shelfOf(k)) && !['rice', 'pasta', 'cereal'].includes(k) || ['banana', 'apple', 'hotDogs', 'milk', 'bandage', 'painkiller', 'cap'].includes(k) },
  guns: { dear: 0.85, plenty: 1.5, cash: 160, gives: 0.3, sells: (k) => ['gun', 'ammo'].includes(shelfOf(k)) || (shelfOf(k) === 'weapon' && !['fryingPan', 'golfClub', 'wrench', 'kitchenKnife'].includes(k)) || k === 'stabVest' },
}

export const goodsOf = (kind: ShopKind): GearKind[] => GEAR_KINDS.filter((k) => PRICES[k] !== undefined && TRADE[kind].sells(k))
export const priceAt = (kind: ShopKind, good: GearKind, q: Quality = 0) => Math.max(1, Math.round((PRICES[good] ?? 0) * (gearOf(good).is === 'gun' ? 1 : TRADE[kind].dear) * PRICE_TIMES[q]))

/** From one truck to the next. */
export const TRUCK_EVERY_MS = 30 * 60_000
/** How often a truck brings none of a thing: of what is cheap, and of what is dear. */
const LACK = [0.12, 0.45] as const
const DEAR = 200
/** And of what costs more than that much. */
const RARE_LACK = 0.75
const RARE = 1200
const RAREST_LACK = 0.92
const RAREST = 5000
/** A thing there is all but none of anywhere: how often a truck brings none. */
export const LACKS: Partial<Record<GearKind, number>> = { glock18: 0.985 }
/** What one lot of a thing is worth, about (coins): of what is dear there are few. */
const LOT_WORTH = 420
const LOT_MAX = 40
/** A shop has little that is better than plain. */
const SHOP_LUCK = 0.75

/** What has been sold since a truck came (`truck`: which, counted from the epoch); and how many coins the shop has given out for what it took. */
export type Sold = { truck: number; n: Partial<Record<GearKind, number>>; paid?: number }
export const truckOf = (now: number) => Math.floor(now / TRUCK_EVERY_MS)
export const nextTruckAt = (now: number) => (truckOf(now) + 1) * TRUCK_EVERY_MS
export const soldNow = (sold: Sold | undefined, now: number): Sold => (sold?.truck === truckOf(now) ? sold : { truck: truckOf(now), n: {} })

const lotOf = (shop: Shop, good: GearKind) => [...`${shop.id}/${good}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
/** How good all are of a thing that a truck brought a shop. */
export const qualityOf = (shop: Shop, good: GearKind, truck: number): Quality => (isGraded(good) ? rollQuality(SHOP_LUCK, () => hash(lotOf(shop, good) + 2, truck)) : 0)
/** How often a truck brings none of a thing. */
export function lackOf(good: GearKind) {
  const price = PRICES[good] ?? 0
  return LACKS[good] ?? (price > RAREST ? RAREST_LACK : price > RARE ? RARE_LACK : LACK[0] + (LACK[1] - LACK[0]) * Math.min(1, price / DEAR))
}
/** How many of a thing a truck brought a shop. */
export function broughtTo(shop: Shop, good: GearKind, truck: number) {
  const price = PRICES[good]
  if (price === undefined || !TRADE[shop.kind].sells(good)) return 0
  const lot = lotOf(shop, good)
  if (hash(lot, truck) < lackOf(good)) return 0
  const most = Math.min(LOT_MAX, (LOT_WORTH / price / PRICE_TIMES[qualityOf(shop, good, truck)]) * TRADE[shop.kind].plenty)
  return Math.max(1, Math.round(most * (0.4 + 0.6 * hash(lot + 1, truck))))
}
export const leftAt = (shop: Shop, good: GearKind, sold: Sold) => Math.max(0, broughtTo(shop, good, sold.truck) - (sold.n[good] ?? 0))

// ── What a shop takes ──

/** What everyone has again with each life is worth nothing. */
const NOT_TAKEN: ReadonlySet<GearKind> = new Set<GearKind>(['knife'])
export const takesIn = (kind: ShopKind, good: GearKind) => !NOT_TAKEN.has(good) && worthOf(good) > 0 && (TRADE[kind].takes ?? TRADE[kind].sells)(good)
/** So many coins a shop still has for it. */
export const cashLeft = (shop: Shop, sold: Sold) => Math.max(0, TRADE[shop.kind].cash - (sold.paid ?? 0))
/** Food soon to go bad is still worth so much of its price. */
const OLD_FOOD_K = 0.5
/** What a shop gives for `n` of a stack: less for what is worn or old, nothing for what is spoiled; and never more for one than all the coins it may have. */
export function offerFor(kind: ShopKind, s: Stack, n: number, now: number): number {
  if (!takesIn(kind, s.kind) || isSpoiled(s, now)) return 0
  const gear = gearIn(s)
  const fresh = gear.is === 'food' && s.until !== undefined ? Math.min(1, (s.until - now) / (gear.roomDays * DAY_MS)) : 1
  const whole = (gear.is === 'weapon' || gear.is === 'gun') && s.left !== undefined && Number.isFinite(gear.hits) ? Math.min(1, s.left / gear.hits) : 1
  const each = worthOf(s.kind) * PRICE_TIMES[s.q ?? 0] * TRADE[kind].gives * whole * (OLD_FOOD_K + (1 - OLD_FOOD_K) * fresh)
  return Math.floor(Math.min(TRADE[kind].cash, each) * n)
}

/** The most of one thing bought at once. */
export const BUY_MAX = 50
/** What is asked at a shelf (the act `shop`): nothing, to see what is there; or to buy so many of a thing (or boxes of it), as good as it was seen to be. */
export type ShopAsk = { kind?: GearKind; n?: number; q?: Quality }
/** Or to sell so many of what is in a place of the pack (`sells`), which is that thing. */
export type SaleAsk = { sells: number; kind: GearKind; n: number }
/** What a shelf shows; and what was just bought there, if that was what was asked. */
export type ShopShows = { shop: string; sold: Sold; bought?: { kind: GearKind; n: number }; /** Or whether something was just sold to it. */ isSale?: boolean }
