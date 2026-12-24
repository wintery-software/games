// What is heard of each gun besides its shot: how it works itself, or is worked by hand, after one; its case, flung out
// and falling on whatever is there; how it is filled, step by step; and its bullet, passing by and striking home. Each
// is one step alone, shared by the guns that work alike. play.ts asks it what is due and when; sound.ts plays it.

import { heightOf, isTree, kindOf } from './kinds'
import { type Grid, isShaped } from './grid'
import { type Ground, stuffOf } from './hear'
import type { GunKind } from './guns'
import { isWetAt } from './walk'

/** The steps, by their files (public/assets/sounds/guns), and how loud each is. */
export const ACTS = {
  'cycle-pistol': 0.8,
  'cycle-rifle': 0.85,
  'cycle-heavy': 0.9,
  'pistol-magazine-out': 0.7,
  'pistol-magazine-in': 0.3,
  'pistol-slide-open': 1,
  'pistol-slide-shut': 0.7,
  'm1911-magazine-out': 0.32,
  'm1911-magazine-in': 0.32,
  'rifle-magazine-out': 0.18,
  'rifle-magazine-in': 0.3,
  'rifle-bolt-open': 0.9,
  'rifle-bolt-shut': 1,
  'marksman-magazine-out': 0.22,
  'marksman-magazine-in': 0.3,
  'heavy-rifle-magazine-out': 0.3,
  'heavy-rifle-magazine-in': 0.38,
  'heavy-rifle-bolt-open': 0.6,
  'heavy-rifle-bolt-shut': 1,
  'bolt-rifle-magazine-out': 0.26,
  'bolt-rifle-magazine-in': 0.3,
  'bolt-rifle-bolt-open': 0.75,
  'bolt-rifle-bolt-shut': 0.55,
  'hunting-rifle-bolt-open': 0.26,
  'hunting-rifle-round-in': 0.34,
  'hunting-rifle-bolt-shut': 0.32,
  'mosin-bolt-open': 0.32,
  'mosin-clip-in': 0.32,
  'mosin-bolt-shut': 0.32,
  'kar98k-bolt-open': 0.28,
  'kar98k-clip-in': 0.32,
  'kar98k-bolt-shut': 0.32,
  'sks-bolt-open': 0.32,
  'sks-clip-in': 0.32,
  'sks-bolt-shut': 0.32,
  'garand-bolt-open': 0.3,
  'garand-clip-in': 0.32,
  'garand-bolt-shut': 0.85,
  'shotgun-shell-in': 0.36,
  'shotgun-pump-open': 1,
  'shotgun-pump-shut': 0.65,
  'revolver-cylinder-open': 0.9,
  'revolver-cases-out': 0.32,
  'revolver-round-in': 0.36,
  'revolver-cylinder-shut': 0.34,
} as const
export type GunAct = keyof typeof ACTS

/**
 * How a gun is heard to be filled: `out`, one after another at once; then `each` for every round put in; and `in`, the
 * last of it just before it can be fired, `racks` with it when there was nothing in the gun. `cycle`: how it works by
 * itself as it fires; or `hand`: how it is opened and shut by hand after a shot, `afterS` on.
 */
export type GunSounds = { cycle?: GunAct; hand?: { open: GunAct; shut: GunAct; afterS: number }; isShell?: true; out: GunAct[]; each?: GunAct; in: GunAct[]; racks?: GunAct[] }

