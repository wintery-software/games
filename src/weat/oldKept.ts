// What is kept from before made to be of today, as it is read: things that are no longer in the game are taken out of it,
// and what weapons had before is made into parts (oldAffixes.ts).

import type { GearKind, Stack } from './gear'
import { renewAffixes } from './oldAffixes'

/** What there was, and what of it is left where it was: what a gun was loaded with, if that still is. */
const GONE: Record<string, GearKind | null> = { p365: 'pistolRounds', mosin: 'longRifleRounds', kar98k: null, sks: 'shortRifleRounds', m1911: 'heavyPistolRounds', mauserRounds: null }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !ArrayBuffer.isView(v)
const isGone = (v: unknown): v is Pick<Stack, 'loaded'> & { kind: string } => isObject(v) && typeof v.kind === 'string' && Object.hasOwn(GONE, v.kind)
const leftOf = ({ kind, loaded }: { kind: string; loaded?: number }): Stack | null => {
  const left = GONE[kind]
  return left && loaded ? { kind: left, n: loaded } : null
}

function withoutGone(kept: unknown): void {
  if (!isObject(kept)) return
  for (const [key, inner] of Object.entries(kept)) {
    if (isGone(inner)) kept[key] = leftOf(inner)
    else withoutGone(inner)
  }
  // (Of a pack the places stay, empty; what is left in a box is only what there is, and the codex only what one can meet.)
  if (Array.isArray(kept.left)) kept.left = kept.left.filter((s) => s !== null)
  if (Array.isArray(kept.codex)) kept.codex = kept.codex.filter((e) => typeof e !== 'string' || !Object.hasOwn(GONE, e.split(':')[1]))
}

/** Something that was kept, a player, a room or a thing on the ground, made to be of today in place. */
export function renewKept(kept: unknown): void {
  withoutGone(kept)
  renewAffixes(kept)
}
