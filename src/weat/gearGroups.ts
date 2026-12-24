// The groups things are listed in, wherever many of them are listed to be found by name: the shelves of a shop
// (shops.ts), but the guns by what sort of gun they are, and what is swung by how it wounds. (Their names: say.ts.)

import { gearOf, type GearKind } from './gear'
import type { GunKind } from './guns'
import { SHELVES, type Shelf, shelfOf } from './shops'

const GUN_GROUPS = ['pistol', 'submachineGun', 'shotgun', 'rifle', 'huntingRifle', 'marksmanRifle', 'sniperRifle'] as const
const MELEE_GROUPS = ['blade', 'blunt'] as const
export type ArmGroup = (typeof GUN_GROUPS)[number] | (typeof MELEE_GROUPS)[number]
export type GearGroup = Exclude<Shelf, 'gun' | 'weapon'> | ArmGroup

/** (By the word for it in its name.) */
const GUNS_IN: Record<GunKind, (typeof GUN_GROUPS)[number]> = {
  pistol: 'pistol', p320: 'pistol', pdp: 'pistol', glock18: 'pistol', staccato: 'pistol', revolver: 'pistol',
  mp5: 'submachineGun', vector: 'submachineGun',
  shotgun: 'shotgun',
  rimfireRifle: 'rifle', ar15: 'rifle', ak47: 'rifle', ddm4: 'rifle', mcx: 'rifle', garand: 'rifle',
  huntingRifle: 'huntingRifle', t3x: 'huntingRifle',
  sr25: 'marksmanRifle', m14: 'marksmanRifle', svd: 'marksmanRifle',
  axmc: 'sniperRifle', m82: 'sniperRifle',
}

/** In the order they are listed. */
export const GEAR_GROUPS: readonly GearGroup[] = SHELVES.flatMap((s): readonly GearGroup[] => (s === 'gun' ? GUN_GROUPS : s === 'weapon' ? MELEE_GROUPS : [s]))
export const isArmGroup = (group: GearGroup): group is ArmGroup => ([...GUN_GROUPS, ...MELEE_GROUPS] as string[]).includes(group)
export function gearGroupOf(kind: GearKind): GearGroup {
  const gear = gearOf(kind)
  if (gear.is === 'gun') return GUNS_IN[kind as GunKind]
  if (gear.is === 'weapon') return gear.isSharp ? 'blade' : 'blunt'
  return shelfOf(kind) as Exclude<Shelf, 'gun' | 'weapon'>
}
