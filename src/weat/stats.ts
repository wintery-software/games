// What a survivor's numbers come to, each put together in one place from all it comes of: what they wear, carry, have in
// hand and are under. The world goes by these, and their own screen (components/WeatPlayer.tsx) tells them, with what
// each is made of.

import { carryOf, CLOTHES, coverOf, guardOf, paceOf, WEAR_PLACES, type Clothing, type Worn } from './clothes'
import { EFFECT_KINDS, effectOf, restOf, type Effects } from './effectKinds'
import { kgOf, LIGHT_KG, paceWith, type Pack } from './gear'

export type Self = { pack: Pack; worn: Worn; effects: Effects }
/** One thing a number is made of, and what it does to it: kilograms, or a share more or less. */
export type Part = readonly [name: string, by: number]
/** A number, and what makes it other than it is of itself. */
export type Stat = { value: number; parts: Part[] }

const partsOf = (worn: Worn, what: 'guard' | 'cover' | 'pace' | 'carryKg'): Part[] =>
  WEAR_PLACES.flatMap((place) => {
    const c: Clothing | undefined = worn[place] && CLOTHES[worn[place]]
    return c?.[what] ? [[c.name, c[what]] as const] : []
  })

/** So much is carried (kg). */
export const loadOf = ({ pack }: Pick<Self, 'pack'>) => kgOf(pack)
/** So much is carried with ease (kg): with more, one goes slower. */
export const loadMost = ({ worn }: Pick<Self, 'worn'>): Stat => ({ value: LIGHT_KG + carryOf(worn), parts: partsOf(worn, 'carryKg') })
const loadPace = ({ pack, worn }: Pick<Self, 'pack' | 'worn'>) => paceWith(kgOf(pack), carryOf(worn))
/** How many times as fast as of oneself one goes. */
export function pace(self: Pick<Self, 'pack' | 'worn'>): Stat {
  const slowed = loadPace(self)
  return { value: slowed * paceOf(self.worn), parts: [...(slowed < 1 ? [['负重', slowed - 1] as const] : []), ...partsOf(self.worn, 'pace')] }
}
/** The share of a blow, and of the wounds one would leave, that what is worn keeps off. */
export const guard = ({ worn }: Pick<Self, 'worn'>): Stat => ({ value: guardOf(worn), parts: partsOf(worn, 'guard') })
export const cover = ({ worn }: Pick<Self, 'worn'>): Stat => ({ value: coverOf(worn), parts: partsOf(worn, 'cover') })
/** How many times as fast as of itself stamina comes back; `here`: in the room one is in. */
export const rest = ({ effects }: Pick<Self, 'effects'>, here = 1): Stat => ({
  value: restOf(effects) * here,
  parts: [...EFFECT_KINDS.flatMap((k) => (k in effects && effectOf(k).rest ? [[effectOf(k).name, effectOf(k).rest! - 1] as const] : [])), ...(here === 1 ? [] : [['室内休息', here - 1] as const])],
})
