// A weapon as it is held on the lane, a gun or one that is swung: how good it is, and what parts are on it, by the rules
// of the workbench and put on it as the game does (affixes.ts), so that it does there what it would in the game.

import { affixAt, affixCategory, type Affix, affixesMost, withAffixes } from '../affixes'
import { GEAR_KINDS, gearIn, gearOf, type GearKind, newStack, type Stack } from '../gear'
import { GUN_DEFAULTS, type GunEdits } from '../gunEdits'
import { type Gun, type GunKind, GUNS } from '../guns'
import { graded, QUALITIES, type Quality } from '../quality'
import { type Armed, openTo, type WeaponAffixId } from '../weaponAffixes'

export const isGunKind = (kind: GearKind): kind is GunKind => Object.hasOwn(GUNS, kind)
/** Those that are swung. */
export const MELEE_KINDS = GEAR_KINDS.filter((k) => gearOf(k).is === 'weapon')

/** How good it is, and what is on it. */
export type Fit = { q: Quality; affixes: readonly Affix[] }
export const PLAIN: Fit = { q: 0, affixes: [] }
/** Which weapon, with which numbers of the guns', and what on it. */
export type Of = { kind: GearKind; edits: GunEdits; fit: Fit }

/** Its own numbers, with nothing on it, whatever the guns' are now. */
function bareOf({ kind, edits }: Omit<Of, 'fit'>): Armed {
  if (!isGunKind(kind)) return gearOf(kind) as Armed
  const numbers = { ...GUN_DEFAULTS[kind], ...edits[kind] }
  return { ...GUNS[kind], ...numbers, isAutomatic: !!numbers.isAutomatic } as Gun
}
/** Its numbers as it is held; and with nothing on it. */
export const plainOf = (of: Of) => graded(bareOf(of), of.fit.q) as Armed
export const numbersOf = (of: Of) => withAffixes(plainOf(of), of.fit.affixes) as Armed
/** How far it reaches (m). */
export const farOf = (g: Armed) => (g.is === 'gun' ? g.range : g.reach)

/** Every part a weapon of its kind may have. */
export const partsFor = (of: Omit<Of, 'fit'>) => openTo(of.kind, bareOf(of), 0, [])
/** It with that part on it, as good as `q`, in place of any other there; as good itself as it has to be for so many, if it is not. Null: it cannot have it. */
export function fitted(of: Of, id: WeaponAffixId, q: Quality): Fit | null {
  const kept = of.fit.affixes.filter((a) => affixCategory(a.id) !== affixCategory(id))
  const bare = bareOf(of)
  const own = QUALITIES.find((own) => own >= of.fit.q && affixesMost(bare.is, own) > kept.length && openTo(of.kind, bare, own, kept).includes(id))
  if (own === undefined) return null
  const [one, at] = [affixAt(id, q), of.fit.affixes.findIndex((a) => !kept.includes(a))]
  return { q: own, affixes: at < 0 ? [...kept, one] : kept.toSpliced(at, 0, one) }
}
/** What of all that the weapon may have. */
export function fitFor({ kind, edits, fit: { q, affixes } }: Of): Fit {
  const bare = bareOf({ kind, edits })
  const kept: Affix[] = []
  for (const a of affixes) if (kept.length < affixesMost(bare.is, q) && (openTo(kind, bare, q, kept) as string[]).includes(a.id)) kept.push(a)
  return kept.length === affixes.length ? { q, affixes } : { q, affixes: kept }
}

/** It, whole and full, by the guns' numbers as they are now. (Its affixes anew each time: what a thing comes to is remembered by them, gear.ts gearIn.) */
export function heldStack(kind: GearKind, { q, affixes }: Fit): Stack {
  const stack = newStack(kind, 0, 1, q, [...affixes])
  const gear = gearIn(stack)
  return gear.is === 'gun' ? { ...stack, loaded: gear.holds } : stack
}
