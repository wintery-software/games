// What a survivor wears: one thing in each place, each with its own numbers. It is bought, found and carried as any
// other gear (gear.ts), and what is worn weighs nothing on one's pace. The page and the server go by the same.

import type { GearKind } from './gear'
import { type KindOf, presetFor } from './numbers'

export const WEAR_PLACES = ['head', 'body', 'vest', 'legs', 'feet', 'back'] as const
export type WearPlace = (typeof WEAR_PLACES)[number]

/**
 * `guard`: the share of a robot's blow it takes off; `cover`: the share of the wounds one would leave that it keeps
 * off; `pace`: so much faster (a share) one goes in it; `carryKg`: so much more is carried with ease. `tone` and
 * `trim`: its colours, on whoever wears it. `lasts`: armour stands blows of so much harm in all, before what it takes
 * off, and is then broken; none: it never wears out.
 */
export type Clothing = { is: 'clothing'; kg: number; place: WearPlace; guard: number; cover: number; pace: number; carryKg: number; tone: string; trim: string; lasts?: number }

const wear = (kind: KindOf<'clothes'>, place: WearPlace, tone: string, trim: string): Clothing => ({ is: 'clothing', place, tone, trim, kg: 0, guard: 0, cover: 0, pace: 0, carryKg: 0, ...presetFor('clothes', kind) })

export const CLOTHES = {
  cap: wear('cap', 'head', '#2f4d78', '#e9e6de'),
  beanie: wear('beanie', 'head', '#7a3b3b', '#a65a50'),
  bikeHelmet: wear('bikeHelmet', 'head', '#d9d4c7', '#26282b'),
  motorHelmet: wear('motorHelmet', 'head', '#26292d', '#7b868f'),
  ballisticHelmet: wear('ballisticHelmet', 'head', '#8c7a55', '#17191b'),

  tee: wear('tee', 'body', '#d9d4c7', '#b8b2a3'),
  hoodie: wear('hoodie', 'body', '#5b6470', '#434b55'),
  denimJacket: wear('denimJacket', 'body', '#4a6a92', '#c99a45'),
  leatherJacket: wear('leatherJacket', 'body', '#33261f', '#7b868f'),

  stabVest: wear('stabVest', 'vest', '#23272b', '#4a5058'),
  // (Plates of the highest class there is before, behind and at the sides: no shop has it, only the gun shop's staff.)
  plateCarrier: wear('plateCarrier', 'vest', '#8c7a55', '#17191b'),

  jeans: wear('jeans', 'legs', '#3b5578', '#c99a45'),
  joggers: wear('joggers', 'legs', '#3a3f46', '#d9d4c7'),
  workPants: wear('workPants', 'legs', '#8a7048', '#6a5236'),

  sneakers: wear('sneakers', 'feet', '#e9e6de', '#c2352b'),
  hikingBoots: wear('hikingBoots', 'feet', '#7a5836', '#26282b'),
  workBoots: wear('workBoots', 'feet', '#a9773f', '#26282b'),

  daypack: wear('daypack', 'back', '#36808a', '#26282b'),
  hikingPack: wear('hikingPack', 'back', '#c2662b', '#26282b'),
} satisfies Record<string, Clothing>

export type ClothingKind = keyof typeof CLOTHES
export const isClothing = (kind: GearKind): kind is ClothingKind => Object.hasOwn(CLOTHES, kind)

/** What one has on, in each place. */
export type Worn = Partial<Record<WearPlace, ClothingKind>>
/** What of all it stands the armour in each place has left; not told: all of it. */
export type WornLeft = Partial<Record<WearPlace, number>>
const all = (worn: Worn): Clothing[] => WEAR_PLACES.flatMap((p) => (worn[p] ? [CLOTHES[worn[p]]] : []))
/** All together, never the whole of it. */
const together = (worn: Worn, what: 'guard' | 'cover') => 1 - all(worn).reduce((left, c) => left * (1 - c[what]), 1)
export const guardOf = (worn: Worn) => together(worn, 'guard')
export const coverOf = (worn: Worn) => together(worn, 'cover')
export const paceOf = (worn: Worn) => 1 + all(worn).reduce((v, c) => v + c.pace, 0)
export const carryOf = (worn: Worn) => all(worn).reduce((v, c) => v + c.carryKg, 0)
/** What the armour worn has left after a blow of so much harm: all of it is struck. */
export function leftAfter(damage: number, worn: Worn, left: WornLeft = {}): WornLeft {
  const after: WornLeft = {}
  for (const place of WEAR_PLACES) {
    const { lasts }: Partial<Clothing> = worn[place] ? CLOTHES[worn[place]] : {}
    if (lasts) after[place] = Math.max(0, Math.round((left[place] ?? lasts) - damage))
  }
  return after
}
