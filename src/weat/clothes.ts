// What a survivor wears: one thing in each place, each with its own numbers. It is bought, found and carried as any
// other gear (gear.ts), and what is worn weighs nothing on one's pace. The page and the server go by the same.

import type { GearKind } from './gear'

export const WEAR_PLACES = ['head', 'body', 'vest', 'legs', 'feet', 'back'] as const
export type WearPlace = (typeof WEAR_PLACES)[number]

/**
 * `guard`: the share of a zombie's blow it takes off; `cover`: the share of the wounds one would leave that it keeps
 * off; `pace`: so much faster (a share) one goes in it; `carryKg`: so much more is carried with ease. `tone` and
 * `trim`: its colours, on whoever wears it.
 */
export type Clothing = { is: 'clothing'; kg: number; place: WearPlace; guard: number; cover: number; pace: number; carryKg: number; tone: string; trim: string }

const wear = (place: WearPlace, kg: number, tone: string, trim: string, o: Partial<Pick<Clothing, 'guard' | 'cover' | 'pace' | 'carryKg'>> = {}): Clothing => ({ is: 'clothing', kg, place, tone, trim, guard: 0, cover: 0, pace: 0, carryKg: 0, ...o })

export const CLOTHES = {
  cap: wear('head', 0.1, '#2f4d78', '#e9e6de', { cover: 0.03 }),
  beanie: wear('head', 0.1, '#7a3b3b', '#a65a50', { cover: 0.04 }),
  bikeHelmet: wear('head', 0.3, '#d9d4c7', '#26282b', { guard: 0.05, cover: 0.06 }),
  motorHelmet: wear('head', 1.5, '#26292d', '#7b868f', { guard: 0.1, cover: 0.12, pace: -0.02 }),

  tee: wear('body', 0.2, '#d9d4c7', '#b8b2a3', { pace: 0.01 }),
  hoodie: wear('body', 0.6, '#5b6470', '#434b55', { guard: 0.02, cover: 0.08 }),
  denimJacket: wear('body', 0.9, '#4a6a92', '#c99a45', { guard: 0.05, cover: 0.15 }),
  leatherJacket: wear('body', 2, '#33261f', '#7b868f', { guard: 0.09, cover: 0.28, pace: -0.01 }),

  stabVest: wear('vest', 2.4, '#23272b', '#4a5058', { guard: 0.16, cover: 0.2, pace: -0.02 }),

  jeans: wear('legs', 0.7, '#3b5578', '#c99a45', { guard: 0.02, cover: 0.1 }),
  joggers: wear('legs', 0.4, '#3a3f46', '#d9d4c7', { pace: 0.02 }),
  workPants: wear('legs', 1, '#8a7048', '#6a5236', { guard: 0.05, cover: 0.14, pace: -0.01 }),

  sneakers: wear('feet', 0.6, '#e9e6de', '#c2352b', { pace: 0.04 }),
  hikingBoots: wear('feet', 1.2, '#7a5836', '#26282b', { guard: 0.02, cover: 0.06, pace: 0.02, carryKg: 2 }),
  workBoots: wear('feet', 1.6, '#a9773f', '#26282b', { guard: 0.04, cover: 0.08 }),

  daypack: wear('back', 0.6, '#36808a', '#26282b', { carryKg: 5 }),
  hikingPack: wear('back', 1.8, '#c2662b', '#26282b', { carryKg: 12 }),
} satisfies Record<string, Clothing>

export type ClothingKind = keyof typeof CLOTHES
export const isClothing = (kind: GearKind): kind is ClothingKind => Object.hasOwn(CLOTHES, kind)

/** What one has on, in each place. */
export type Worn = Partial<Record<WearPlace, ClothingKind>>
const all = (worn: Worn): Clothing[] => WEAR_PLACES.flatMap((p) => (worn[p] ? [CLOTHES[worn[p]]] : []))
/** All together, never the whole of it. */
const together = (worn: Worn, what: 'guard' | 'cover') => 1 - all(worn).reduce((left, c) => left * (1 - c[what]), 1)
export const guardOf = (worn: Worn) => together(worn, 'guard')
export const coverOf = (worn: Worn) => together(worn, 'cover')
export const paceOf = (worn: Worn) => 1 + all(worn).reduce((v, c) => v + c.pace, 0)
export const carryOf = (worn: Worn) => all(worn).reduce((v, c) => v + c.carryKg, 0)