const PISTOL: GunSounds = { cycle: 'cycle-pistol', out: ['pistol-magazine-out'], in: ['pistol-magazine-in'], racks: ['pistol-slide-open', 'pistol-slide-shut'] }
const RIFLE: GunSounds = { cycle: 'cycle-rifle', out: ['rifle-magazine-out'], in: ['rifle-magazine-in'], racks: ['rifle-bolt-open', 'rifle-bolt-shut'] }
const MARKSMAN: GunSounds = { cycle: 'cycle-heavy', out: ['marksman-magazine-out'], in: ['marksman-magazine-in'], racks: ['rifle-bolt-open', 'rifle-bolt-shut'] }
const BOLT = (afterS: number): GunSounds => ({ hand: { open: 'bolt-rifle-bolt-open', shut: 'bolt-rifle-bolt-shut', afterS }, out: ['bolt-rifle-bolt-open', 'bolt-rifle-magazine-out'], in: ['bolt-rifle-magazine-in', 'bolt-rifle-bolt-shut'] })
const CLIP = (of: 'mosin' | 'kar98k', afterS: number): GunSounds => ({ hand: { open: `${of}-bolt-open`, shut: `${of}-bolt-shut`, afterS }, out: [`${of}-bolt-open`], in: [`${of}-clip-in`, `${of}-bolt-shut`] })
/** Every gun's: a new one goes by one of these, or has its own. */
export const GUN_SOUNDS: Record<GunKind, GunSounds> = {
  pistol: PISTOL,
  p320: PISTOL,
  pdp: PISTOL,
  glock18: PISTOL,
  staccato: PISTOL,
  m1911: { ...PISTOL, out: ['m1911-magazine-out'], in: ['m1911-magazine-in'] },
  rimfireRifle: RIFLE,
  mp5: RIFLE,
  vector: RIFLE,
  ar15: RIFLE,
  ddm4: RIFLE,
  mcx: RIFLE,
  ak47: RIFLE,
  sr25: MARKSMAN,
  m14: MARKSMAN,
  svd: MARKSMAN,
  m82: { cycle: 'cycle-heavy', out: ['heavy-rifle-magazine-out'], in: ['heavy-rifle-magazine-in'], racks: ['heavy-rifle-bolt-open', 'heavy-rifle-bolt-shut'] },
  t3x: BOLT(0.45),
  axmc: BOLT(0.62),
  mosin: CLIP('mosin', 0.6),
  kar98k: CLIP('kar98k', 0.545),
  huntingRifle: { hand: { open: 'hunting-rifle-bolt-open', shut: 'hunting-rifle-bolt-shut', afterS: 0.535 }, out: ['hunting-rifle-bolt-open'], each: 'hunting-rifle-round-in', in: ['hunting-rifle-bolt-shut'] },
  shotgun: { hand: { open: 'shotgun-pump-open', shut: 'shotgun-pump-shut', afterS: 0.297 }, isShell: true, out: [], each: 'shotgun-shell-in', in: ['shotgun-pump-open', 'shotgun-pump-shut'] },
  sks: { cycle: 'cycle-rifle', out: ['sks-bolt-open'], in: ['sks-clip-in', 'sks-bolt-shut'] },
  garand: { cycle: 'cycle-heavy', out: ['garand-bolt-open'], in: ['garand-clip-in', 'garand-bolt-shut'] },
  // (Its cases stay in it until it is opened to be filled.)
  revolver: { out: ['revolver-cylinder-open', 'revolver-cases-out'], each: 'revolver-round-in', in: ['revolver-cylinder-shut'] },
}
export const gunSoundsOf = (kind: string | null | undefined): GunSounds | undefined => (GUN_SOUNDS as Record<string, GunSounds>)[kind ?? '']

/** One step that is due, `at` (s) from now; `cases`: so many cases fly out with it; `k`: how loud, to how it is as the gun is filled. */
export type Due = { act: GunAct; at: number; cases?: number; k?: number }
/** How long a step is heard (s). */
export type LongOf = (act: GunAct) => number

/** How long after a gun's last shot its empty clip is heard to fly out (s). */
export const CLIP_OUT_S = 0.13
/** How soon after a shot a gun works by itself; between two steps, at the least; and how soon after the last one it can be fired (s). */
const CYCLE_S = 0.035
const STEP_S = 0.06
const REST_S = 0.08
/** No two rounds are put in nearer to each other than this (s): of a gun filled faster, fewer are heard. */
const ROUND_S = 0.25
/** A gun worked by hand after a shot is a little quieter than one being filled. */
const HAND_K = 0.8

/** After a shot of a gun that fires every `everyS`: it is ready again before the next. */
export function firedOf({ cycle, hand }: GunSounds, everyS: number, longOf: LongOf): Due[] {
  if (cycle) return [{ act: cycle, at: CYCLE_S, cases: 1 }]
  if (!hand) return []
  const { open, shut } = hand
  const room = everyS - REST_S - longOf(open) - longOf(shut) - STEP_S
  const at = Math.max(CYCLE_S, Math.min(hand.afterS, room))
  return [{ act: open, at, cases: 1, k: HAND_K }, { act: shut, at: Math.max(at + STEP_S, Math.min(at + longOf(open) + STEP_S, everyS - REST_S - longOf(shut))), k: HAND_K }]
}

