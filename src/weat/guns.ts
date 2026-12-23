// The guns a survivor may buy, and what is loaded in them: each holds what the real one leaves its maker with (no law
// of California's on how many is kept any more). The page and the server go by the same; how a shot goes is horde.ts's (`shoot`).
// Each is made after a real one that sells well, neither the cheapest of its sort nor the dearest: its number is the real
// one's, the maker's name before it is not, so that it is known and no one's trade mark is used.

/**
 * `damage`: of each of its `pellets`; past half of `range` (m) it falls off, to half. `spreadDeg`: how far a shot may
 * stray, standing still. `through`: how many one shot goes through. `holds`: rounds, and `reloadS` to fill it.
 * `hits`: how many shots it lasts. `heard`: how far off a shot is (m).
 * `feed`: how it is filled: by magazines that come off it, unless told. `isManual`: worked by hand for each round.
 * `critical`, `rending` and `moreXp`: as a weapon's (gear.ts).
 */
export type Gun = { is: 'gun'; name: string; kg: number; ammo: AmmoKind; damage: number; pellets: number; range: number; spreadDeg: number; everyS: number; holds: number; reloadS: number; through: number; push: number; hits: number; heard: number; isLong: boolean; feed: 'magazine' | 'cylinder' | 'tube' | 'internal'; isManual?: boolean; critical?: number; rending?: number; moreXp?: number }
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
} satisfies Record<string, Ammo>
export type AmmoKind = keyof typeof AMMO

const gun = (name: string, ammo: AmmoKind, o: Omit<Gun, 'is' | 'name' | 'ammo' | 'pellets' | 'through' | 'isLong' | 'feed'> & Partial<Pick<Gun, 'pellets' | 'through' | 'isLong' | 'feed'>>): Gun => ({ is: 'gun', name, ammo, pellets: 1, through: 1, isLong: true, feed: 'magazine', ...o })
export const GUNS = {
  rimfireRifle: gun('Roger 10/22 步枪', 'rimfireRounds', { kg: 2.3, damage: 45, range: 26, spreadDeg: 1.5, everyS: 0.32, holds: 10, reloadS: 2.2, push: 0.2, hits: 900, heard: 18 }),
  pistol: gun('Block 19 手枪', 'pistolRounds', { kg: 0.75, damage: 80, range: 20, spreadDeg: 3, everyS: 0.3, holds: 15, reloadS: 1.7, push: 0.4, hits: 700, heard: 32, isLong: false }),
  revolver: gun('Smyth 686 左轮手枪', 'magnumRounds', { kg: 1.1, damage: 130, range: 22, spreadDeg: 2.5, everyS: 0.6, holds: 6, reloadS: 3, push: 0.8, hits: 800, heard: 38, isLong: false, feed: 'cylinder' }),
  shotgun: gun('Lemington 870 霰弹枪', 'shells', { kg: 3.3, damage: 32, pellets: 8, range: 14, spreadDeg: 9, everyS: 0.95, holds: 5, reloadS: 3.2, push: 1.6, hits: 500, heard: 42, feed: 'tube', isManual: true }),
  huntingRifle: gun('Manchester 70 猎枪', 'rifleRounds', { kg: 3.6, damage: 280, range: 40, spreadDeg: 0.6, everyS: 1.4, holds: 5, reloadS: 3, through: 3, push: 1.2, hits: 500, heard: 50, feed: 'internal', isManual: true }),
  // (Its bolt is quick and its magazine is changed whole, but holds only three.)
  t3x: gun('Tikko T3x 猎枪', 'rifleRounds', { kg: 3, damage: 270, range: 44, spreadDeg: 0.4, everyS: 1, holds: 3, reloadS: 1.9, through: 3, push: 1.2, hits: 600, heard: 50, isManual: true }),
  // (A round for each pull of the trigger, as fast as it is pulled: a civilian's.)
  ar15: gun('Holt AR-15 步枪', 'carbineRounds', { kg: 2.9, damage: 135, range: 34, spreadDeg: 1.4, everyS: 0.25, holds: 30, reloadS: 2, push: 0.5, hits: 900, heard: 44 }),
  ak47: gun('Zastova AK-47 步枪', 'shortRifleRounds', { kg: 3.6, damage: 165, range: 30, spreadDeg: 2.4, everyS: 0.3, holds: 30, reloadS: 2.4, through: 2, push: 0.9, hits: 1400, heard: 46 }),
  ddm4: gun('Danyel DDM4 步枪', 'carbineRounds', { kg: 2.9, damage: 145, range: 40, spreadDeg: 0.8, everyS: 0.2, holds: 30, reloadS: 1.7, push: 0.5, hits: 1200, heard: 44 }),
  // (Its round is heavy and slow: hard near by, less far off, and heard about half as far.)
  mcx: gun('Zig MCX 步枪', 'blackoutRounds', { kg: 3.4, damage: 175, range: 28, spreadDeg: 1.1, everyS: 0.22, holds: 30, reloadS: 1.8, push: 0.8, hits: 1200, heard: 24 }),
  mp5: gun('Hekler MP5 冲锋枪', 'pistolRounds', { kg: 2.5, damage: 85, range: 22, spreadDeg: 2, everyS: 0.14, holds: 30, reloadS: 1.6, push: 0.3, hits: 1200, heard: 30 }),
} satisfies Record<string, Gun>
export type GunKind = keyof typeof GUNS

/** A bullet does far more than any blow (the user, 2026-12-23): the weakest as much as a good blade, a rifle's several times that. A player, who has no more health than ever, and a car, which stands much, take so much of it. */
export const ON_PLAYERS = 0.4
export const ON_CARS = 0.4

/** So many times as far a shot strays from someone walking, and running. */
export const STRAY_WALK = 1.8
export const STRAY_RUN = 3.5
