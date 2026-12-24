// The guns a survivor may buy, and what is loaded in them: each holds what the real one leaves its maker with (no law
// of California's on how many is kept any more). The page and the server go by the same; how a shot goes is horde.ts's (`shoot`).
// Each is made after a real one that sells well, neither the cheapest of its sort nor the dearest: its number and
// the maker's name before it are the real ones only where neither is a trade mark (brands.ts; i18n's names.ts).

import NUMBERS from './guns.json'
import { numbers, numbersAt, presetOf } from './numbers'

/**
 * `kg`: with its magazine in it, empty, as its maker weighs it: the rounds in it weigh besides (`kgOf`, gear.ts).
 * `damage`: of each of its `pellets`. `range`: how far it is of use (m), as the real one is with its own sights;
 * `rangeMost`: with the best scope on it, or for a gun that takes none, the same: past half of that `damage` falls off,
 * to half. No shot goes farther than RANGE_CAP, whatever the real one's does. `spreadDeg`: how far a shot may stray,
 * standing still: at the farthest about half of them strike whoever stands there. `through`: how many one shot goes through. `everyS`: from one shot to the next. `holds`: rounds, and `reloadS` to fill it.
 * `hits`: how many shots it lasts. `heard`: how far off a shot is (m).
 * `feed`: how it is filled: by magazines that come off it, unless told; a clip goes in whole, and flies out with the last round. `isManual`: worked by hand for each round. `isAutomatic`: fires for as long as it is held; any other, a round for each pull, `everyS` being as fast as a finger can.
 * `isOld`: from a war long over: where one is found, it is well worn (loot.ts).
 * `airMiss`: so much more of its shots miss, fired by one who has jumped and is not down yet (a share; `asideOf`).
 * `recoil`: the free recoil energy of one shot (J), of its bullet's and its powder's weight and speed over the gun's weight, less what a brake it is made with takes: the M82's three fifths, the AXMC's two (recoil.ts).
 * `critical`, `rending` and `moreXp`: as a weapon's (gear.ts).
 */
export type Gun = { is: 'gun'; kg: number; ammo: AmmoKind; damage: number; pellets: number; range: number; rangeMost: number; spreadDeg: number; everyS: number; holds: number; reloadS: number; through: number; push: number; recoil: number; hits: number; heard: number; airMiss: number; isLong: boolean; feed: 'magazine' | 'cylinder' | 'tube' | 'internal' | 'clip'; isManual?: boolean; isAutomatic?: boolean; isOld?: boolean; critical?: number; rending?: number; moreXp?: number }
export type Ammo = { is: 'ammo'; kg: number; stack: number }

const ammo = (kg: number, stack: number): Ammo => ({ is: 'ammo', kg, stack })
export const AMMO = {
  rimfireRounds: ammo(0.0035, 200),
  pistolRounds: ammo(0.012, 100),
  magnumRounds: ammo(0.016, 60),
  shells: ammo(0.045, 40),
  rifleRounds: ammo(0.025, 40),
  carbineRounds: ammo(0.012, 90),
  shortRifleRounds: ammo(0.016, 90),
  blackoutRounds: ammo(0.017, 90),
  heavyPistolRounds: ammo(0.021, 100),
  longRifleRounds: ammo(0.023, 40),
  springfieldRounds: ammo(0.027, 40),
  sniperRounds: ammo(0.045, 30),
  heavyRounds: ammo(0.115, 20),
} satisfies Record<string, Ammo>
export type AmmoKind = keyof typeof AMMO

