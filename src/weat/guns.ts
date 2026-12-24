// The guns a survivor may buy, and what is loaded in them: each holds what the real one leaves its maker with (no law
// of California's on how many is kept any more). The page and the server go by the same; how a shot goes is horde.ts's (`shoot`).
// Each is made after a real one that sells well, neither the cheapest of its sort nor the dearest: its number and
// the maker's name before it are the real ones only where neither is a trade mark (brands.ts; i18n's names.ts).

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
 * `critical`, `rending` and `moreXp`: as a weapon's (gear.ts).
 */
export type Gun = { is: 'gun'; kg: number; ammo: AmmoKind; damage: number; pellets: number; range: number; rangeMost: number; spreadDeg: number; everyS: number; holds: number; reloadS: number; through: number; push: number; hits: number; heard: number; airMiss: number; isLong: boolean; feed: 'magazine' | 'cylinder' | 'tube' | 'internal' | 'clip'; isManual?: boolean; isAutomatic?: boolean; isOld?: boolean; critical?: number; rending?: number; moreXp?: number }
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
  mauserRounds: ammo(0.0265, 40),
  sniperRounds: ammo(0.045, 30),
  heavyRounds: ammo(0.115, 20),
} satisfies Record<string, Ammo>
export type AmmoKind = keyof typeof AMMO

