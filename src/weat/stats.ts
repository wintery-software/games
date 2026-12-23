// What a survivor's numbers come to, each put together in one place from all it comes of: what they wear, carry, have in
// hand and are under. The world goes by these, and their own screen (components/WeatPlayer.tsx) tells them, with what
// each is made of.

import { carryOf, CLOTHES, coverOf, guardOf, paceOf, WEAR_PLACES, type Clothing, type Worn } from './clothes'
import { EFFECT_KINDS, effectOf, type EffectKind, powerOf, restOf, type Effects, type Powers } from './effectKinds'
import { kgOf, LIGHT_KG, paceWith, type Pack } from './gear'

export type Self = { pack: Pack; worn: Worn; effects: Effects; /** How strong some of the effects are. */ powers?: Powers }
type Under = Pick<Self, 'effects' | 'powers'>
/** One thing a number is made of, and what it does to it: kilograms, or a share more or less. */
export type Part = readonly [name: string, by: number]
/** A number, and what makes it other than it is of itself. */
export type Stat = { value: number; parts: Part[] }

const partsOf = (worn: Worn, what: 'guard' | 'cover' | 'pace' | 'carryKg'): Part[] =>
  WEAR_PLACES.flatMap((place) => {
    const c: Clothing | undefined = worn[place] && CLOTHES[worn[place]]
    return c?.[what] ? [[c.name, c[what]] as const] : []
  })

/** An effect that is more or less strong, as a part of a number: so many times it as it is told. */
const powerPart = (self: Under, k: EffectKind, sign = 1): Part[] => (powerOf(self, k) ? [[effectOf(k).name, powerOf(self, k) * sign]] : [])

/** So much is carried (kg). */
export const loadOf = ({ pack }: Pick<Self, 'pack'>) => kgOf(pack)
/** So much is carried with ease (kg): with more, one goes slower. */
export const loadMost = (self: Under & Pick<Self, 'worn'>): Stat => ({ value: LIGHT_KG + carryMore(self), parts: [...partsOf(self.worn, 'carryKg'), ...powerPart(self, 'hearty')] })
const carryMore = (self: Under & Pick<Self, 'worn'>) => carryOf(self.worn) + powerOf(self, 'hearty')
const loadPace = (self: Self) => paceWith(kgOf(self.pack), carryMore(self))
/** How many times as fast as of oneself one goes. */
export function pace(self: Self): Stat {
  const slowed = loadPace(self)
  return { value: slowed * paceOf(self.worn), parts: [...(slowed < 1 ? [['负重', slowed - 1] as const] : []), ...partsOf(self.worn, 'pace')] }
}
/** The share of a blow, and of the wounds one would leave, that what is worn, and what one is under, keeps off. */
export const guard = (self: Under & Pick<Self, 'worn'>): Stat => ({ value: 1 - (1 - guardOf(self.worn)) * (1 - powerOf(self, 'tough')), parts: [...partsOf(self.worn, 'guard'), ...powerPart(self, 'tough')] })
export const cover = ({ worn }: Pick<Self, 'worn'>): Stat => ({ value: coverOf(worn), parts: partsOf(worn, 'cover') })
/** How many times as hard as of oneself one strikes and shoots; and how many times as much stamina it all takes. */
export const might = (self: Under): Stat => ({ value: 1 + powerOf(self, 'strong'), parts: powerPart(self, 'strong') })
export const effort = (self: Under): Stat => ({ value: 1 - powerOf(self, 'tireless'), parts: powerPart(self, 'tireless', -1) })
/** How many times as fast as of itself stamina comes back; `here`: in the room one is in. */
export const rest = ({ effects }: Pick<Self, 'effects'>, here = 1): Stat => ({
  value: restOf(effects) * here,
  parts: [...EFFECT_KINDS.flatMap((k) => (k in effects && effectOf(k).rest ? [[effectOf(k).name, effectOf(k).rest! - 1] as const] : [])), ...(here === 1 ? [] : [['室内休息', here - 1] as const])],
})