/** What a gun is, besides its numbers (guns.json). */
const SORTS = {
  rimfireRifle: { ammo: 'rimfireRounds' },
  pistol: { ammo: 'pistolRounds', isLong: false },
  revolver: { ammo: 'magnumRounds', isLong: false, feed: 'cylinder' },
  shotgun: { ammo: 'shells', feed: 'tube', isManual: true },
  huntingRifle: { ammo: 'rifleRounds', feed: 'internal', isManual: true },
  // (Its bolt is the quickest and its magazine is changed whole, but holds only three.)
  t3x: { ammo: 'rifleRounds', isManual: true },
  // (As their soldiers' versions fire, for as long as it is held, at the real ones' rate: the M4's 800 a minute, the M70's 620, the MCX's 850, the M14's 725.
  // Any other that loads itself is as fast as a finger: a quick one's 0.12 to 0.16 s for the lightest, longer the harder it kicks.
  // One whose bolt is worked by hand fires every 2 to 3 s, as a practised shot does with aim taken again.)
  ar15: { ammo: 'carbineRounds' },
  ak47: { ammo: 'shortRifleRounds' },
  ddm4: { ammo: 'carbineRounds' },
  // (Its round is heavy and slow: hard near by, less far off, and heard about half as far.)
  mcx: { ammo: 'blackoutRounds' },
  mp5: { ammo: 'pistolRounds' },
  // (Cheap for all it holds.)
  p320: { ammo: 'pistolRounds', isLong: false },
  pdp: { ammo: 'pistolRounds', isLong: false },
  // (Fires for as long as it is held, as the submachine guns do, all at the real one's rate; and is empty in a moment.)
  glock18: { ammo: 'pistolRounds', isLong: false },
  staccato: { ammo: 'pistolRounds', isLong: false },
  // (Its bolt goes down and not back: it hardly climbs, as fast as it is. Its round is slow.)
  vector: { ammo: 'heavyPistolRounds' },
  // (A marksman's: a rifle's round, one after another, through more than one.)
  sr25: { ammo: 'rifleRounds' },
  // (The old soldiers' rifle in a chassis of aluminium: heavy, but it strays half as far as in its old stock of wood.)
  m14: { ammo: 'rifleRounds' },
  svd: { ammo: 'longRifleRounds' },
  // (A sniper's. The one is all but never wide, its bolt worked by hand; the other goes through nearly anything, as heavy as it is loud.)
  axmc: { ammo: 'sniperRounds', isManual: true },
  m82: { ammo: 'heavyRounds' },
  // (The old soldiers': plain, heavy and sound; filled from a clip of eight that it flings out with its last.)
  garand: { ammo: 'springfieldRounds', feed: 'clip', isOld: true },
} satisfies Record<string, Pick<Gun, 'ammo'> & Partial<Pick<Gun, 'isLong' | 'feed' | 'isManual' | 'isOld'>>>
export type GunKind = keyof typeof SORTS

/** What of a gun's numbers is with the boxes it is found in (loot.ts): how often it is among what one holds. */
export const GUN_BOXES = ['locker', 'evidence', 'equipment', 'trunk', 'carTrunk'] as const
export type GunBox = (typeof GUN_BOXES)[number]
type GunDefaults = Omit<Gun, 'is' | 'ammo' | 'isLong' | 'feed' | 'isManual' | 'isOld'> & { /** How often a truck brings a shop none (shops.ts). */ lack: number } & Partial<Record<GunBox, number>>
/** Every gun's numbers, as they are unless an admin has set them otherwise (gunEdits.ts). */
const DEFAULTS: Record<GunKind, GunDefaults> = NUMBERS
const NOT_ITS_OWN: readonly string[] = ['lack', ...GUN_BOXES]
export const GUNS = Object.fromEntries(
  Object.entries(SORTS).map(([k, sort]) => {
    const own = Object.fromEntries(Object.entries(DEFAULTS[k as GunKind]).filter(([key]) => !NOT_ITS_OWN.includes(key)))
    return [k, { is: 'gun', isLong: true, feed: 'magazine', ...sort, ...own }]
  }),
) as Record<GunKind, Gun>
/** One of those that is not its own, of every gun that has it. */
export const gunDefaults = (of: 'lack' | GunBox) => Object.fromEntries(Object.entries(DEFAULTS).flatMap(([k, n]) => (n[of] === undefined ? [] : [[k, n[of]]]))) as Partial<Record<GunKind, number>>
/** How fast the real one's bullet leaves its muzzle (m/s), with the round it is most sold with: how fast it is seen to go. */
export const MUZZLE_V: Record<GunKind, number> = {
  rimfireRifle: 375, pistol: 365, p320: 360, pdp: 355, glock18: 375, staccato: 370, mp5: 400, vector: 280, revolver: 435, shotgun: 400,
  ar15: 960, ddm4: 950, mcx: 310, ak47: 715, huntingRifle: 820, t3x: 810, sr25: 785, m14: 850, svd: 830, axmc: 880, m82: 850, garand: 850,
}

