// The guns a survivor may buy, and what is loaded in them: those a shop in California may sell over its counter, none
// with more than ten rounds in it. The page and the server go by the same; how a shot goes is horde.ts's (`shoot`).
// Each is made after a real one that sells well, neither the cheapest of its sort nor the dearest: its number is the real
// one's, the maker's name before it is not, so that it is known and no one's trade mark is used.

/**
 * `damage`: of each of its `pellets`; past half of `range` (m) it falls off, to half. `spreadDeg`: how far a shot may
 * stray, standing still. `through`: how many one shot goes through. `holds`: rounds, and `reloadS` to fill it.
 * `hits`: how many shots it lasts. `heard`: how far off a shot is (m).
 * `critical` and `bounty`: as a weapon's (gear.ts).
 */
export type Gun = { is: 'gun'; name: string; kg: number; ammo: AmmoKind; damage: number; pellets: number; range: number; spreadDeg: number; everyS: number; holds: number; reloadS: number; through: number; push: number; hits: number; heard: number; isLong: boolean; critical?: number; bounty?: number }
export type Ammo = { is: 'ammo'; name: string; kg: number; stack: number }

const ammo = (name: string, kg: number, stack: number): Ammo => ({ is: 'ammo', name, kg, stack })
export const AMMO = {
  rimfireRounds: ammo('.22 子弹', 0.0035, 200),
  pistolRounds: ammo('9 mm 子弹', 0.012, 100),
  magnumRounds: ammo('.357 子弹', 0.016, 60),
  shells: ammo('12 号霰弹', 0.045, 40),
  rifleRounds: ammo('.308 子弹', 0.025, 40),
} satisfies Record<string, Ammo>
export type AmmoKind = keyof typeof AMMO

const gun = (name: string, ammo: AmmoKind, o: Omit<Gun, 'is' | 'name' | 'ammo' | 'pellets' | 'through' | 'isLong'> & Partial<Pick<Gun, 'pellets' | 'through' | 'isLong'>>): Gun => ({ is: 'gun', name, ammo, pellets: 1, through: 1, isLong: true, ...o })
export const GUNS = {
  rimfireRifle: gun('Roger 10/22 步枪', 'rimfireRounds', { kg: 2.3, damage: 45, range: 26, spreadDeg: 1.5, everyS: 0.32, holds: 10, reloadS: 2.2, push: 0.2, hits: 900, heard: 18 }),
  pistol: gun('Block 19 手枪', 'pistolRounds', { kg: 0.75, damage: 80, range: 20, spreadDeg: 3, everyS: 0.3, holds: 10, reloadS: 1.7, push: 0.4, hits: 700, heard: 32, isLong: false }),
  revolver: gun('Smyth 686 左轮手枪', 'magnumRounds', { kg: 1.1, damage: 130, range: 22, spreadDeg: 2.5, everyS: 0.6, holds: 6, reloadS: 3, push: 0.8, hits: 800, heard: 38, isLong: false }),
  shotgun: gun('Lemington 870 霰弹枪', 'shells', { kg: 3.3, damage: 32, pellets: 8, range: 14, spreadDeg: 9, everyS: 0.95, holds: 5, reloadS: 3.2, push: 1.6, hits: 500, heard: 42 }),
  huntingRifle: gun('Manchester 70 猎枪', 'rifleRounds', { kg: 3.6, damage: 280, range: 40, spreadDeg: 0.6, everyS: 1.4, holds: 5, reloadS: 3, through: 3, push: 1.2, hits: 500, heard: 50 }),
} satisfies Record<string, Gun>
export type GunKind = keyof typeof GUNS

/** A bullet does far more than any blow (the user, 2026-12-23): the weakest as much as a good blade, a rifle's several times that. A player, who has no more health than ever, and a car, which stands much, take so much of it. */
export const ON_PLAYERS = 0.4
export const ON_CARS = 0.4

/** So many times as far a shot strays from someone walking, and running. */
export const STRAY_WALK = 1.8
export const STRAY_RUN = 3.5
