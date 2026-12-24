// What is kept from before made to be of today, as it is read: things that are no longer in the game are taken out of it,
// what has another name has its new one, and what weapons had before is made into parts (oldAffixes.ts).

import type { GearKind, Stack } from './gear'
import { renewAffixes } from './oldAffixes'

/** What there was, and what of it is left where it was: what a gun was loaded with, if that still is. */
const GONE: Record<string, GearKind | null> = { p365: 'pistolRounds', mosin: 'longRifleRounds', kar98k: null, sks: 'shortRifleRounds', m1911: 'heavyPistolRounds', mauserRounds: null }

/** What has another name since the crisis is one of machines (2026-12-24). What was met of each before is known of what came in its place. */
const RENAMED: Record<string, string> = {
  'zombie:walker': 'robot:humanoid', 'zombie:crawler': 'robot:courier', 'zombie:runner': 'robot:hound', 'zombie:bloater': 'robot:charger',
  'zombie:spitter': 'robot:sprayer', 'zombie:screamer': 'robot:patrol', 'zombie:riot': 'robot:riot', 'zombie:brute': 'robot:demolisher',
  'effect:virus': 'effect:nerveDamage',
}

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

function renamed(kept: unknown): void {
  if (!isObject(kept)) return
  if (Array.isArray(kept.codex)) kept.codex = kept.codex.map((e) => RENAMED[e] ?? e)
  for (const of of [kept.effects, kept.spans]) if (isObject(of) && 'virus' in of) (of.nerveDamage = of.virus), delete of.virus
}

/** Something that was kept, a player, a room or a thing on the ground, made to be of today in place. */
export function renewKept(kept: unknown): void {
  withoutGone(kept)
  renamed(kept)
  renewAffixes(kept)
}