const gun = (ammo: AmmoKind, o: Omit<Gun, 'is' | 'ammo' | 'pellets' | 'through' | 'airMiss' | 'isLong' | 'feed'> & Partial<Pick<Gun, 'pellets' | 'through' | 'airMiss' | 'isLong' | 'feed'>>): Gun => ({ is: 'gun', ammo, pellets: 1, through: 1, airMiss: 0.5, isLong: true, feed: 'magazine', ...o })
export const GUNS = {
  rimfireRifle: gun('rimfireRounds', { kg: 2.22, damage: 45, range: 70, rangeMost: 135, spreadDeg: 0.45, everyS: 0.16, holds: 10, reloadS: 2.2, push: 0.2, hits: 900, heard: 18 }),
  pistol: gun('pistolRounds', { kg: 0.67, damage: 80, range: 50, rangeMost: 50, spreadDeg: 1.5, everyS: 0.15, holds: 15, reloadS: 1.7, push: 0.4, hits: 700, heard: 32, isLong: false }),
  revolver: gun('magnumRounds', { kg: 1.13, damage: 130, range: 50, rangeMost: 50, spreadDeg: 1.3, everyS: 0.3, holds: 6, reloadS: 3, push: 0.8, hits: 800, heard: 38, isLong: false, feed: 'cylinder' }),
  shotgun: gun('shells', { kg: 3.4, damage: 32, pellets: 8, range: 35, rangeMost: 35, spreadDeg: 4, everyS: 0.95, holds: 5, reloadS: 3.2, push: 1.6, hits: 500, heard: 42, feed: 'tube', isManual: true }),
  huntingRifle: gun('rifleRounds', { kg: 3.06, damage: 280, range: 180, rangeMost: 365, spreadDeg: 0.2, everyS: 2.2, holds: 5, reloadS: 3, through: 3, push: 1.2, hits: 500, heard: 50, feed: 'internal', isManual: true }),
  // (Its bolt is the quickest and its magazine is changed whole, but holds only three.)
  t3x: gun('rifleRounds', { kg: 3, damage: 270, range: 180, rangeMost: 365, spreadDeg: 0.15, everyS: 2, holds: 3, reloadS: 1.9, through: 3, push: 1.2, hits: 600, heard: 50, isManual: true }),
  // (As their soldiers' versions fire, for as long as it is held, at the real ones' rate: the M4's 800 a minute, the M70's 620, the MCX's 850, the M14's 725.
  // Any other that loads itself is as fast as a finger: a quick one's 0.12 to 0.16 s for the lightest, longer the harder it kicks.
  // One whose bolt is worked by hand fires every 2 to 3 s, as a practised shot does with aim taken again.)
  ar15: gun('carbineRounds', { kg: 3.27, damage: 135, range: 300, rangeMost: 500, spreadDeg: 0.2, everyS: 0.075, holds: 30, reloadS: 2, push: 0.5, hits: 900, heard: 44, isAutomatic: true }),
  ak47: gun('shortRifleRounds', { kg: 3.93, damage: 165, range: 300, rangeMost: 350, spreadDeg: 0.32, everyS: 0.097, holds: 30, reloadS: 2.4, through: 2, push: 0.9, hits: 1400, heard: 46, isAutomatic: true }),
  ddm4: gun('carbineRounds', { kg: 2.94, damage: 145, range: 300, rangeMost: 500, spreadDeg: 0.15, everyS: 0.075, holds: 30, reloadS: 1.7, push: 0.5, hits: 1200, heard: 44, isAutomatic: true }),
  // (Its round is heavy and slow: hard near by, less far off, and heard about half as far.)
  mcx: gun('blackoutRounds', { kg: 3.43, damage: 175, range: 90, rangeMost: 180, spreadDeg: 0.35, everyS: 0.07, holds: 30, reloadS: 1.8, push: 0.8, hits: 1200, heard: 24, isAutomatic: true }),
  mp5: gun('pistolRounds', { kg: 3.1, damage: 85, range: 100, rangeMost: 200, spreadDeg: 0.9, everyS: 0.075, holds: 30, reloadS: 1.6, push: 0.3, hits: 1200, heard: 30, isAutomatic: true }),
  // (Cheap for all it holds.)
  p320: gun('pistolRounds', { kg: 0.8, damage: 88, range: 50, rangeMost: 50, spreadDeg: 1.4, everyS: 0.15, holds: 17, reloadS: 1.7, push: 0.45, hits: 700, heard: 32, isLong: false }),
  pdp: gun('pistolRounds', { kg: 0.72, damage: 84, range: 50, rangeMost: 50, spreadDeg: 1.1, everyS: 0.15, holds: 18, reloadS: 1.6, push: 0.4, hits: 800, heard: 32, isLong: false }),
  // (Fires for as long as it is held, as the submachine guns do, all at the real one's rate; and is empty in a moment.)
  glock18: gun('pistolRounds', { kg: 0.67, damage: 80, range: 50, rangeMost: 50, spreadDeg: 3.5, everyS: 0.05, holds: 19, reloadS: 1.6, push: 0.25, hits: 1000, heard: 34, isLong: false, isAutomatic: true }),
  staccato: gun('pistolRounds', { kg: 0.94, damage: 98, range: 50, rangeMost: 50, spreadDeg: 0.8, everyS: 0.12, holds: 17, reloadS: 1.45, push: 0.5, hits: 1300, heard: 32, isLong: false }),
  // (Its bolt goes down and not back: it hardly climbs, as fast as it is. Its round is slow.)
  vector: gun('heavyPistolRounds', { kg: 3.47, damage: 92, range: 50, rangeMost: 100, spreadDeg: 1.1, everyS: 0.05, holds: 30, reloadS: 1.7, push: 0.45, hits: 1100, heard: 32, isAutomatic: true }),
  // (A marksman's: a rifle's round, one after another, through more than one.)
  sr25: gun('rifleRounds', { kg: 4.8, damage: 235, range: 460, rangeMost: 800, spreadDeg: 0.1, everyS: 0.2, holds: 20, reloadS: 2, through: 2, push: 1, hits: 1100, heard: 50 }),
  // (The old soldiers' rifle in a chassis of aluminium: heavy, but it strays half as far as in its old stock of wood.)
  m14: gun('rifleRounds', { kg: 5.1, damage: 225, range: 460, rangeMost: 700, spreadDeg: 0.1, everyS: 0.083, holds: 20, reloadS: 2.4, through: 2, push: 1.1, hits: 1300, heard: 52, isAutomatic: true }),
  svd: gun('longRifleRounds', { kg: 4.3, damage: 260, range: 460, rangeMost: 800, spreadDeg: 0.13, everyS: 0.25, holds: 10, reloadS: 2.2, through: 3, push: 1.2, hits: 1500, heard: 52 }),
  // (A sniper's. The one is all but never wide, its bolt worked by hand; the other goes through nearly anything, as heavy as it is loud.)
  axmc: gun('sniperRounds', { kg: 7.4, damage: 520, range: 500, rangeMost: 1500, spreadDeg: 0.07, everyS: 2.4, holds: 10, reloadS: 2.6, through: 5, push: 2, hits: 900, heard: 60, isManual: true }),
  m82: gun('heavyRounds', { kg: 14.8, damage: 850, range: 500, rangeMost: 1800, spreadDeg: 0.11, everyS: 0.6, holds: 10, reloadS: 3.4, through: 8, push: 3, hits: 800, heard: 80 }),
  // (The old soldiers': plain, heavy and sound; each holds little, and is filled from clips.)
  garand: gun('springfieldRounds', { kg: 4.31, damage: 240, range: 400, rangeMost: 600, spreadDeg: 0.17, everyS: 0.2, holds: 8, reloadS: 1.9, through: 2, push: 1.2, hits: 1200, heard: 52, feed: 'clip', isOld: true }),
  mosin: gun('longRifleRounds', { kg: 4, damage: 300, range: 500, rangeMost: 850, spreadDeg: 0.15, everyS: 3, holds: 5, reloadS: 3, through: 3, push: 1.3, hits: 1500, heard: 54, feed: 'internal', isManual: true, isOld: true }),
  kar98k: gun('mauserRounds', { kg: 3.9, damage: 290, range: 500, rangeMost: 1000, spreadDeg: 0.11, everyS: 2.4, holds: 5, reloadS: 2.2, through: 3, push: 1.2, hits: 1200, heard: 52, feed: 'internal', isManual: true, isOld: true }),
  sks: gun('shortRifleRounds', { kg: 3.85, damage: 165, range: 400, rangeMost: 400, spreadDeg: 0.26, everyS: 0.18, holds: 10, reloadS: 2.6, through: 2, push: 0.9, hits: 1200, heard: 46, feed: 'internal', isOld: true }),
  m1911: gun('heavyPistolRounds', { kg: 1.11, damage: 105, range: 50, rangeMost: 50, spreadDeg: 1.5, everyS: 0.17, holds: 7, reloadS: 1.7, push: 0.6, hits: 900, heard: 32, isLong: false, isOld: true }),
} satisfies Record<string, Gun>
export type GunKind = keyof typeof GUNS
/** How fast the real one's bullet leaves its muzzle (m/s), with the round it is most sold with: how fast it is seen to go. */
export const MUZZLE_V: Record<GunKind, number> = {
  rimfireRifle: 375, pistol: 365, p320: 360, pdp: 355, glock18: 375, staccato: 370, mp5: 400, vector: 280, m1911: 255, revolver: 435, shotgun: 400,
  ar15: 960, ddm4: 950, mcx: 310, ak47: 715, sks: 735, huntingRifle: 820, t3x: 810, sr25: 785, m14: 850, svd: 830, axmc: 880, m82: 850, garand: 850, mosin: 865, kar98k: 760,
}

