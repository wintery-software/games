// The guns a survivor may buy, and what is loaded in them: each holds what the real one leaves its maker with (no law
// of California's on how many is kept any more). The page and the server go by the same; how a shot goes is horde.ts's (`shoot`).
// Each is made after a real one that sells well, neither the cheapest of its sort nor the dearest: its number is the real
// one's, the maker's name before it is not (brands.ts).

import { nameOf } from './brands'

/**
 * `damage`: of each of its `pellets`; past half of `range` (m) it falls off, to half. `spreadDeg`: how far a shot may
 * stray, standing still. `through`: how many one shot goes through. `holds`: rounds, and `reloadS` to fill it.
 * `hits`: how many shots it lasts. `heard`: how far off a shot is (m).
 * `feed`: how it is filled: by magazines that come off it, unless told. `isManual`: worked by hand for each round.
 * `critical`, `rending` and `moreXp`: as a weapon's (gear.ts). `bursts`: how often it bursts in the hand as it is fired (`BURST`).
 */
export type Gun = { is: 'gun'; name: string; kg: number; ammo: AmmoKind; damage: number; pellets: number; range: number; spreadDeg: number; everyS: number; holds: number; reloadS: number; through: number; push: number; hits: number; heard: number; isLong: boolean; feed: 'magazine' | 'cylinder' | 'tube' | 'internal'; isManual?: boolean; critical?: number; rending?: number; moreXp?: number; bursts?: number }
export type Ammo = { is: 'ammo'; name: string; kg: number; stack: number }

const ammo = (name: string, kg: number, stack: number): Ammo => ({ is: 'ammo', name, kg, stack })
export const AMMO = {
  rimfireRounds: ammo('.22 子弹', 0.0035, 200),
  pistolRounds: ammo('9 mm 子弹', 0.012, 100),
  magnumRounds: ammo('.357 子弹', 0.016, 60),
  shells: ammo('12 号霰弹', 0.045, 40),
  rifleRounds: ammo('.308 子弹', 0.025, 40),
  carbineRounds: ammo('.223 子弹', 0.012, 90),
  shortRifleRounds: ammo('7.62 × 39 子弹', 0.016, 90),
  blackoutRounds: ammo('.300 BLK 子弹', 0.017, 90),
  heavyPistolRounds: ammo('.45 子弹', 0.021, 100),
  longRifleRounds: ammo('7.62 × 54R 子弹', 0.023, 40),
  sniperRounds: ammo('.338 子弹', 0.045, 30),
  heavyRounds: ammo('.50 子弹', 0.115, 20),
} satisfies Record<string, Ammo>
export type AmmoKind = keyof typeof AMMO

