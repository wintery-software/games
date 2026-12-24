// What is heard of what players do with what they have: a thing taken in hand, put on or let go of, and what a thing at
// home has done. Each says which sound it is, or none; play.ts has when and where, audio/registry.ts how it is played.

import type { Worn } from './clothes'
import type { ForgeShows } from './forge'
import { gearOf, isBlade, isFists, type GearKind } from './gear'
import type { CookShows } from './home'
import type { Sound } from './hear'
import type { Drop, HeldKind } from './net'
import type { Rest } from './spots'

/** One thing in hand, and then another. */
export function holdSound(was: HeldKind | null, now: HeldKind | null): Sound | null {
  if (now === was) return null
  if (now === 'crate') return 'crate-lift'
  if (was === 'crate') return 'crate-set-down'
  if (!now || isFists(now)) return null
  return gearOf(now).is === 'gun' ? 'draw-gun' : 'draw-melee'
}

/** Clothes put on or taken off. */
export function wearSound(was: Worn, now: Worn): Sound | null {
  const changed = (Object.keys({ ...was, ...now }) as (keyof Worn)[]).filter((place) => was[place] !== now[place])
  if (!changed.length) return null
  return now.vest && changed.includes('vest') ? 'armour-on' : 'change-clothes'
}

/** Something comes to lie on the ground. */
export const dropSound = (kind: Drop['kind']): Sound => (kind !== 'coins' && ['gun', 'weapon'].includes(gearOf(kind).is) ? 'drop-heavy' : 'drop-light')

/** One lies down, or sits down. (To be operated on, they are laid down.) */
export const restSound = (how: Rest): Sound => (how === 'sit' ? 'sit-down' : 'lie-down')

/** What a thing at home shows once it has been asked for something. */
export function shownSound(does: string | undefined, what: unknown): Sound | null {
  if (does === 'cook') return (what as CookShows).made ? 'cook' : null
  if (does !== 'forge') return null
  const { affix, hasFailed, parts } = what as ForgeShows
  return hasFailed ? 'forge-failed' : affix ? 'forge-success' : parts ? 'forge-scrap' : null
}

/** What is kept in at home, as it is opened and shut. */
export const storeSound = (does: string | undefined, isOpen: boolean): Sound | null => (does === 'fridge' || does === 'cupboard' || does === 'dress' ? `${does === 'fridge' ? 'fridge' : 'cupboard'}-${isOpen ? 'open' : 'shut'}` : null)

/** A blow from above with something blunt, on someone or on a machine. */
export const isHeavyBlow = (held: GearKind | null, isLeap: boolean) => isLeap && !isFists(held) && !isBlade(held) && gearOf(held!).is === 'weapon'
