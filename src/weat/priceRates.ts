// What the crisis has made of prices: everything costs so many times what it did, by what became of those who made it.
// A price as it is kept (economy.ts), everywhere or a shop's own, is what it was before; what is asked and given for a
// thing is that, times the rate of its class and the one for all (shops.ts). The rates are in the database too.

import { type Rate, rateOf } from './economy'
import { type Gear, type GearKind, gearOf, isSupply } from './gear'
import DATA from './priceClasses.json'

export type PriceClass = Exclude<Rate, 'rate/all' | 'rate/income'>

/** Of those a class is made of by name (priceClasses.json): which; and all else, by what it is. */
const CLASSES = DATA.things as Partial<Record<PriceClass, readonly GearKind[]>>
const OTHERS = DATA.others as Record<Gear['is'], PriceClass>
export function classOf(kind: GearKind): PriceClass {
  const gear = gearOf(kind)
  const named = (Object.keys(CLASSES) as PriceClass[]).find((c) => CLASSES[c]!.includes(kind))
  return named ?? (isSupply(gear) ? 'rate/electronics' : OTHERS[gear.is])
}
/** So many times its price a thing costs now. */
export const priceRateOf = (kind: GearKind) => rateOf(classOf(kind)) * rateOf('rate/all')