/** A bullet does far more than any blow (the user, 2026-12-23): the weakest as much as a good blade, a rifle's several times that. A player, who has no more health than ever, takes so much of it (a car: carHarm.ts). `strayWalk` and `strayRun`: so many times as far a shot strays from someone walking, and running. `fallsFrom`: past so much of the farthest it is of use, what it does falls off. `playersFar`: another player is struck so far off in full (m); farther, in proportion less, for they see no one so far. */
export const SHOT = numbers('shot', { onPlayers: [0, 3], strayWalk: [0, 20], strayRun: [0, 20], fallsFrom: [0, 1], playersFar: [1, 800] })

/** How well each round goes through what is in its way, from 0, a pistol's, which steel stops, to 1, which goes through a car. */
export const PIERCE = numbers('pierce', Object.fromEntries(Object.keys(AMMO).map((k) => [k, [0, 1]])) as unknown as Record<AmmoKind, readonly [number, number]>)
/** Of what lets only `share` of the harm through: so much gets through it with a round that goes through things so well. */
export const pierced = (share: number, pierce: number) => share + (1 - share) * pierce

/** No shot goes farther (m): of the places on the land's roads, nine in ten see no farther than about so along any of them (measured, 2026-12-23), and each square metre looked at has to be here. */
export const RANGE_CAP = 800
/** How far a gun could be of use with the best scope. */
export const mostOf = (g: Pick<Gun, 'range' | 'rangeMost'>) => Math.min(RANGE_CAP, Math.max(g.range, g.rangeMost))
/** What is left of a shot's harm so far off: past half of the farthest it is of use it falls off, to half. */
export const leftAt = (g: Pick<Gun, 'range' | 'rangeMost'>, far: number) => 1 - Math.max(0, Math.min(1, far / Math.max(g.range, g.rangeMost)) - SHOT.fallsFrom)
export const leftOnPlayers = (far: number) => Math.min(1, SHOT.playersFar / Math.max(1, far))

type Strays = Pick<Gun, 'spreadDeg' | 'airMiss'>
/** A shot that misses only for being fired in the air goes so far aside (degrees): past whoever is aimed at from about a metre off on. */
const WIDE_DEG = [presetOf('aside').least, presetOf('aside').most]
numbersAt('aside', { least: [WIDE_DEG, 0, 0, 90], most: [WIDE_DEG, 1, 0, 90] })
const RAD = Math.PI / 180
/** How far aside a shot may go at the most (rad): `stray` times as far as the gun's own; or, fired in the air, wide. */
export const mostAside = (g: Strays, stray: number, isInAir: boolean) => Math.max(g.spreadDeg * stray, isInAir && g.airMiss ? WIDE_DEG[1] : 0) * RAD
/**
 * How far aside one shot goes (rad), more of them near the middle than far out. In the air each goes as the one that is
 * `airMiss` of all shots farther out does from the ground, and those there is none for go wide: so, however far off
 * whoever is aimed at stands, `airMiss` more of all shots miss, till all do.
 */
export function asideOf(g: Strays, stray: number, isInAir: boolean, rnd: () => number) {
  const off = rnd() - rnd()
  const most = g.spreadDeg * stray * RAD
  if (!isInAir || !g.airMiss) return off * most
  const share = 1 - (1 - Math.abs(off)) ** 2 + g.airMiss
  const far = share < 1 ? most * (1 - Math.sqrt(1 - share)) : Math.max(most, (WIDE_DEG[0] + ((WIDE_DEG[1] - WIDE_DEG[0]) * (share - 1)) / g.airMiss) * RAD)
  return off < 0 ? -far : far
}
