// What is kept from before made to be of today, as it is read: things that are no longer in the game are taken out of it,
// and what weapons had before is made into parts (oldAffixes.ts).

import type { GearKind, Stack } from './gear'
import { renewAffixes } from './oldAffixes'

/** The guns there were, and what each was loaded with: that is left of it, where it was. */
const GUNS_GONE: Record<string, GearKind> = { p365: 'pistolRounds' }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !ArrayBuffer.isView(v)
const isGone = (v: unknown): v is Pick<Stack, 'loaded'> & { kind: string } => isObject(v) && typeof v.kind === 'string' && Object.hasOwn(GUNS_GONE, v.kind)
const leftOf = ({ kind, loaded }: { kind: string; loaded?: number }): Stack | null => (loaded ? { kind: GUNS_GONE[kind], n: loaded } : null)

function withoutGone(kept: unknown): void {
  if (!isObject(kept)) return
  for (const [key, inner] of Object.entries(kept)) {
    if (isGone(inner)) kept[key] = leftOf(inner)
    else withoutGone(inner)
  }
  // (Of a pack the places stay, empty; what is left in a box is only what there is, and the codex only what one can meet.)
  if (Array.isArray(kept.left)) kept.left = kept.left.filter((s) => s !== null)
  if (Array.isArray(kept.codex)) kept.codex = kept.codex.filter((e) => typeof e !== 'string' || !Object.hasOwn(GUNS_GONE, e.split(':')[1]))
}

/** Something that was kept, a player, a room or a thing on the ground, made to be of today in place. */
export function renewKept(kept: unknown): void {
  withoutGone(kept)
  renewAffixes(kept)
}
