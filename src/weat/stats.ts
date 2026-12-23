// What a survivor's numbers come to, each put together in one place from all it comes of: what they wear, carry, have in
// hand and are under, and the points they have on their attributes. The world goes by these, and their own screen
// (components/WeatPlayer.tsx) tells them, with what each is made of.
//
// What makes a number more is added up and applied once; what makes it less is applied one after another.

import { ATTRIBUTE_KINDS, ATTRIBUTES, gainOf, type Gains, type Points } from './attributes'
import { carryOf, CLOTHES, coverOf, guardOf, paceOf, WEAR_PLACES, type Clothing, type Worn } from './clothes'
import { HEALTH_MAX } from './day'
import { EFFECT_KINDS, effectOf, type EffectKind, powerOf, type Effects, type Powers } from './effectKinds'
import { HEAVY_KG, kgOf, LIGHT_KG, paceWith, TIRED_K, TIRED_TIMES, type Pack } from './gear'

export type Self = { pack: Pack; /** All that is carried (kg), where the whole pack is not told: a mate's (net.ts). */ kg?: number; worn: Worn; effects: Effects; /** How strong some of the effects are. */ powers?: Powers; points?: Points }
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
const pointsOn = (points: Points | undefined, what: keyof Gains): Part[] =>
  ATTRIBUTE_KINDS.flatMap((k) => {
    const by = gainOf({ [k]: points?.[k] ?? 0 }, what)
    return by ? [[ATTRIBUTES[k].name, by] as const] : []
  })
type Pointed = Pick<Self, 'points'>
/** So many times as much as of itself, for the points alone. */
const times = (points: Points | undefined, what: keyof Gains): Stat => ({ value: 1 + gainOf(points, what), parts: pointsOn(points, what) })

/** The most health there can be. */
export const healthMost = ({ points }: Pointed): Stat => ({ value: HEALTH_MAX + gainOf(points, 'health'), parts: pointsOn(points, 'health') })

/** An effect that is more or less strong, as a part of a number: so many times it as it is told. */
const powerPart = (self: Under, k: EffectKind, sign = 1): Part[] => (powerOf(self, k) ? [[effectOf(k).name, powerOf(self, k) * sign]] : [])

/** So much is carried (kg). */
export const loadOf = ({ pack, kg }: Pick<Self, 'pack' | 'kg'>) => kg ?? kgOf(pack)
type Eased = Under & Pick<Self, 'worn' | 'points'>
const easeOf = (self: Eased) => carryOf(self.worn) + gainOf(self.points, 'load') + powerOf(self, 'hearty')
/** So much is carried with ease (kg): with more, one goes slower. */
export const loadMost = (self: Eased): Stat => ({ value: LIGHT_KG + easeOf(self), parts: [...pointsOn(self.points, 'load'), ...partsOf(self.worn, 'carryKg'), ...powerPart(self, 'hearty')] })
/** How far what one carries is past what goes with ease: 0, not at all (to the 0.1 kg it is told in); 1, as far as it slows one. */
export const overload = (self: Eased & Pick<Self, 'pack' | 'kg'>) => {
  const over = +loadOf(self).toFixed(1) - loadMost(self).value
  return over < 0.05 ? 0 : Math.min(1, over / (HEAVY_KG - LIGHT_KG))
}
/** How many times as fast as of oneself one goes. */
export function pace(self: Eased & Pick<Self, 'pack' | 'kg'>): Stat {
  const slowed = paceWith(loadOf(self), easeOf(self))
  return { value: slowed * (paceOf(self.worn) + gainOf(self.points, 'pace')), parts: [...(slowed < 1 ? [['负重', slowed - 1] as const] : []), ...pointsOn(self.points, 'pace'), ...partsOf(self.worn, 'pace')] }
}
/** The share of a blow, and of the wounds one would leave, that what is worn, and what one is under, keeps off. */
export const guard = (self: Under & Pick<Self, 'worn'>): Stat => ({ value: 1 - (1 - guardOf(self.worn)) * (1 - powerOf(self, 'tough')), parts: [...partsOf(self.worn, 'guard'), ...powerPart(self, 'tough')] })
export const cover = ({ worn }: Pick<Self, 'worn'>): Stat => ({ value: coverOf(worn), parts: partsOf(worn, 'cover') })
/** How many times as hard as of oneself one strikes and shoots, for what one is under; and how many times as much stamina it all takes. */
export const might = (self: Under): Stat => ({ value: 1 + powerOf(self, 'strong'), parts: powerPart(self, 'strong') })
export const effort = (self: Under): Stat => ({ value: 1 - powerOf(self, 'tireless'), parts: powerPart(self, 'tireless', -1) })
/** How many times as fast as of itself stamina comes back; `here`: in the room one is in. */
export function rest({ effects, points }: Pick<Self, 'effects' | 'points'>, here = 1): Stat {
  const under = EFFECT_KINDS.flatMap((k): Part[] => (k in effects && effectOf(k).rest ? [[effectOf(k).name, effectOf(k).rest! - 1]] : []))
  const more = under.reduce((v, [, by]) => v + Math.max(0, by), 1 + gainOf(points, 'rest'))
  return {
    value: under.reduce((v, [, by]) => v * (1 + Math.min(0, by)), more) * here,
    parts: [...pointsOn(points, 'rest'), ...under, ...(here === 1 ? [] : [['室内休息', here - 1] as const])],
  }
}

const TIRED = '体力耗尽'
/** So many times a weapon's harm a blow does, and so many times as often one strikes; `isTired`: run out of stamina. */
export function melee(self: Under & Pointed, isTired: boolean): Stat {
  const value = might(self).value + gainOf(self.points, 'melee')
  const parts = [...pointsOn(self.points, 'melee'), ...might(self).parts]
  return isTired ? { value: value * TIRED_K, parts: [...parts, [TIRED, TIRED_K - 1]] } : { value, parts }
}
export function swinging({ points }: Pointed, isTired: boolean): Stat {
  const { value, parts } = times(points, 'swing')
  return isTired ? { value: value / TIRED_TIMES, parts: [...parts, [TIRED, 1 / TIRED_TIMES - 1]] } : { value, parts }
}
/** So many times as far as a gun's own a shot strays, and as long it takes to fill. */
export const straying = ({ points }: Pointed) => times(points, 'stray')
export const reloading = ({ points }: Pointed) => times(points, 'reload')
