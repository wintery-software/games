// The guns' models (rifleModel.ts, huntingGunModel.ts, oldGunModel.ts, pistolModel.ts) and their rounds', of their real sizes (m), the small
// ones a little larger. A gun is held as a weapon is (gearModel.ts): its barrel up from the hand, its sights to the back
// (−z), its butt and trigger below.

import type { AmmoKind, GunKind } from './guns'
import { BRASS } from './gunParts'
import { GunMaker } from './gunShapes'
import { axmc, huntingRifle, m14, m82, rimfireRifle, shotgun, svd, t3x } from './huntingGunModel'
import type { Builder } from './model'
import { garand, kar98k, mosin, sks } from './oldGunModel'
import { glock18, m1911, p320, p365, pdp, pistol, revolver, staccato } from './pistolModel'
import { ak47, ar15, ddm4, mcx, mp5, sr25, vector } from './rifleModel'
import { MUZZLE_OUT } from './shot'

const GUNS_MADE: Record<GunKind, (m: GunMaker) => void> = { rimfireRifle, huntingRifle, shotgun, ar15, ak47, mcx, ddm4, t3x, mp5, p320, p365, pdp, glock18, staccato, vector, sr25, m14, svd, axmc, m82, pistol, revolver, garand, mosin, kar98k, sks, m1911 }
const all = (isFull: boolean) => Object.fromEntries(Object.entries(GUNS_MADE).map(([kind, make]) => [kind, (b: Builder) => make(new GunMaker(b, isFull))])) as Record<GunKind, (b: Builder) => void>
/** In full: for the hands of a player, and to be looked at by itself. */
export const GUN_MODELS = all(true)
/** The same guns, simply made (the user, 2026-12-24): for all that is only there to be seen: a shop's racks, the ground, the hands of who is no player, small pictures. */
export const SIMPLE_GUNS = all(false)
/** A box of rounds, open, and some of them stood before it. */
const rounds = (b: Builder, c: string, w: number, r: number, h: number, tip: string, hull = BRASS) => {
  b.box(w, 0.2, 0.18, c, 0, 0, -0.03, 0, 0)
  b.box(w * 1.01, 0.05, 0.185, '#f1ece2', 0, 0.09, -0.03, 0, 0)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * r * 2.6
    b.tube(hull, x, h * 0.35, 0.11, r, h * 0.7)
    b.part('cone', tip, x, h * 0.85, 0.11, r * 0.95, h * 0.32, r * 0.95)
  }
}
/** How far before whoever holds it a gun's muzzle is (m): any pistol's, any long one's, and those longer or shorter. */
const MUZZLES: Partial<Record<GunKind, number>> = { vector: 1, mcx: 1, mp5: 1, m14: 1.35, sr25: 1.35, svd: 1.42, axmc: 1.45, m82: 1.45, garand: 1.35, mosin: 1.42, kar98k: 1.33 }
export const muzzleOf = (kind: GunKind, isLong: boolean) => MUZZLES[kind] ?? MUZZLE_OUT[isLong ? 'long' : 'short']
export const AMMO_MODELS: Record<AmmoKind, (b: Builder) => void> = {
  rimfireRounds: (b) => rounds(b, '#3b7a57', 0.2, 0.017, 0.11, '#8d9399'),
  pistolRounds: (b) => rounds(b, '#3b62a8', 0.24, 0.026, 0.12, '#b8733f'),
  magnumRounds: (b) => rounds(b, '#7d3a8a', 0.24, 0.026, 0.16, '#8d9399'),
  shells: (b) => {
    rounds(b, '#2b2f33', 0.3, 0.036, 0.0001, BRASS)
    for (let i = 0; i < 3; i++) b.tube(BRASS, (i - 1) * 0.09, 0.025, 0.12, 0.038, 0.05), b.tube('#c2352b', (i - 1) * 0.09, 0.12, 0.12, 0.036, 0.15)
  },
  rifleRounds: (b) => rounds(b, '#b5342c', 0.26, 0.024, 0.24, '#b8733f'),
  carbineRounds: (b) => rounds(b, '#4f7f3a', 0.22, 0.019, 0.21, '#b8733f'),
  shortRifleRounds: (b) => rounds(b, '#c07a2c', 0.24, 0.024, 0.18, '#b8733f', '#8d8a62'),
  blackoutRounds: (b) => rounds(b, '#3d4348', 0.24, 0.022, 0.17, '#2b2f33'),
  heavyPistolRounds: (b) => rounds(b, '#b8892b', 0.26, 0.032, 0.13, '#b8733f'),
  longRifleRounds: (b) => rounds(b, '#7a4a2f', 0.26, 0.025, 0.25, '#b8733f', '#8d8a62'),
  // (A clip of eight's box; a dull one, from long ago.)
  springfieldRounds: (b) => rounds(b, '#5d6b45', 0.26, 0.025, 0.26, '#b8733f'),
  mauserRounds: (b) => rounds(b, '#b9a27a', 0.26, 0.025, 0.24, '#8d9399'),
  sniperRounds: (b) => rounds(b, '#4b5a3a', 0.28, 0.03, 0.32, '#8d9399'),
  heavyRounds: (b) => rounds(b, '#5b6470', 0.32, 0.038, 0.4, '#3a6a9a'),
}