/** A gun filled in `s`, `n` rounds put in; `isEmpty`: there was none in it. */
export function fillingOf({ hand, cycle, out, each, in: last, racks }: GunSounds, s: number, { n, isEmpty }: { n: number; isEmpty: boolean }, longOf: LongOf): Due[] {
  const ends = racks && isEmpty ? [...last, ...racks] : last
  const long = (acts: readonly GunAct[]) => acts.reduce((sum, act) => sum + longOf(act) + STEP_S, 0)
  const [head, tail, most] = [long(out), long(ends), Math.max(0.1, s - REST_S)]
  // (Too little time for all of it: each comes the sooner after the one before.)
  const k = Math.min(1, most / (head + tail))
  const row = (acts: readonly GunAct[], from: number): Due[] => acts.map((act, i) => ({ act, at: from + long(acts.slice(0, i)) * k }))
  const [from, to] = [head * k, most - tail * k]
  const heard = each ? Math.min(n, Math.floor((to - from) / ROUND_S)) : 0
  const all = [...row(out, 0), ...Array.from({ length: heard }, (_, i) => ({ act: each!, at: from + ((to - from) * i) / heard })), ...row(ends, to)]
  // (What neither flings its cases out nor is opened for each has them all in it yet.)
  return cycle || hand ? all : all.map((d) => (d.act === out.at(-1) ? { ...d, cases: n } : d))
}

// ── Its case, and its bullet ──

export type Fell = 'hard' | 'soft' | 'wood' | 'metal' | 'water'
const FELL: Record<Ground, Fell> = { stone: 'hard', asphalt: 'hard', wet: 'hard', glass: 'hard', earth: 'soft', plant: 'soft', dry: 'soft', gravel: 'soft', sand: 'soft', snow: 'soft', wood: 'wood', metal: 'metal', water: 'water' }
/** What a case is heard to do on that ground. (In water a shell is as a case.) */
export const fellOn = (ground: Ground, isShell = false) => (isShell && ground !== 'water' ? (`shell-${FELL[ground] as Exclude<Fell, 'water'>}` as const) : (`case-${FELL[ground]}` as const))
/** How long one falls (s), somewhere between; and how far to the right of the gun it comes down (m). */
export const FALLS_S = [0.42, 0.6] as const
export const FALLS_R = [0.7, 1.4] as const

type Point = { x: number; y: number; z: number }
/** Nearer than this a bullet is heard to pass (m), if it has come so far (m) by then: beside who fires, only the shot is heard. */
const PASS_R = 2.4
const PASS_FROM = 4
/** Where a bullet that ends at `to` passes who hears it, if it does. */
export function passOf(from: Point, to: Point, ear: Point): Point | null {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z]
  const far = Math.hypot(dx, dy, dz)
  if (far <= PASS_FROM) return null
  const t = ((ear.x - from.x) * dx + (ear.y - from.y) * dy + (ear.z - from.z) * dz) / far ** 2
  if (t * far < PASS_FROM || t >= 1) return null
  const at = { x: from.x + dx * t, y: from.y + dy * t, z: from.z + dz * t }
  return Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) < PASS_R ? at : null
}

export type Struck = 'stone' | 'metal' | 'wood' | 'glass' | 'earth' | 'water'
const STRUCK = { stone: 'stone', metal: 'metal', wood: 'wood', glass: 'glass', earth: 'earth', sand: 'earth', plant: 'earth' } as const
/** At so flat an angle at the most, off stone or metal, a bullet flies on (the share of its way that goes into it). */
const GRAZES = 0.34
/** So far on is what it strikes looked for, so often (m); and so many cells down is a tree's, or a car's. */
const BEYOND = [0.04, 0.34, 0.64, 0.94, 1.24, 1.54]
const DOWN = 4
function cellBeyond(grid: Pick<Grid, 'get'>, to: Point, [dx, dy, dz]: readonly [number, number, number]) {
  for (const more of BEYOND) {
    const [x, y, z] = [to.x + dx * more, to.y + dy * more, to.z + dz * more].map(Math.floor)
    for (let down = 0; down < DOWN; down++) {
      const cell = grid.get(x, y - down, z)
      if (cell && (down ? isShaped(cell) || isTree(kindOf(cell)) : to.y + dy * more < y + heightOf(cell))) return cell
      if (cell) break
    }
  }
  return 0
}
/** What of the land a bullet strikes where it ends, and whether it only grazes it; null: it ends in the air. */
export function struckOf(grid: Pick<Grid, 'get' | 'waterY'>, from: Point, to: Point): { of: Struck; isGrazed: boolean } | null {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z]
  const far = Math.hypot(dx, dy, dz)
  if (far < 0.1) return null
  if (grid.waterY && isWetAt(grid as Grid, to.y)) return { of: 'water', isGrazed: false }
  // (It ends at a wall, a trunk or a car as that is drawn: the cell it is held in lies a little farther on, and may be lower.)
  const cell = cellBeyond(grid, to, [dx / far, dy / far, dz / far])
  if (!cell) return null
  const of = STRUCK[stuffOf(cell)]
  const off = (v: number) => Math.abs(v - Math.round(v))
  const into = Math.abs(off(to.x) < off(to.z) ? dx : dz) / far
  return { of, isGrazed: (of === 'stone' || of === 'metal') && into < GRAZES }
}