/** A bullet does far more than any blow (the user, 2026-12-23): the weakest as much as a good blade, a rifle's several times that. A player, who has no more health than ever, and a car, which stands much, take so much of it. */
export const ON_PLAYERS = 0.4
export const ON_CARS = 0.4

/** No shot goes farther (m): of the places on the land's roads, nine in ten see no farther than about so along any of them (measured, 2026-12-23), and each square metre looked at has to be here. */
export const RANGE_CAP = 800
/** How far a gun could be of use with the best scope. */
export const mostOf = (g: Pick<Gun, 'range' | 'rangeMost'>) => Math.min(RANGE_CAP, Math.max(g.range, g.rangeMost))
/** What is left of a shot's harm so far off: past half of the farthest it is of use it falls off, to half. */
export const leftAt = (g: Pick<Gun, 'range' | 'rangeMost'>, far: number) => 1 - Math.max(0, Math.min(1, far / Math.max(g.range, g.rangeMost)) - 0.5)
/** Another player is struck so far off in full (m): farther, in proportion less, for they see no one so far. */
const PLAYERS_FAR = 60
export const leftOnPlayers = (far: number) => Math.min(1, PLAYERS_FAR / Math.max(1, far))

/** So many times as far a shot strays from someone walking, and running. */
export const STRAY_WALK = 1.8
export const STRAY_RUN = 3.5

type Strays = Pick<Gun, 'spreadDeg' | 'airMiss'>
/** A shot that misses only for being fired in the air goes so far aside (degrees): past whoever is aimed at from about a metre off on. */
const WIDE_DEG = [20, 32] as const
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
