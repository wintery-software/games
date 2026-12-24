// The numbers of Weat's economy: what things cost, what its shops sell and on what terms they trade, what errands and work pay, and what is
// charged for what is done for one. What each is by default is in economy.json; whatever is changed is kept in the
// database, one row each (migrations/0013), by one act for everyone who may (worker/weatEconomy.ts), while the game goes
// on, and taken away there once it is as by default again. The server and every page are told of each change, and go by
// the same.

import DEFAULTS from './economy.json'
import type { GearKind } from './gear'

/** Of one shop: how many times the price it asks (of all but guns), how many times as much of each thing a truck brings it, so many coins it has from one truck to the next for what it takes, what share it gives of what a thing is worth, whether (1) it takes whatever there is, or only what it sells, and whether (1) it trades at all for now. */
export const TERMS = ['shop/priceRate', 'shop/stockRate', 'shop/cash', 'shop/buyRate', 'shop/takesAll', 'shop/isOpen'] as const
export type Term = (typeof TERMS)[number]
/** What errands pay (errands.ts): goods brought, so much of what they are worth; each robot killed; a way there, and something taken there, so much and so much more for each metre; and all but goods so much more for each level of the robots there. And work (work.ts): each crate. */
export const PAYS = ['pay/gather', 'pay/kill', 'pay/scout', 'pay/scoutMetre', 'pay/carry', 'pay/carryMetre', 'pay/level', 'pay/crate'] as const
export type Pay = (typeof PAYS)[number]
/** What a doctor asks (medical.ts), for each effect they treat, for each point of health, and for the surgery; and what it takes to have a point back of those put on an attribute (attributes.ts). */
export const FEES = ['fee/bleeding', 'fee/hemorrhage', 'fee/poison', 'fee/infection', 'fee/fracture', 'fee/trauma', 'fee/nerveDamage', 'fee/health', 'fee/surgery', 'fee/point'] as const
export type Fee = (typeof FEES)[number]
/** What share of the most health one can have each effect takes until it is treated (stats.ts), and the most they take together. */
export const LOSSES = ['loss/hemorrhage', 'loss/fracture', 'loss/infection', 'loss/trauma', 'loss/poison', 'loss/nerveDamage', 'loss/most'] as const
export type Loss = (typeof LOSSES)[number]
/** What the alliance asks of everyone together (alliance.ts): how many points each stage of its goals takes, what an errand of it is worth, how many a player may add in a day and how many more with each stage of the network, and how much farther (m) each stage of the links has one heard who speaks near by. */
export const ALLIANCE = [
  'alliance/power/1', 'alliance/power/2', 'alliance/power/3', 'alliance/power/4', 'alliance/power/5',
  'alliance/comms/1', 'alliance/comms/2', 'alliance/comms/3', 'alliance/comms/4',
  'alliance/network/1', 'alliance/network/2', 'alliance/network/3', 'alliance/network/4',
  'alliance/training/1', 'alliance/training/2', 'alliance/training/3', 'alliance/training/4', 'alliance/training/5',
  'alliance/gather', 'alliance/clear', 'alliance/scout', 'alliance/dailyMost', 'alliance/chatMetres', 'alliance/networkMost',
] as const
export type AllianceItem = (typeof ALLIANCE)[number]
/** How dear the crisis has made things (priceRates.ts): so many times its price each class of them costs, and all of them besides; and so many times what is paid, and what shops have to pay with. */
export const RATES = [
  'rate/all', 'rate/income',
  'rate/electronics', 'rate/drugs', 'rate/cold', 'rate/armor', 'rate/processed', 'rate/ammo', 'rate/travel', 'rate/guns', 'rate/produce', 'rate/firstAid', 'rate/staples', 'rate/water', 'rate/tools', 'rate/clothes', 'rate/sports',
] as const
export type Rate = (typeof RATES)[number]
/** So much of the world is seen from the picture's foot to its head (m), from the nearest and from the farthest (zoom.ts). */
export const VIEW_ENDS = ['view/nearest', 'view/farthest'] as const
export type ViewEnd = (typeof VIEW_ENDS)[number]
/** Of one shop: when it is open, each day of the week, Sunday the first (hours.ts). */
export const HOURS = ['hours/0', 'hours/1', 'hours/2', 'hours/3', 'hours/4', 'hours/5', 'hours/6'] as const
export type Hour = (typeof HOURS)[number]
export const hourOf = (day: number): Hour => HOURS[day]
/** Of one shop: whether (1) it sells a thing. */
export type Sells = `sells/${GearKind}`
export const sellsOf = (kind: GearKind): Sells => `sells/${kind}`
/** A thing's kind: what it costs, by the box where it comes so. */
export type EconomyItem = GearKind | Sells | Term | Hour | Pay | Fee | Loss | Rate | AllianceItem | ViewEnd

/** What holds everywhere is of no place; of a shop, by its id (shops.ts), its terms, its hours, and the prices that are its own. */
export const EVERYWHERE = ''
export type EconomyRow = { place: string; item: string; value: number | null }
/** As it is kept. `isHeld`: set by a person. */
export type EconomyKept = EconomyRow & { isHeld: boolean }
/** `was`: what it was as the change was made up. */
export type EconomyChange = EconomyRow & { was: number | null }
export type Economy = Record<string, Record<string, number>>

export const ECONOMY_DEFAULTS: Economy = DEFAULTS
/** (Null: not set. A thing a shop is not said to sell, it does not.) */
export const economyDefault = (place: string, item: EconomyItem): number | null => ECONOMY_DEFAULTS[place]?.[item] ?? (item.startsWith('sells/') ? 0 : null)
/** What was changed, and all else by default. (Null: no longer set.) */
export function economyFrom(rows: readonly EconomyRow[]): Economy {
  const economy = structuredClone(ECONOMY_DEFAULTS)
  for (const { place, item, value } of rows) {
    if (value === null) delete economy[place]?.[item]
    else (economy[place] ??= {})[item] = value
  }
  return economy
}

let now = ECONOMY_DEFAULTS
export const setEconomy = (economy: Economy) => void (now = economy)
export const economyNow = () => now
/** What comes of `fn` were these numbers otherwise; after it they are as they were. (It may wait for nothing.) */
export function withEconomy<T>(others: Record<string, Partial<Record<EconomyItem, number>>>, fn: () => T): T {
  const was = now
  now = { ...was }
  for (const [place, items] of Object.entries(others)) now[place] = { ...was[place], ...items }
  try {
    return fn()
  } finally {
    now = was
  }
}
export const valueOf = (item: EconomyItem, place = EVERYWHERE): number | undefined => now[place]?.[item]
export const rateOf = (rate: Rate) => valueOf(rate) ?? 1
/** Those that are a share of something else, which has its own rate. */
const SHARES: readonly Pay[] = ['pay/gather', 'pay/level']
export const payOf = (pay: Pay) => (valueOf(pay) ?? 0) * (SHARES.includes(pay) ? 1 : rateOf('rate/income'))
export const feeOf = (fee: Fee) => valueOf(fee) ?? Infinity
/** (Of an effect that takes none, 0.) */
export const lossOf = (what: string) => valueOf(`loss/${what}` as Loss) ?? 0