const gun = (name: string, ammo: AmmoKind, o: Omit<Gun, 'is' | 'name' | 'ammo' | 'pellets' | 'through' | 'isLong' | 'feed'> & Partial<Pick<Gun, 'pellets' | 'through' | 'isLong' | 'feed'>>): Gun => ({ is: 'gun', name, ammo, pellets: 1, through: 1, isLong: true, feed: 'magazine', ...o })
export const GUNS = {
  rimfireRifle: gun(`${nameOf('Ruger')} 10/22 步枪`, 'rimfireRounds', { kg: 2.3, damage: 45, range: 26, spreadDeg: 1.5, everyS: 0.32, holds: 10, reloadS: 2.2, push: 0.2, hits: 900, heard: 18 }),
  pistol: gun(`${nameOf('Glock')} 19 手枪`, 'pistolRounds', { kg: 0.75, damage: 80, range: 20, spreadDeg: 3, everyS: 0.3, holds: 15, reloadS: 1.7, push: 0.4, hits: 700, heard: 32, isLong: false }),
  revolver: gun(`${nameOf('Smith & Wesson')} 686 左轮手枪`, 'magnumRounds', { kg: 1.1, damage: 130, range: 22, spreadDeg: 2.5, everyS: 0.6, holds: 6, reloadS: 3, push: 0.8, hits: 800, heard: 38, isLong: false, feed: 'cylinder' }),
  shotgun: gun(`${nameOf('Remington')} 870 霰弹枪`, 'shells', { kg: 3.3, damage: 32, pellets: 8, range: 14, spreadDeg: 9, everyS: 0.95, holds: 5, reloadS: 3.2, push: 1.6, hits: 500, heard: 42, feed: 'tube', isManual: true }),
  huntingRifle: gun(`${nameOf('Winchester')} 70 猎枪`, 'rifleRounds', { kg: 3.6, damage: 280, range: 40, spreadDeg: 0.6, everyS: 1.4, holds: 5, reloadS: 3, through: 3, push: 1.2, hits: 500, heard: 50, feed: 'internal', isManual: true }),
  // (Its bolt is quick and its magazine is changed whole, but holds only three.)
  t3x: gun(`${nameOf('Tikka')} T3x 猎枪`, 'rifleRounds', { kg: 3, damage: 270, range: 44, spreadDeg: 0.4, everyS: 1, holds: 3, reloadS: 1.9, through: 3, push: 1.2, hits: 600, heard: 50, isManual: true }),
  // (A round for each pull of the trigger, as fast as it is pulled: a civilian's.)
  ar15: gun(`${nameOf('Colt')} AR-15 步枪`, 'carbineRounds', { kg: 2.9, damage: 135, range: 34, spreadDeg: 1.4, everyS: 0.25, holds: 30, reloadS: 2, push: 0.5, hits: 900, heard: 44 }),
  ak47: gun(`${nameOf('Zastava')} AK-47 步枪`, 'shortRifleRounds', { kg: 3.6, damage: 165, range: 30, spreadDeg: 2.4, everyS: 0.3, holds: 30, reloadS: 2.4, through: 2, push: 0.9, hits: 1400, heard: 46 }),
  ddm4: gun(`${nameOf('Daniel Defense')} DDM4 步枪`, 'carbineRounds', { kg: 2.9, damage: 145, range: 40, spreadDeg: 0.8, everyS: 0.2, holds: 30, reloadS: 1.7, push: 0.5, hits: 1200, heard: 44 }),
  // (Its round is heavy and slow: hard near by, less far off, and heard about half as far.)
  mcx: gun(`${nameOf('SIG Sauer')} MCX 步枪`, 'blackoutRounds', { kg: 3.4, damage: 175, range: 28, spreadDeg: 1.1, everyS: 0.22, holds: 30, reloadS: 1.8, push: 0.8, hits: 1200, heard: 24 }),
  mp5: gun(`${nameOf('Heckler & Koch')} MP5 冲锋枪`, 'pistolRounds', { kg: 2.5, damage: 85, range: 22, spreadDeg: 2, everyS: 0.14, holds: 30, reloadS: 1.6, push: 0.3, hits: 1200, heard: 30 }),
  // (Cheap for all it holds, and known to go off when it should not: it bursts in the hand now and then.)
  p320: gun(`${nameOf('SIG Sauer')} P320 手枪`, 'pistolRounds', { kg: 0.83, damage: 88, range: 21, spreadDeg: 2.8, everyS: 0.27, holds: 17, reloadS: 1.7, push: 0.45, hits: 700, heard: 32, isLong: false, bursts: 0.01 }),
  // (Small: light, soon filled and not heard so far, but it holds little and strays.)
  p365: gun(`${nameOf('SIG Sauer')} P365 手枪`, 'pistolRounds', { kg: 0.5, damage: 79, range: 15, spreadDeg: 4, everyS: 0.28, holds: 10, reloadS: 1.35, push: 0.35, hits: 600, heard: 26, isLong: false }),
  pdp: gun(`${nameOf('Walther')} PDP 手枪`, 'pistolRounds', { kg: 0.7, damage: 84, range: 24, spreadDeg: 2, everyS: 0.26, holds: 18, reloadS: 1.6, push: 0.4, hits: 800, heard: 32, isLong: false }),
  // (Fires for as long as it is held, faster than any other, and is empty in a moment.)
  glock18: gun(`${nameOf('Glock')} 18 全自动手枪`, 'pistolRounds', { kg: 0.75, damage: 80, range: 17, spreadDeg: 6, everyS: 0.08, holds: 17, reloadS: 1.6, push: 0.25, hits: 1000, heard: 34, isLong: false }),
  staccato: gun(`${nameOf('Staccato')} 2011 手枪`, 'pistolRounds', { kg: 0.94, damage: 98, range: 27, spreadDeg: 1.3, everyS: 0.2, holds: 17, reloadS: 1.45, push: 0.5, hits: 1300, heard: 32, isLong: false }),
  // (Its bolt goes down and not back: it hardly climbs, as fast as it is. Its round is slow.)
  vector: gun(`${nameOf('KRISS')} Vector 冲锋枪`, 'heavyPistolRounds', { kg: 2.7, damage: 92, range: 19, spreadDeg: 2.4, everyS: 0.1, holds: 25, reloadS: 1.7, push: 0.45, hits: 1100, heard: 32 }),
  // (A marksman's: a rifle's round, one after another, through more than one.)
  sr25: gun(`${nameOf('Knight’s Armament')} SR-25 精确射手步枪`, 'rifleRounds', { kg: 4.4, damage: 235, range: 48, spreadDeg: 0.5, everyS: 0.36, holds: 20, reloadS: 2, through: 2, push: 1, hits: 1100, heard: 50 }),
  m14: gun(`${nameOf('Springfield Armory')} M14 精确射手步枪`, 'rifleRounds', { kg: 4.2, damage: 225, range: 42, spreadDeg: 1, everyS: 0.32, holds: 20, reloadS: 2.4, through: 2, push: 1.1, hits: 1300, heard: 52 }),
  svd: gun(`${nameOf('Dragunov')} SVD 精确射手步枪`, 'longRifleRounds', { kg: 4.3, damage: 260, range: 46, spreadDeg: 0.8, everyS: 0.42, holds: 10, reloadS: 2.2, through: 3, push: 1.2, hits: 1500, heard: 52 }),
  // (A sniper's. The one is all but never wide, its bolt worked by hand; the other goes through nearly anything, as heavy as it is loud.)
  axmc: gun(`${nameOf('Accuracy International')} AXMC 狙击枪`, 'sniperRounds', { kg: 6.8, damage: 520, range: 60, spreadDeg: 0.15, everyS: 1.2, holds: 10, reloadS: 2.6, through: 5, push: 2, hits: 900, heard: 60, isManual: true }),
  m82: gun(`${nameOf('Barrett')} M82 狙击枪`, 'heavyRounds', { kg: 14, damage: 850, range: 65, spreadDeg: 0.5, everyS: 0.9, holds: 10, reloadS: 3.4, through: 8, push: 3, hits: 800, heard: 80 }),
} satisfies Record<string, Gun>
export type GunKind = keyof typeof GUNS

/** A bullet does far more than any blow (the user, 2026-12-23): the weakest as much as a good blade, a rifle's several times that. A player, who has no more health than ever, and a car, which stands much, take so much of it. */
export const ON_PLAYERS = 0.4
export const ON_CARS = 0.4

/**
 * A gun that bursts in the hand: so much health lost, never all that is left; so much of all it lasts worn at once; its
 * magazine blown out, with the rounds still in it back in the pack; and any zombie so near (m) thrown back, so hard.
 */
export const BURST = { harm: 8, wears: 0.08, r: 1.8, force: 0.35, heard: 45 }

/** So many times as far a shot strays from someone walking, and running. */
export const STRAY_WALK = 1.8
export const STRAY_RUN = 3.5
