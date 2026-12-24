// What may be set of Weat's economy (economy.ts): each thing's price and the terms of each shop, within what bounds. For
// the server, which takes nothing else (worker/weatEconomy.ts), and the admin page's form (components/WeatAdminEconomy.tsx).

import { EVERYWHERE, type EconomyItem, type Term, TERMS } from './economy'
import { GEAR_KINDS } from './gear'
import { rangeOf, SHOPS, shopOf } from './shops'

/** `isShare`: kept as a share of 1, and told in hundredths. `mayOwn`: whose shop it is may set it too. */
export type EconomyField = { name?: string; unit: string; min: number; max: number; isWhole?: boolean; isShare?: boolean; mayOwn?: boolean }

const PRICE: EconomyField = { unit: '金币', min: 0.01, max: 1_000_000, mayOwn: true }
const TERM_FIELDS: Record<Term, EconomyField> = {
  'shop/priceRate': { name: '售价系数', unit: '倍', min: 0.01, max: 100, mayOwn: true },
  'shop/stockRate': { name: '进货系数', unit: '倍', min: 0, max: 100 },
  'shop/cash': { name: '每次补货的收购资金', unit: '金币', min: 0, max: 1_000_000, isWhole: true },
  'shop/buyRate': { name: '收购价比例', unit: '%', min: 0, max: 1, isShare: true, mayOwn: true },
}

/** Everywhere there is something to set, and what there. (What no shop sells has its price too: so much is it worth to one that takes it.) */
export const ECONOMY_PLACES = [EVERYWHERE, ...SHOPS.map((s) => s.id)]
export const itemsAt = (place: string): EconomyItem[] => (place === EVERYWHERE ? GEAR_KINDS : [...TERMS, ...rangeOf(shopOf(place)!.kind)])
export const isTerm = (item: EconomyItem): item is Term => Object.hasOwn(TERM_FIELDS, item)
export const fieldOf = (item: EconomyItem): EconomyField => (isTerm(item) ? TERM_FIELDS[item] : PRICE)

/** Whether it may be so: a price may also not be set, that of a shop's own then as it is everywhere, and that everywhere so that it is not sold. */
export function isEconomyValue(place: unknown, item: unknown, value: unknown): boolean {
  if (typeof place !== 'string' || !ECONOMY_PLACES.includes(place) || !(itemsAt(place) as unknown[]).includes(item)) return false
  if (value === null) return !isTerm(item as EconomyItem)
  const { min, max, isWhole } = fieldOf(item as EconomyItem)
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!isWhole || Number.isInteger(value))
}

/** A value as it is told and typed. */
export const economyTextOf = (item: EconomyItem, v: number) => `${+(fieldOf(item).isShare ? v * 100 : v).toFixed(4)}`
/** What was typed, as a value for that; null: nothing; undefined: it may not be that. */
export function economyValueFrom(place: string, item: EconomyItem, text: string): number | null | undefined {
  const typed = text.trim()
  const v = !typed ? null : /^\d*\.?\d+$/.test(typed) ? +(fieldOf(item).isShare ? +typed / 100 : +typed).toFixed(6) : NaN
  return isEconomyValue(place, item, v) ? v : undefined
}
