// The numbers of Weat's economy: what things cost, what its shops sell and on what terms they trade, what errands and work pay, and what is
// charged for what is done for one. They are of its world and not of its
// code: kept in the database, one row each (migrations/0013), and changed there alone, by one act for everyone who may
// (worker/weatEconomy.ts), while the game goes on. The server and every page are told of each change, and go by the same.
//
// (It reads nothing else of the game: the tests set it before any of that is there.)

import type { GearKind } from './gear'

/** Of one shop: how many times the price it asks (of all but guns), how many times as much of each thing a truck brings it, so many coins it has from one truck to the next for what it takes, what share it gives of what a thing is worth, and whether (1) it takes whatever there is, or only what it sells. */
export const TERMS = ['shop/priceRate', 'shop/stockRate', 'shop/cash', 'shop/buyRate', 'shop/takesAll'] as const
export type Term = (typeof TERMS)[number]
/** What errands pay (errands.ts): goods brought, so much of what they are worth; each zombie killed; a way there, and something taken there, so much and so much more for each metre; and all but goods so much more for each level of the zombies there. And work (work.ts): each crate. */
export const PAYS = ['pay/gather', 'pay/kill', 'pay/scout', 'pay/scoutMetre', 'pay/carry', 'pay/carryMetre', 'pay/level', 'pay/crate'] as const
export type Pay = (typeof PAYS)[number]
/** What a doctor asks (medical.ts), for each effect they treat, for each point of health, and for the surgery; and what it takes to have a point back of those put on an attribute (attributes.ts). */
export const FEES = ['fee/bleeding', 'fee/poison', 'fee/infection', 'fee/fracture', 'fee/trauma', 'fee/virus', 'fee/health', 'fee/surgery', 'fee/point'] as const
export type Fee = (typeof FEES)[number]
/** Of one shop: whether (1) it sells a thing. */
export type Sells = `sells/${GearKind}`
export const sellsOf = (kind: GearKind): Sells => `sells/${kind}`
/** A thing's kind: what it costs, by the box where it comes so. */
export type EconomyItem = GearKind | Sells | Term | Pay | Fee

/** What holds everywhere is of no place; of a shop, by its id (shops.ts), its terms, and the prices that are its own. */
export const EVERYWHERE = ''
export type EconomyRow = { place: string; item: string; value: number | null }
/** As it is kept. `isHeld`: set by a person. */
export type EconomyKept = EconomyRow & { isHeld: boolean }
/** `was`: what it was as the change was made up. */
export type EconomyChange = EconomyRow & { was: number | null }
export type Economy = Record<string, Record<string, number>>

/** (Null: no longer set.) */
export function economyFrom(rows: readonly EconomyRow[]): Economy {
  const economy: Economy = {}
  for (const { place, item, value } of rows) if (value !== null) (economy[place] ??= {})[item] = value
  return economy
}

let now: Economy = {}
export const setEconomy = (economy: Economy) => void (now = economy)
export const valueOf = (item: EconomyItem, place = EVERYWHERE): number | undefined => now[place]?.[item]
/** (Not told of yet, nothing is paid, and nothing can be paid for.) */
export const payOf = (pay: Pay) => valueOf(pay) ?? 0
export const feeOf = (fee: Fee) => valueOf(fee) ?? Infinity
