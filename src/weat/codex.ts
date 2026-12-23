// The codex (图鉴): every kind of zombie, thing and effect there is, read off the tables that define them (zombies.ts,
// gear.ts, effectKinds.ts), so that a new kind in any of them is in it by itself. A player meets a zombie by killing
// one, a thing by having it on them, an effect by coming under it; what they have met they keep, whatever befalls them.

import { EFFECT_KINDS, type EffectKind, type Effects } from './effectKinds'
import type { Worn } from './clothes'
import { type Gear, GEAR_KINDS, gearOf, type GearKind, type Pack } from './gear'
import { type HomeKept } from './home'
import { SHELF_NAMES } from './shops'
import { ZOMBIE_KINDS, type ZombieKind } from './zombies'

/** One of it, by what it is and its kind: what is kept, and told. */
export type CodexEntry = `zombie:${ZombieKind}` | `gear:${GearKind}` | `effect:${EffectKind}`
export type CodexSection = { key: 'zombie' | Gear['is'] | 'effect'; name: string } & ({ of: 'zombie'; kinds: readonly ZombieKind[] } | { of: 'gear'; kinds: readonly GearKind[] } | { of: 'effect'; kinds: readonly EffectKind[] })

/** The things' sections, in the order they are shown; one not named here comes after them. */
const GEAR_ORDER: readonly Gear['is'][] = ['weapon', 'gun', 'ammo', 'medicine', 'food', 'clothing', 'material']
const gearSections = [...new Set([...GEAR_ORDER, ...GEAR_KINDS.map((k) => gearOf(k).is)])]

export const CODEX: readonly CodexSection[] = [
  { key: 'zombie', name: '丧尸', of: 'zombie', kinds: ZOMBIE_KINDS },
  ...gearSections.map((is) => ({ key: is, name: SHELF_NAMES[is], of: 'gear' as const, kinds: GEAR_KINDS.filter((k) => gearOf(k).is === is) })),
  { key: 'effect', name: '状态', of: 'effect', kinds: EFFECT_KINDS },
]
export const entriesOf = ({ of, kinds }: CodexSection) => kinds.map((k) => `${of}:${k}` as CodexEntry)
export const CODEX_ENTRIES: readonly CodexEntry[] = CODEX.flatMap(entriesOf)

/** All that someone has on them, or keeps at home, and is under. */
export function metBy({ pack, worn, effects, store }: { pack: Pack; worn: Worn; effects: Effects; store?: HomeKept }): CodexEntry[] {
  const things = [...pack, ...Object.values(store ?? {}).flat()].flatMap((s) => (s ? [s.kind] : []))
  return [...[...things, ...Object.values(worn)].map((k) => `gear:${k}` as const), ...EFFECT_KINDS.filter((k) => k in effects).map((k) => `effect:${k}` as const)]
}
/** Those of `met` that are not in `codex` yet, put in it. */
export function meet(codex: CodexEntry[], met: readonly CodexEntry[]) {
  const fresh = [...new Set(met)].filter((e) => !codex.includes(e))
  codex.push(...fresh)
  return fresh
}
