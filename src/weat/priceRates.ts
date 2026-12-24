// What the crisis has made of prices: everything costs so many times what it did, by what became of those who made it.
// A price as it is kept (economy.ts), everywhere or a shop's own, is what it was before; what is asked and given for a
// thing is that, times the rate of its class and the one for all (shops.ts). The rates are in the database too.

import { type Rate, rateOf } from './economy'
import { type GearKind, gearOf, isSupply } from './gear'

export type PriceClass = Exclude<Rate, 'rate/all' | 'rate/income'>

const CLASSES: Partial<Record<PriceClass, readonly GearKind[]>> = {
  'rate/water': ['water'],
  'rate/staples': ['bread', 'sandwich', 'rice', 'pasta', 'cannedBeans', 'soupCan', 'tunaCan'],
  'rate/produce': ['apple', 'banana', 'orange', 'lettuce', 'tomato', 'potato', 'onion'],
  'rate/cold': ['milk', 'cheese', 'eggs', 'groundBeef', 'steak', 'chicken', 'salmon', 'bacon', 'hotDogs', 'duckNeck', 'frozenPizza'],
  'rate/drugs': ['painkiller', 'antibiotics'],
  'rate/armor': ['bikeHelmet', 'motorHelmet', 'ballisticHelmet', 'stabVest', 'plateCarrier'],
  'rate/travel': ['sneakers', 'hikingBoots', 'workBoots', 'daypack', 'hikingPack'],
  'rate/sports': ['bat', 'golfClub'],
  'rate/electronics': ['stunBaton'],
}
/** And all else, by what it is. */
const OTHERS = { food: 'rate/processed', medicine: 'rate/firstAid', gun: 'rate/guns', ammo: 'rate/ammo', weapon: 'rate/tools', clothing: 'rate/clothes', material: 'rate/tools' } as const
export function classOf(kind: GearKind): PriceClass {
  const gear = gearOf(kind)
  const named = (Object.keys(CLASSES) as PriceClass[]).find((c) => CLASSES[c]!.includes(kind))
  return named ?? (isSupply(gear) ? 'rate/electronics' : OTHERS[gear.is])
}
/** So many times its price a thing costs now. */
export const priceRateOf = (kind: GearKind) => rateOf(classOf(kind)) * rateOf('rate/all')
