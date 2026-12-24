// What may be set of Weat's economy (economy.ts): each thing's price, what each shop sells and its terms, what is paid and what is charged, within what bounds. For
// the server, which takes nothing else (worker/weatEconomy.ts), and the admin page's form (components/WeatAdminEconomy.tsx).

import { EVERYWHERE, type EconomyItem, type Fee, FEES, type Pay, PAYS, sellsOf, type Term, TERMS } from './economy'
import { GEAR_KINDS, type GearKind } from './gear'
import { SHOPS } from './shops'

/** `isShare`: kept as a share of 1, and told in hundredths. `isSwitch`: 1, or 0 (as good as none). `mayOwn`: whose shop it is may set it too. */
export type EconomyField = { name?: string; unit: string; min: number; max: number; isWhole?: boolean; isShare?: boolean; isSwitch?: boolean; mayOwn?: boolean }

const PRICE: EconomyField = { unit: '金币', min: 0.01, max: 1_000_000, mayOwn: true }
const SWITCH: EconomyField = { unit: '', min: 0, max: 1, isWhole: true, isSwitch: true }
const coins = (name: string, most = 1_000_000): EconomyField => ({ name, unit: '金币', min: 0, max: most, isWhole: true })
const perMetre = (name: string): EconomyField => ({ name, unit: '金币／米', min: 0, max: 10 })
const FIELDS: Record<Term | Pay | Fee, EconomyField> = {
  'shop/priceRate': { name: '售价系数', unit: '倍', min: 0.01, max: 100, mayOwn: true },
  'shop/stockRate': { name: '进货系数', unit: '倍', min: 0, max: 100 },
  'shop/cash': coins('每次补货的收购资金'),
  'shop/buyRate': { name: '收购价比例', unit: '%', min: 0, max: 1, isShare: true, mayOwn: true },
  'shop/takesAll': { ...SWITCH, name: '收购所有物品' },
  'pay/gather': { name: '收集：物品价格的比例', unit: '%', min: 0, max: 1, isShare: true },
  'pay/kill': coins('清剿：每只丧尸', 1000),
  'pay/scout': coins('侦察：基本报酬', 1000),
  'pay/scoutMetre': perMetre('侦察：路程'),
  'pay/carry': coins('运送：基本报酬', 1000),
  'pay/carryMetre': perMetre('运送：路程'),
  'pay/level': { name: '目的地丧尸每级加成', unit: '%', min: 0, max: 10, isShare: true },
  'pay/crate': coins('搬运：每箱', 1000),
  'fee/bleeding': coins('治疗出血'),
  'fee/poison': coins('治疗中毒'),
  'fee/infection': coins('治疗感染'),
  'fee/fracture': coins('治疗骨折'),
  'fee/trauma': coins('治疗创伤'),
  'fee/virus': coins('治疗丧尸病毒'),
  'fee/health': coins('恢复 1 点血量'),
  'fee/surgery': coins('性别重置手术'),
  'fee/point': coins('重置 1 点属性'),
}

/** Everywhere there is something to set, and what there. (What no shop sells has its price too: so much is it worth to one that takes it.) */
export const ECONOMY_PLACES = [EVERYWHERE, ...SHOPS.map((s) => s.id)]
export const itemsAt = (place: string): EconomyItem[] => (place === EVERYWHERE ? [...PAYS, ...FEES, ...GEAR_KINDS] : [...TERMS, ...GEAR_KINDS.map(sellsOf), ...GEAR_KINDS])
/** What is sold or not, if it is about that. */
export const soldIn = (item: EconomyItem) => (item.startsWith('sells/') ? (item.slice('sells/'.length) as GearKind) : null)
export const isPrice = (item: EconomyItem): item is GearKind => !Object.hasOwn(FIELDS, item) && !soldIn(item)
export const fieldOf = (item: EconomyItem): EconomyField => (isPrice(item) ? PRICE : soldIn(item) ? SWITCH : FIELDS[item as Term | Pay | Fee])

/** Whether it may be so: a price may also not be set, that of a shop's own then as it is everywhere, and that everywhere so that it is not sold. */
export function isEconomyValue(place: unknown, item: unknown, value: unknown): boolean {
  if (typeof place !== 'string' || !ECONOMY_PLACES.includes(place) || !(itemsAt(place) as unknown[]).includes(item)) return false
  if (value === null) return isPrice(item as EconomyItem)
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
