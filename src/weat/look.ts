// How a player looks beside their gender: the cut and colour of their hair, their skin, and the colours of what they
// came in, which clothes go over (clothes.ts). Chosen on the page after the gender, before they are in the world, and once.
// Each is one of those here, by its name; what it is called is said by i18n (`weat.look`).

import { GENDERS, type Gender } from './gender'
import { idHash } from './model'

type Skin = { face: string; hand: string; neck: string }
const SKIN = {
  porcelain: { face: '#f4d6bf', hand: '#f0cfb6', neck: '#e3bfa4' },
  light: { face: '#e8b990', hand: '#e5b48c', neck: '#d9a57c' },
  honey: { face: '#d6a06e', hand: '#d29b69', neck: '#c48c5c' },
  tan: { face: '#bb8152', hand: '#b67c4e', neck: '#a86f43' },
  brown: { face: '#976040', hand: '#925c3d', neck: '#855233' },
  dark: { face: '#6f452e', hand: '#6b422c', neck: '#603a26' },
  deep: { face: '#4b2f23', hand: '#482d21', neck: '#40271c' },
} satisfies Record<string, Skin>
const HAIR = { black: '#2d2527', brown: '#4a2f22', chestnut: '#6b4a30', auburn: '#a8492c', blonde: '#c99a45', silver: '#d8d2c8', pink: '#c8738f' }
const CLOTH = { red: '#b5443c', yellow: '#d19a3a', green: '#4f8a55', teal: '#36808a', blue: '#3f6ea8', purple: '#7d559c', cream: '#d9cbb0' }
const TROUSERS = { black: '#26262b', umber: '#4a4038', brown: '#6a5238', khaki: '#a18e66', grey: '#6d7076', navy: '#3a4458', denim: '#4f6f98' }

const namesOf = <T extends object>(all: T) => Object.keys(all) as (keyof T)[]
/** What there is to choose from, in the order it is shown. */
export const LOOKS = {
  /** Cropped, to the chin, tied behind, or down to the shoulder blades. */
  cut: ['short', 'bob', 'tail', 'long'],
  hair: namesOf(HAIR),
  skin: namesOf(SKIN),
  cloth: namesOf(CLOTH),
  trousers: namesOf(TROUSERS),
} as const
export type LookPart = keyof typeof LOOKS
export type Look = { [K in LookPart]: (typeof LOOKS)[K][number] }
export type Cut = Look['cut']
export const LOOK_PARTS = namesOf(LOOKS)

/** What someone is, as far as it is chosen. */
export type As = { gender?: Gender | null; look?: Look | null }

/** What is said to be a look, if it is one: with nothing else in it. */
export function lookFrom(u: unknown): Look | null {
  if (!u || typeof u !== 'object') return null
  const said = u as Partial<Record<LookPart, unknown>>
  if (!LOOK_PARTS.every((part) => Object.hasOwn(said, part) && (LOOKS[part] as readonly unknown[]).includes(said[part]))) return null
  return Object.fromEntries(LOOK_PARTS.map((part) => [part, said[part]])) as Look
}

/** The gender of one who chooses none: whoever drives a car, in it and out of it. */
export const genderOf = (id: string): Gender => GENDERS[(idHash(id) >>> 12) % GENDERS.length]

/** Those that go by a name, in its order. */
const BY_NAME = {
  cut: ['long', 'tail', 'bob'],
  hair: ['brown', 'black', 'blonde', 'auburn', 'silver', 'chestnut'],
  cloth: ['red', 'blue', 'green', 'yellow', 'purple', 'cream', 'teal'],
  trousers: ['umber', 'navy', 'brown'],
} as const satisfies { [K in LookPart]?: readonly Look[K][] }
/** The look of one who has chosen none: by their name alone, always the same. */
export function lookOf(id: string, gender: Gender = genderOf(id)): Look {
  const h = idHash(id)
  const by = <T>(all: readonly T[], bits: number) => all[(h >>> bits) % all.length]
  return { cut: gender === 'female' ? by(BY_NAME.cut, 14) : 'short', hair: by(BY_NAME.hair, 0), skin: 'light', cloth: by(BY_NAME.cloth, 4), trousers: by(BY_NAME.trousers, 8) }
}

/** Its colours. */
export const tonesOf = ({ hair, skin, cloth, trousers }: Look) => ({ hair: HAIR[hair], skin: SKIN[skin], cloth: CLOTH[cloth], trousers: TROUSERS[trousers] })
/** The colour one of a part's is chosen by. */
export const toneOf = (part: Exclude<LookPart, 'cut'>, name: string) => (part === 'skin' ? SKIN[name as Look['skin']].face : { hair: HAIR, cloth: CLOTH, trousers: TROUSERS }[part][name as never])
