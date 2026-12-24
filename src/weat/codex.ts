// The codex (图鉴): every kind of robot, thing and effect there is, read off the tables that define them (robots.ts,
// cars.ts for the taxis that drive themselves, bikes.ts, gear.ts, effectKinds.ts), so that a new kind in any of them is in it by
// itself. A player meets a robot by killing one, a taxi by destroying it, what goes on two wheels by riding it, a thing by having it on them, an effect by coming under it; what they have met they keep, whatever befalls them.
// A thing that comes in qualities (quality.ts) is met in each of them by itself.

import { BIKE_KINDS, type BikeKind } from './bikes'
import { TAXI_KINDS, type TaxiKind } from './cars'
import { EFFECT_KINDS, type EffectKind, type Effects } from './effectKinds'
import type { Worn } from './clothes'
import { type Gear, GEAR_KINDS, gearOf, type GearKind, isGraded, type Pack } from './gear'
import { type HomeKept } from './home'
import { QUALITIES, type Quality } from './quality'
import { ROBOT_KINDS, type RobotKind } from './robots'

/** Those of the machines: the robots, and the taxis that drive themselves (driverless.ts). */
export type MachineKind = RobotKind | TaxiKind
/** One of it, by what it is and its kind, and a thing better than the plainest by its quality too: what is kept, and told. */
export type CodexEntry = `robot:${MachineKind}` | `vehicle:${BikeKind}` | `gear:${GearKind}` | `gear:${GearKind}:${Exclude<Quality, 0>}` | `effect:${EffectKind}`
export type CodexSection = { key: 'robot' | 'vehicle' | Gear['is'] | 'effect' } & ({ of: 'robot'; kinds: readonly MachineKind[] } | { of: 'vehicle'; kinds: readonly BikeKind[] } | { of: 'gear'; kinds: readonly GearKind[] } | { of: 'effect'; kinds: readonly EffectKind[] })

/** The things' sections, in the order they are shown; one not named here comes after them. */
const GEAR_ORDER: readonly Gear['is'][] = ['weapon', 'gun', 'ammo', 'medicine', 'food', 'clothing', 'material']
const gearSections = [...new Set([...GEAR_ORDER, ...GEAR_KINDS.map((k) => gearOf(k).is)])]

export const CODEX: readonly CodexSection[] = [
  { key: 'robot', of: 'robot', kinds: [...ROBOT_KINDS, ...TAXI_KINDS] },
  { key: 'vehicle', of: 'vehicle', kinds: BIKE_KINDS },
  ...gearSections.map((is) => ({ key: is, of: 'gear' as const, kinds: GEAR_KINDS.filter((k) => gearOf(k).is === is) })),
  { key: 'effect', of: 'effect', kinds: EFFECT_KINDS },
]
const gearEntry = (kind: GearKind, q: Quality = 0): CodexEntry => (q && isGraded(kind) ? `gear:${kind}:${q}` : `gear:${kind}`)
/** The entries of each kind of a section, in the kinds' order: one of each quality it comes in, the plainest first, or one. */
export const entriesByKind = (section: CodexSection): CodexEntry[][] =>
  section.of === 'gear' ? section.kinds.map((k) => (isGraded(k) ? QUALITIES.map((q) => gearEntry(k, q)) : [gearEntry(k)])) : section.kinds.map((k) => [`${section.of}:${k}` as CodexEntry])
export const entriesOf = (section: CodexSection) => entriesByKind(section).flat()
export const CODEX_ENTRIES: readonly CodexEntry[] = CODEX.flatMap(entriesOf)

/** All that someone has on them, or keeps at home, and is under. */
export function metBy({ pack, worn, effects, store }: { pack: Pack; worn: Worn; effects: Effects; store?: HomeKept }): CodexEntry[] {
  const things = [...pack, ...Object.values(store ?? {}).flat()].flatMap((s) => (s ? [gearEntry(s.kind, s.q)] : []))
  return [...things, ...Object.values(worn).map((k) => gearEntry(k)), ...EFFECT_KINDS.filter((k) => k in effects).map((k) => `effect:${k}` as const)]
}
/** Those of `met` that are not in `codex` yet, put in it. */
export function meet(codex: CodexEntry[], met: readonly CodexEntry[]) {
  const fresh = [...new Set(met)].filter((e) => !codex.includes(e))
  codex.push(...fresh)
  return fresh
}
