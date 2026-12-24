// What of the land is drawn finer than its cells (scripts/weat_fine.py): the true edges of what covers the ground and
// the roofs, the lines painted on it, its slope, the walls of its buildings with their windows and balconies, roofs
// that slope, and small things that stand about. All of it lies over the land's own cells, and each part
// is there only while the cells it lies over are: they alone are walked on, dug and built against.

import { Color } from 'three'

import { CHUNK } from './grid'
import { toneOf } from './kinds'
import { hash } from './land'
import type { WallHarm } from './ruin'

/** The tiles it is laid with (tiles.ts), in the order the file knows them by. */
export const FINE_TILES = ['smooth', 'lawn', 'grit', 'flags', 'bond', 'slats', 'pane', 'ribs', 'shingle', 'clay', 'solar'] as const
export type FineTile = (typeof FINE_TILES)[number]
/** How much of a wall one tile covers (m); those not here are stretched over all of a face. */
const TILE_M: Partial<Record<FineTile, number>> = { bond: 2, slats: 1, ribs: 1 }

/** A colour of the land's own, and the tile it is laid with. */
export type Tone = { color: readonly [r: number, g: number, b: number]; tile: FineTile }
export const tonesFrom = (list: readonly [string, number][]): Tone[] => list.map(([c, tile]) => ({ color: new Color(c).toArray() as [number, number, number], tile: FINE_TILES[tile] }))

/** A piece of a cell's top, by its corners (x and z by turns, from the cell's own corner); or of what is painted on it. */
export type Patch = { tone: number; isPaint: boolean; at: number[] }
const PIECES = ['blank', 'window', 'narrow', 'glass', 'balcony', 'shop', 'louvre', 'garage', 'door', 'gate', 'panel', 'open', 'ribbon', 'fins', 'dock', 'sash', 'hangar', 'blades'] as const
/** A storey's height of one bay of a wall: from its left foot to its right one, as it is seen from outside. */
type Piece = { kind: (typeof PIECES)[number]; /** Drawn with another square: here it only covers cells. */ isElsewhere: boolean; tone: number; trim: number; flags: number; ax: number; az: number; bx: number; bz: number; y: number; h: number; /** The open sides of the cells it covers, x, z and which side by turns. */ over: number[]; /** A way in that is shut (shut.ts). */ isShut?: boolean; /** A garage or a dock that leads somewhere (shut.ts): its shutter goes up (gateModel.ts), and is not drawn here. */ isWayIn?: boolean; /** What a war has done to it (ruin.ts). */ harm?: WallHarm }
type Box = { x: number; z: number; y: number; w: number; d: number; h: number; tone: number; turn: number; under: [x: number, y: number, z: number] }
/** A face that lies as it likes, a roof's slope or a wall under it: its corners (x, y, z, and where in its tile each is), and the cell it is there with. */
type Slope = { tone: number; under: [x: number, y: number, z: number]; at: number[]; uv: number[] }
export type FineSquare = { /** How high the ground is at its cells' corners (0: not known). */ high: Float32Array | null; /** The same of the bridges over it, on as few grids as hold them all. */ over?: readonly Float32Array[]; tops: Map<number, Patch[]>; pieces: Piece[]; boxes: Box[]; slopes: Slope[] }

const HAS = { parapet: 1, infill: 2, belt: 4, ground: 8, awning: 16, innerA: 32, innerB: 64, solid: 128 }
const STEP = 80
/** The sides of a cell in the file's order: +x, +z, -x, -z. */
export const topKey = (x: number, z: number, y: number) => (((x & 15) << 4) | (z & 15)) * 256 + y * 2

/** One square's, out of the file (scripts/weat_fine.py). */
export function readFine(b: Uint8Array): FineSquare | null {
  if (!b.length) return null
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let i = 1
  let high: Float32Array | null = null
  const over: Float32Array[] = []
  for (let bit = 0; bit < 8; bit++) {
    if (!(b[0] & (1 << bit))) continue
    const grid = Float32Array.from({ length: (CHUNK + 1) ** 2 }, (_, j) => v.getUint16(i + j * 2, true) / 256)
    i += (CHUNK + 1) ** 2 * 2
    if (bit) over.push(grid)
    else high = grid
  }
  const count = () => v.getUint16((i += 2) - 2, true)
  const tops = new Map<number, Patch[]>()
  for (let n = count(); n > 0; n--) {
    const [at, y2, many] = [b[i], b[i + 1], b[i + 2]]
    i += 3
    tops.set(at * 256 + y2, Array.from({ length: many }, () => {
      const [tone, corners] = [b[i], b[i + 1] & 127]
      const patch = { tone, isPaint: b[i + 1] > 127, at: Array.from({ length: corners * 2 }, (_, j) => b[i + 2 + j] / STEP - 1) }
      i += 2 + corners * 2
      return patch
    }))
  }
  const pieces = Array.from({ length: count() }, (): Piece => {
    const at = (j: number) => v.getInt16(i + 4 + j * 2, true) / STEP
    const n = b[i + 14]
    const piece = { kind: PIECES[b[i] & 127], isElsewhere: b[i] > 127, tone: b[i + 1], trim: b[i + 2], flags: b[i + 3], ax: at(0), az: at(1), bx: at(2), bz: at(3), y: b[i + 12], h: b[i + 13], over: Array.from({ length: n * 3 }, (_, j) => b[i + 15 + j] - (j % 3 < 2 ? 64 : 0)) }
    i += 15 + n * 3
    return piece
  })
  const boxes = Array.from({ length: count() }, (): Box => {
    const box = { x: v.getInt16(i, true) / STEP, z: v.getInt16(i + 2, true) / STEP, y: v.getUint16(i + 4, true) / 256, w: b[i + 6] / 16, d: b[i + 7] / 16, h: b[i + 8] / 16, tone: b[i + 9], turn: (b[i + 10] / 256) * Math.PI, under: [b[i + 11], b[i + 12], b[i + 13]] as Box['under'] }
    i += 14
    return box
  })
  const slopes = Array.from({ length: count() }, (): Slope => {
    const n = b[i + 1]
    const slope: Slope = { tone: b[i], under: [b[i + 2], b[i + 3], b[i + 4]], at: [], uv: [] }
    i += 5
    for (let j = 0; j < n; j++, i += 8) {
      slope.at.push(v.getInt16(i, true) / STEP, v.getUint16(i + 2, true) / 256, v.getInt16(i + 4, true) / STEP)
      slope.uv.push(b[i + 6] / 255, b[i + 7] / 255)
    }
    return slope
  })
  return { high, over, tops, pieces, boxes, slopes }
}

/** How far the middle of a cell's top may be drawn from its own height (m), for the surface there to be its. */
const OFF_MOST = 0.6
/** The same at an edge of a cell of the square beside, of which only that edge is known. */
const OFF_EDGE = 1

/** The surfaces of a square, as its cells' corners have them: the ground, and the bridges over it. */
const gridsOf = (square: FineSquare) => (square.high ? [square.high, ...(square.over ?? [])] : (square.over ?? []))
const knownAt = (grid: Float32Array, i: number, k: number) => (i >= 0 && k >= 0 && i <= CHUNK && k <= CHUNK ? grid[i * (CHUNK + 1) + k] : 0)
/** A corner farther from a cell's own height than this (m) is another's: there is a wall between them. */
const CORNER_MOST = 1.6
/** The same, as a cell at `y` has it; 0: it does not know it. */
const cornerFor = (grid: Float32Array, i: number, k: number, y: number) => {
  const h = knownAt(grid, i, k)
  return Math.abs(h - y) <= CORNER_MOST ? h : 0
}

/** How high a cell (i, k) is drawn at a place over it, or a little beside it; a corner that is not known (beside what is flat) is `y` high. */
function heightOn(grid: Float32Array, i: number, k: number, x: number, z: number, y: number) {
  const of = (i: number, k: number, isSure: boolean) => {
    const [u, w] = [Math.max(0, Math.min(1, x - i)), Math.max(0, Math.min(1, z - k))]
    let sum = 0
    for (const [a, b, share] of [[0, 0, (1 - u) * (1 - w)], [1, 0, u * (1 - w)], [0, 1, (1 - u) * w], [1, 1, u * w]]) {
      if (share < 1e-6) continue
      const corner = cornerFor(grid, i + a, k + b, y)
      if (!corner && isSure) return null
      sum += (corner || y) * share
    }
    return sum
  }
  // (What lies over its edge lies on the cell beside it, where that is of one surface with it.)
  const [ci, ck] = [Math.floor(x), Math.floor(z)]
  const isBeside = x < i || z < k || x > i + 1 || z > k + 1
  return (isBeside ? of(ci, ck, true) : null) ?? of(i, k, false)!
}

/** The surface that a cell's top at `y` is of; null: none is known there. */
function surfaceOf(square: FineSquare, i: number, k: number, y: number) {
  let best: { grid: Float32Array; known: number; off: number } | null = null
  for (const grid of gridsOf(square)) {
    const corners = [cornerFor(grid, i, k, y), cornerFor(grid, i + 1, k, y), cornerFor(grid, i, k + 1, y), cornerFor(grid, i + 1, k + 1, y)].filter((h) => h)
    if (!corners.length) continue
    const off = Math.abs(corners.reduce((a, b) => a + b, 0) + y * (4 - corners.length) - y * 4) / 4
    // (A cell beside a bridge has corners of it too: it is of the one that knows the most of it.)
    if (off <= OFF_MOST && (!best || corners.length > best.known || (corners.length === best.known && off < best.off))) best = { grid, known: corners.length, off }
  }
  return best?.grid ?? null
}

/**
 * How high a cell's top is drawn at a place in a square (from its corner), where the cell has it at `y`; null where no
 * slope of it is known. `of`: which cell's, where the place lies on its edge or beside it. Two cells of one surface say
 * the same along the edge between them, those of another square too.
 */
export function slopeAt(square: FineSquare | null, x: number, z: number, y: number, of: readonly [number, number] = [Math.floor(x), Math.floor(z)]): number | null {
  if (!square) return null
  const [i, k] = of
  if (i >= 0 && k >= 0 && i < CHUNK && k < CHUNK) {
    const grid = surfaceOf(square, i, k, y)
    return grid && heightOn(grid, i, k, x, z, y)
  }
  let best: number | null = null
  for (const grid of gridsOf(square)) {
    const at = heightOn(grid, Math.max(0, Math.min(CHUNK - 1, i)), Math.max(0, Math.min(CHUNK - 1, k)), Math.max(0, Math.min(CHUNK, x)), Math.max(0, Math.min(CHUNK, z)), y)
    if (at !== y && Math.abs(at - y) <= OFF_EDGE && (best === null || Math.abs(at - y) < Math.abs(best - y))) best = at
  }
  return best
}
/** How high the ground lies in the middle of a cell of a square; null: not known. */
export function middleOf(square: FineSquare | null, i: number, k: number): number | null {
  if (!square?.high) return null
  const corners = [knownAt(square.high, i, k), knownAt(square.high, i + 1, k), knownAt(square.high, i, k + 1), knownAt(square.high, i + 1, k + 1)]
  return corners.every((h) => h) ? corners.reduce((a, b) => a + b, 0) / 4 : null
}

/** How high the ground of a square is as it was made: as most of its corners are, or lower, by a ramp down from it; 0 where none is known. */
export function groundOf(square: FineSquare | null) {
  const known = square?.high?.filter((y) => y > 0).sort()
  return known?.length ? known[Math.floor(known.length * 0.9)] : 0
}

/** Draws a face: its four corners (from the lower left, round to the upper left), the way it faces, and where in its tile each corner is. */
export type Face = (at: readonly number[], n: readonly [number, number, number], tone: Tone, uv: readonly number[], variant: number, k: number) => void

const FULL = [0, 0, 1, 0, 1, 1, 0, 1]

// ── What a war has done to a wall ──

const plain = (c: string): Tone => ({ color: new Color(c).toArray() as [number, number, number], tile: 'smooth' })
const SOOT = plain('#1d1a18')
/** What is seen through a window with no glass in it, and through one that burnt out. */
const HOLLOW = plain('#121417')
const BURNT_OUT = plain('#0a0908')
const PLANKS = ['#8f7048', '#a5845a', '#785b3a', '#97794f'].map(plain)
const PLYWOOD = ['#a88d62', '#9a7f56'].map(plain)
const SHOT = plain('#25221f')
const CHIPPED = plain('#b9b2a4')
const PAINTS = ['#b3261e', '#e6e2d8', '#1c1c1f'].map(plain)
const sooty = new Map<Tone, Tone[]>()
/** A tone with so much soot on it (0 to 1). */
function sooted(t: Tone, k: number): Tone {
  const step = Math.round(k * 6)
  if (!step) return t
  let all = sooty.get(t)
  if (!all) sooty.set(t, (all = []))
  return (all[step] ??= { tile: t.tile, color: t.color.map((v, i) => v + (SOOT.color[i] - v) * Math.min(0.94, (step / 6) * 1.05)) as [number, number, number] })
}
/** Letters as a spray can has them, on five rows of three (a space: two). */
const LETTERS: Record<string, string> = { A: '010101111101101', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111', N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', '3': '110001010001110' }
/** The names of the tones a wall's own parts are in, by their places in the land's. */
export type Trims = { glass: Tone; coping: Tone; louvre: Tone; shutter: Tone; frame: Tone; metal: Tone; bronze: Tone; bay: Tone }

/** Whether a cell a piece covers, at a height, is open from the first: a way in, and the air over the edge of a floor of parked cars. */
const isOpen = (p: Piece, y: number) => p.kind === 'door' || p.kind === 'gate' || (p.kind === 'open' && y > p.y && y < p.y + p.h - 1)

/** Whether the cells a piece covers are all the land's own still. */
export const isWhole = (p: Piece, get: (x: number, y: number, z: number) => number, x0: number, z0: number) => {
  for (let i = 0; i < p.over.length; i += 3) for (let y = p.y; y < p.y + p.h; y++) if (!toneOf(get(x0 + p.over[i], y, z0 + p.over[i + 1])) && !isOpen(p, y)) return false
  return true
}

/** How far a window stands back in its wall, and how thick a frame is (m). */
const BACK = 0.16
const FRAME = 0.09
const PARAPET_H = 0.75
const COPING_H = 0.1
/** How far a finely drawn wall goes up over its roof. */
export const OVER_ROOF_H = PARAPET_H + COPING_H

/** How deep the sides of a way in go. */
const DOOR_DEEP = 0.9

/** Whether a door is a single leaf of metal in the wall, not leaves of glass. */
export const isSolid = (p: Piece) => p.kind === 'door' && (p.flags & HAS.solid) !== 0

/** What of a way in is open, from its left foot (m): from and to, from how high and how high; null: it is none. */
export function openingOf(p: Piece): { from: number; to: number; foot: number; top: number } | null {
  const W = Math.hypot(p.bx - p.ax, p.bz - p.az)
  if (isSolid(p)) {
    const w = Math.min(1.1, W - 0.3)
    return { from: (W - w) / 2, to: (W + w) / 2, foot: 0, top: Math.min(2.1, p.h - 0.4) }
  }
  if (p.kind === 'door') {
    const all = Math.max(W - 0.4, W * 0.88) - Math.min(0.4, W * 0.12)
    // (In a narrow one hardly any glass is left beside it: it is still as wide as who goes in.)
    const w = Math.min(1.5, Math.max(all * 0.6, Math.min(0.8, all - 0.12)))
    return { from: (W - w) / 2, to: (W + w) / 2, foot: 0, top: Math.min(2.1, p.h - 0.4) }
  }
  if (p.kind === 'gate') return { from: 0, to: W, foot: 0, top: Math.min(p.h - 0.35, 3.1) }
  if (p.kind === 'garage') return { from: 0.1, to: W - 0.1, foot: 0, top: p.h > 5 ? p.h - 1.1 : Math.min(p.h - 0.3, 3.6) }
  if (p.kind === 'dock') return { from: (W - 2.7) / 2, to: (W + 2.7) / 2, foot: 1.1, top: Math.min(p.h - 0.2, 3.8) }
  return null
}

/** Where the glass of a piece is, from its left foot (m), as `drawPiece` puts it: from and to, from how high and how high, and how far it stands back; null: it has none. */
export function windowOf(p: Piece): { from: number; to: number; foot: number; top: number; back: number } | null {
  const W = Math.hypot(p.bx - p.ax, p.bz - p.az)
  const sill = p.h > 3 ? 1 : 0.75
  const middle = (w: number) => ({ from: (W - w) / 2, to: (W + w) / 2 })
  if (p.kind === 'window') return { ...middle(Math.min(2.2, W * 0.62)), foot: sill, top: p.h - 0.45, back: BACK }
  if (p.kind === 'narrow') return { ...middle(Math.min(0.95, W * 0.6)), foot: sill, top: p.h - 0.45, back: BACK }
  if (p.kind === 'sash') return { ...middle(Math.min(1.15, W * 0.6)), foot: 0.8, top: Math.min(p.h - 0.4, 2.9), back: 0.1 }
  if (p.kind === 'glass') return { from: 0, to: W, foot: 0.3, top: p.h - 0.35, back: 0.1 }
  if (p.kind === 'ribbon') return { from: 0, to: W, foot: sill, top: p.h - 0.5, back: 0.12 }
  if (p.kind === 'fins') return { from: 0, to: W, foot: 0.5, top: p.h - 0.1, back: 0.06 }
  if (p.kind === 'blades') return { from: 0, to: W, foot: 0.35, top: p.h, back: 0.06 }
  if (p.kind === 'balcony') return { from: Math.min(0.35, W * 0.12), to: Math.max(W - 0.35, W * 0.88), foot: 0, top: p.h - 0.5, back: 0.35 }
  if (p.kind === 'shop') return { from: Math.min(0.45, W * 0.14), to: Math.max(W - 0.45, W * 0.86), foot: p.flags & HAS.ground ? 0.12 : 0.35, top: p.h - 0.55, back: 0.22 }
  return null
}

/** Draws one piece of a wall, `x0` and `z0` being its square's corner. */
export function drawPiece(face: Face, p: Piece, tones: readonly Tone[], trims: Trims, x0: number, z0: number) {
  const { harm } = p
  const soot = harm?.soot ?? 0
  const [wall, frame] = [sooted(tones[p.tone], soot * 0.8), sooted(tones[p.trim], soot)]
  const W = Math.hypot(p.bx - p.ax, p.bz - p.az)
  const [ux, uz] = [(p.bx - p.ax) / W, (p.bz - p.az) / W]
  const [nx, nz] = [-uz, ux]
  const [X, Z] = [x0 + p.ax, z0 + p.az]
  const seed = hash(Math.round(X * 7 + p.bx * 3), Math.round(Z * 7) + p.y * 131)
  const at = (u: number, v: number, o: number) => [X + ux * u + nx * o, p.y + v, Z + uz * u + nz * o]
  const has = (flag: number) => (p.flags & flag) !== 0
  const front = (u0: number, u1: number, v0: number, v1: number, o: number, t: Tone, variant = 0, k = 1) => {
    if (u1 - u0 < 0.01 || v1 - v0 < 0.01) return
    const m = TILE_M[t.tile]
    if (!m) return face([...at(u0, v0, o), ...at(u1, v0, o), ...at(u1, v1, o), ...at(u0, v1, o)], [nx, 0, nz], t, FULL, variant, k)
    for (let a = u0; a < u1 - 0.001; ) {
      const b = Math.min(u1, (Math.floor(a / m + 0.001) + 1) * m)
      for (let c = v0; c < v1 - 0.001; ) {
        const d = Math.min(v1, (Math.floor((p.y + c) / m + 0.001) + 1) * m - p.y)
        const [s0, s1] = [(a / m) % 1, (a / m) % 1 + (b - a) / m]
        const [t0, t1] = [((p.y + c) / m) % 1, (((p.y + c) / m) % 1) + (d - c) / m]
        face([...at(a, c, o), ...at(b, c, o), ...at(b, d, o), ...at(a, d, o)], [nx, 0, nz], t, [s0, t0, s1, t0, s1, t1, s0, t1], variant, k)
        c = d
      }
      a = b
    }
  }
  const lid = (u0: number, u1: number, o0: number, o1: number, v: number, t: Tone) => face([...at(u0, v, o1), ...at(u1, v, o1), ...at(u1, v, o0), ...at(u0, v, o0)], [0, 1, 0], t, FULL, 0, 1)
  /** The side across a wall at `u`, to the right (1) or to the left (-1). */
  const side = (u: number, o0: number, o1: number, v0: number, v1: number, way: 1 | -1, t: Tone) => {
    const [a, b] = way > 0 ? [o1, o0] : [o0, o1]
    face([...at(u, v0, a), ...at(u, v0, b), ...at(u, v1, b), ...at(u, v1, a)], [ux * way, 0, uz * way], t, FULL, 0, 1)
  }
  const block = (u0: number, u1: number, v0: number, v1: number, o0: number, o1: number, t: Tone) => (front(u0, u1, v0, v1, o1, t), lid(u0, u1, o0, o1, v1, t), side(u0, o0, o1, v0, v1, -1, t), side(u1, o0, o1, v0, v1, 1, t))
  /** The wall round an opening, and the opening's own sides. */
  const round = (u0: number, u1: number, v0: number, v1: number, back: number, t = wall) => {
    front(0, u0, 0, p.h, 0, wall)
    front(u1, W, 0, p.h, 0, wall)
    front(u0, u1, 0, v0, 0, wall)
    front(u0, u1, v1, p.h, 0, wall)
    side(u0, -back, 0, v0, v1, 1, t)
    side(u1, -back, 0, v0, v1, -1, t)
    lid(u0, u1, -back, 0, Math.max(v0, 0.01), t)
  }
  /** Glass in its frame, in so many lights across, with a bar at so much of its height (0: none). */
  const pane = (u0: number, u1: number, v0: number, v1: number, back: number, across: number, bar: number, isLit = seed < 0.36) => {
    if (harm?.isDark) isLit = false
    if (harm && harm.glass !== 'whole' && u1 - u0 > 0.5) return ruined(harm, u0, u1, v0, v1, back)
    front(u0, u1, v0, v1, -back, frame)
    const w = (u1 - u0 - FRAME * (across + 1)) / across
    const parts = bar ? [[v0 + FRAME, v0 + (v1 - v0) * bar - FRAME / 2], [v0 + (v1 - v0) * bar + FRAME / 2, v1 - FRAME]] : [[v0 + FRAME, v1 - FRAME]]
    for (let i = 0; i < across; i++) for (const [a, b] of parts) front(u0 + FRAME + i * (w + FRAME), u0 + FRAME + i * (w + FRAME) + w, a, b, -back + 0.02, trims.glass, isLit ? 1 : [0, 2, 3][Math.floor(hash(i + Math.round(seed * 999), p.y) * 3)])
  }
  /** The same with its glass gone, or boards nailed over it. */
  const ruined = ({ glass, seed: own }: WallHarm, u0: number, u1: number, v0: number, v1: number, back: number) => {
    const h = (i: number) => hash(Math.round(own * 9973) + i, Math.round(u0 * 40) + i * 7)
    front(u0, u1, v0, v1, -back, glass === 'burnt' ? BURNT_OUT : HOLLOW)
    if (glass === 'burnt') {
      // (The fire has blackened the wall over it.)
      const top = Math.min(p.h - 0.02, v1 + 1.1)
      for (const [k, a, b] of [[0.02, v1, v1 + (top - v1) * 0.45], [0.16, v1 + (top - v1) * 0.45, top]] as const) front(u0 + (u1 - u0) * k, u1 - (u1 - u0) * k, a, b, 0.012, SOOT)
      return
    }
    // What of its frame still stands, and of its glass, in its corners.
    for (const u of [u0, u1 - FRAME]) front(u, u + FRAME, v0, v1, -back + 0.015, frame)
    front(u0, u1, v1 - FRAME, v1, -back + 0.015, frame)
    const wide = u1 - u0
    if (glass === 'broken') {
      for (let i = 0; i < 4; i++) {
        const [a, w, t] = [u0 + FRAME + h(i) * (wide - 0.5), 0.14 + h(i + 9) * 0.3, 0.1 + h(i + 5) * 0.38]
        const isUp = h(i + 20) < 0.35
        const [y0, y1] = isUp ? [v1 - FRAME, v1 - FRAME - t] : [v0, v0 + t]
        const [lo, hi] = [Math.min(y0, y1), Math.max(y0, y1)]
        const s = -back + 0.03
        face([...at(a, lo, s), ...at(a + (isUp ? w * 0.4 : w), lo, s), ...at(a + (isUp ? w : w * 0.4), hi, s), ...at(a, hi, s)], [nx, 0, nz], trims.glass, FULL, 2, 1.3)
      }
      return
    }
    if (h(1) < 0.3) return front(u0 - 0.05, u1 + 0.05, v0 - 0.04, v1 + 0.04, 0.02, PLYWOOD[Math.floor(h(2) * 2)])
    const n = Math.max(2, Math.round((v1 - v0) / 0.36))
    for (let i = 0; i < n; i++) {
      if (h(i + 30) < 0.14) continue
      const [y, lean, o] = [v0 + ((i + 0.12) * (v1 - v0)) / n, (h(i + 3) - 0.5) * 0.24, 0.02 + (i % 2) * 0.012]
      const [a, b, t] = [Math.max(0, u0 - 0.12), Math.min(W, u1 + 0.12), 0.24]
      face([...at(a, y - lean / 2, o), ...at(b, y + lean / 2, o), ...at(b, y + lean / 2 + t, o), ...at(a, y - lean / 2 + t, o)], [nx, 0, nz], PLANKS[Math.floor(h(i + 12) * 4)], FULL, 0, 1)
    }
  }
  const lights = (w: number) => Math.max(1, Math.round(w / 0.95))

  const kind = p.kind
  if (kind === 'blank') front(0, W, 0, p.h, 0, wall)
  else if (kind === 'panel') {
    // A slab of concrete stood up, with the joint between it and the one before it.
    front(0, 0.05, 0, p.h, 0, frame)
    front(0.05, W, 0, p.h, 0, wall)
  } else if (kind === 'open') {
    // The edge of a floor where cars stand: a low wall, the air over it, and the beam of the floor over that.
    front(0, W, 0, 0.5, 0, wall)
    lid(0, W, -0.3, 0, 0.5, wall)
    front(0, W, p.h - 1, p.h, 0, wall)
    if (!(p.flags & HAS.infill)) block(-0.3, 0.3, 0, p.h, -0.3, 0.12, wall)
  } else if (kind === 'ribbon') {
    // Glass from one end of the wall to the other, over a band of it.
    const [v0, v1] = [p.h > 3 ? 1 : 0.75, p.h - 0.5]
    front(0, W, 0, v0, 0, wall)
    front(0, W, v1, p.h, 0, wall)
    lid(0, W, -0.12, 0, v0, wall)
    // (Its ends stand back in the wall, as a thin bar where the next one goes on.)
    side(0, -0.12, 0, v0, v1, 1, frame)
    side(W, -0.12, 0, v0, v1, -1, frame)
    pane(0, W, v0, v1, 0.12, Math.max(1, Math.round(W / 1.5)), 0)
  } else if (kind === 'fins') {
    // All glass, with thin blades across it that keep the sun off.
    front(0, W, 0, 0.5, -0.04, frame)
    pane(0, W, 0.5, p.h - 0.1, 0.06, Math.max(1, Math.round(W / 1.5)), 0)
    front(0, W, p.h - 0.1, p.h, -0.04, frame)
    for (const v of [0.06, p.h - 0.9]) block(0, W, v, v + 0.09, -0.06, 0.42, wall)
  } else if (kind === 'blades') {
    // All glass from one storey to the next, with a blade up it at the side of each bay.
    front(0, W, 0, 0.35, -0.04, frame)
    pane(0, W, 0.35, p.h, 0.06, Math.max(1, Math.round(W / 1.5)), 0)
    block(0, 0.09, 0, p.h, -0.06, 0.5, wall)
  } else if (kind === 'dock') {
    // Where lorries are unloaded: a shutter as high over the ground as their floors, and what they back against.
    const { from: a, to: b, top } = openingOf(p)!
    round(a, b, 1.1, top, 0.2)
    if (!p.isWayIn) front(a, b, 1.1, top, -0.2, trims.shutter)
    block(a - 0.35, a, 1.1, top + 0.3, 0, 0.3, trims.louvre)
    block(b, b + 0.35, 1.1, top + 0.3, 0, 0.3, trims.louvre)
    block(a - 0.35, b + 0.35, top, top + 0.35, 0, 0.3, trims.louvre)
    block(a, b, 0.8, 1.08, 0, 0.18, trims.louvre)
  } else if (kind === 'sash') {
    // A tall window of small panes in a painted casing.
    const w = Math.min(1.15, W * 0.6)
    const [u0, u1, v0, v1] = [(W - w) / 2, (W + w) / 2, 0.8, Math.min(p.h - 0.4, 2.9)]
    round(u0, u1, v0, v1, 0.1)
    pane(u0, u1, v0, v1, 0.1, 3, 0.5)
    for (const u of [u0 - 0.16, u1]) block(u, u + 0.16, v0 - 0.12, v1 + 0.16, 0, 0.07, frame)
    block(u0 - 0.24, u1 + 0.24, v1, v1 + 0.18, 0, 0.09, frame)
    block(u0 - 0.24, u1 + 0.24, v0 - 0.16, v0, 0, 0.12, frame)
  } else if (kind === 'hangar') {
    // One leaf of a door as wide as what it lets in.
    const top = p.h - 1.2
    front(0, W, top, p.h, 0, wall)
    side(0, -0.18, 0, 0, top, 1, wall)
    side(W, -0.18, 0, 0, top, -1, wall)
    front(0, W, 0, top, seed < 0.5 ? -0.18 : -0.1, frame)
    block(0, W, top, top + 0.22, 0, 0.2, trims.metal)
    if (top > 4) pane(W / 2 - 0.5, W / 2 + 0.5, top - 1.6, top - 0.8, 0.06, 1, 0)
  }
  else if (kind === 'window' || kind === 'narrow') {
    const w = kind === 'narrow' ? Math.min(0.95, W * 0.6) : Math.min(2.2, W * 0.62)
    const [u0, u1] = [(W - w) / 2, (W + w) / 2]
    const [v0, v1] = [p.h > 3 ? 1 : 0.75, p.h - 0.45]
    if (has(HAS.infill)) {
      // The windows of one bay, one over another, joined by a dark strip.
      front(0, u0, 0, p.h, 0, wall)
      front(u1, W, 0, p.h, 0, wall)
      side(u0, -0.1, 0, 0, p.h, 1, wall)
      side(u1, -0.1, 0, 0, p.h, -1, wall)
      front(u0, u1, 0, v0, -0.1, tones[p.trim], 0, 1.7)
      front(u0, u1, v1, p.h, -0.1, tones[p.trim], 0, 1.7)
      lid(u0, u1, -0.14, -0.1, v0, tones[p.trim])
      pane(u0, u1, v0, v1, 0.13, lights(w), 0.36)
    } else {
      round(u0, u1, v0, v1, BACK)
      pane(u0, u1, v0, v1, BACK, lights(w), 0.36)
    }
  } else if (kind === 'glass') {
    front(0, W, 0, 0.3, 0, wall)
    front(0, W, p.h - 0.35, p.h, 0, wall)
    lid(0, W, -0.12, 0, 0.3, wall)
    side(0, -0.1, 0, 0.3, p.h - 0.35, 1, wall)
    side(W, -0.1, 0, 0.3, p.h - 0.35, -1, wall)
    pane(0, W, 0.3, p.h - 0.35, 0.1, Math.max(1, Math.round(W / 1.15)), 0.62)
  } else if (kind === 'balcony') {
    const [u0, u1] = [Math.min(0.35, W * 0.12), Math.max(W - 0.35, W * 0.88)]
    round(u0, u1, 0, p.h - 0.5, 0.35)
    pane(u0, u1, 0.01, p.h - 0.5, 0.35, lights(u1 - u0), 0)
    if (!has(HAS.ground)) {
      const [a, b, out] = [0.1, W - 0.1, 1.25]
      block(a, b, -0.12, 0.1, -0.35, out, trims.frame)
      // Its rail: a bar along the top and the bottom, and thin ones between.
      for (const v of [0.18, 1.08]) {
        block(a, b, v, v + 0.07, out - 0.07, out, trims.frame)
        for (const u of [a, b - 0.06]) block(u, u + 0.06, v, v + 0.07, 0, out, trims.frame)
      }
      const n = Math.max(2, Math.round((b - a) / 0.3))
      for (let i = 0; i <= n; i++) front(a + ((b - a - 0.05) * i) / n, a + ((b - a - 0.05) * i) / n + 0.05, 0.2, 1.1, out - 0.03, trims.frame)
      for (let i = 1; i < 4; i++) for (const [u, way] of [[a, -1], [b, 1]] as const) side(u, (out * i) / 4, (out * i) / 4 + 0.05, 0.2, 1.1, way, trims.frame)
    }
  } else if (kind === 'shop') {
    const [u0, u1] = [Math.min(0.45, W * 0.14), Math.max(W - 0.45, W * 0.86)]
    const v0 = has(HAS.ground) ? 0.12 : 0.35
    round(u0, u1, v0, p.h - 0.55, 0.22)
    pane(u0, u1, v0, p.h - 0.55, 0.22, Math.max(2, Math.round((u1 - u0) / 1.05)), 0.72, seed < 0.7)
  } else if (kind === 'louvre') {
    const [u0, u1] = [Math.min(0.5, W * 0.16), Math.max(W - 0.5, W * 0.84)]
    const v0 = has(HAS.ground) ? 0.3 : 0.9
    round(u0, u1, v0, p.h - 0.6, 0.14)
    front(u0, u1, v0, p.h - 0.6, -0.14, trims.louvre)
  } else if (kind === 'garage') {
    // A shutter, as high as it may be.
    const { top } = openingOf(p)!
    round(0.1, W - 0.1, 0, top, 0.3)
    if (!p.isWayIn) front(0.1, W - 0.1, 0, top, -0.3, trims.shutter)
    block(0, W, top, top + 0.25, 0, 0.12, trims.frame)
  } else if (kind === 'gate') {
    // A way in for cars, open all across, a beam over it.
    const { top } = openingOf(p)!
    front(0, W, top + 0.3, p.h, 0, wall)
    side(0, -DOOR_DEEP, 0, 0, top, 1, wall)
    side(W, -DOOR_DEEP, 0, 0, top, -1, wall)
    block(0, W, top, top + 0.3, 0, 0.16, trims.frame)
    if (p.isShut) front(0, W, 0, top, -0.3, trims.shutter)
    lid(0, W, p.isShut ? -0.3 : -1.2, 0.04, 0.01, trims.bay)
  } else if (isSolid(p)) {
    const { from: a, to: b, top } = openingOf(p)!
    const deep = p.isShut ? 0.2 : DOOR_DEEP
    round(a, b, 0, top, 0.2)
    side(a, -deep, -0.2, 0, top, 1, trims.frame)
    side(b, -deep, -0.2, 0, top, -1, trims.frame)
    if (p.isShut) front(a, b, 0, top, -0.2, trims.coping), lid(a, b, -0.2, 0, 0.01, wall)
  } else {
    // A way in: glass from side to side and over it, and open in the middle, where its leaves have slid aside.
    const [u0, u1] = [Math.min(0.4, W * 0.12), Math.max(W - 0.4, W * 0.88)]
    const { from: a, to: b, top } = openingOf(p)!
    round(u0, u1, 0, p.h - 0.35, 0.2)
    // (No light is behind one that is shut: entrances.ts.)
    const isLit = !p.isShut
    pane(u0, a, 0, top, 0.2, 1, 0, isLit)
    pane(b, u1, 0, top, 0.2, 1, 0, isLit)
    pane(u0, u1, top, p.h - 0.35, 0.2, lights(u1 - u0), 0, isLit)
    // (Shut, its two leaves meet in the middle.)
    if (p.isShut) pane(a, b, 0, top, 0.24, 2, 0, false), lid(a, b, -0.24, -0.2, 0.01, wall)
    side(a, p.isShut ? -0.24 : -DOOR_DEEP, -0.2, 0, top, 1, trims.frame)
    side(b, p.isShut ? -0.24 : -DOOR_DEEP, -0.2, 0, top, -1, trims.frame)
  }
  if (harm) {
    const h = (i: number) => hash(Math.round(harm.seed * 9973) + i, i * 13 + 5)
    // Shot at: the plaster is off round each hole.
    for (let i = 0; i < harm.holes; i++) {
      const [u, v, r] = [0.2 + h(i) * (W - 0.4), 0.5 + h(i + 40) * Math.min(2.2, p.h - 0.8), 0.05 + h(i + 80) * 0.05]
      front(u - r * 1.7, u + r * 1.7, v - r * 1.4, v + r * 1.7, 0.01, CHIPPED)
      front(u - r * 0.8, u + r * 0.8, v - r * 0.8, v + r * 0.8, 0.016, SHOT)
    }
    if (harm.text) {
      const dab = Math.min(0.17, (W - 0.3) / (harm.text.length * 4))
      const paint = PAINTS[Math.floor(h(7) * PAINTS.length)]
      let u = (W - harm.text.length * 4 * dab) / 2
      const top = Math.min(p.h - 0.4, 2.1)
      for (const [i, c] of [...harm.text].entries()) {
        const rows = LETTERS[c]
        const off = (h(i + 60) - 0.5) * dab * 1.2
        for (let k = 0; rows && k < 15; k++) if (rows[k] === '1') front(u + (k % 3) * dab, u + ((k % 3) + 1.02) * dab, top + off - (Math.floor(k / 3) + 1.02) * dab * 1.25, top + off - Math.floor(k / 3) * dab * 1.25, 0.02, paint)
        // (It ran down here and there.)
        if (rows && h(i + 70) < 0.4) front(u + dab * 1.2, u + dab * 1.5, top + off - dab * (7 + h(i) * 6), top + off - dab * 6, 0.02, paint)
        u += c === ' ' ? dab * 2.4 : dab * 4
      }
    }
  }
  if (has(HAS.belt)) block(0, W, p.h - 0.16, p.h + 0.1, 0, 0.1, trims.coping)
  if (has(HAS.awning)) {
    block(0.25, W - 0.25, p.h - 0.42, p.h - 0.3, 0, 1.3, trims.bronze)
    for (const u of [0.4, W - 0.45]) front(u, u + 0.05, p.h - 0.3, p.h + 0.25, 0.04, trims.bronze)
  }
  if (has(HAS.parapet)) {
    // (Round a corner that turns to who sees it, on to the other wall's.)
    const t = 0.34
    const [a, b] = [has(HAS.innerA) ? -t : 0, W + (has(HAS.innerB) ? t : 0)]
    front(0, W, p.h - 0.06, p.h + PARAPET_H, 0, wall)
    face([...at(b, p.h, -t), ...at(a, p.h, -t), ...at(a, p.h + PARAPET_H, -t), ...at(b, p.h + PARAPET_H, -t)], [-nx, 0, -nz], tones[p.tone], FULL, 0, 1)
    lid(a, b, -t - 0.05, 0.08, p.h + PARAPET_H + COPING_H, trims.coping)
    front(0, W, p.h + PARAPET_H, p.h + PARAPET_H + COPING_H, 0.08, trims.coping)
    side(a, -t - 0.05, 0.08, p.h + PARAPET_H, p.h + PARAPET_H + COPING_H, -1, trims.coping)
    side(b, -t - 0.05, 0.08, p.h + PARAPET_H, p.h + PARAPET_H + COPING_H, 1, trims.coping)
    face([...at(b, p.h + PARAPET_H, -t - 0.05), ...at(a, p.h + PARAPET_H, -t - 0.05), ...at(a, p.h + PARAPET_H + COPING_H, -t - 0.05), ...at(b, p.h + PARAPET_H + COPING_H, -t - 0.05)], [-nx, 0, -nz], trims.coping, FULL, 0, 1)
  }
}

/** Draws a box that stands about, `y` being where it stands. */
export function drawBox(face: Face, b: Box, y: number, tones: readonly Tone[], x0: number, z0: number) {
  const [c, s] = [Math.cos(b.turn), Math.sin(b.turn)]
  const at = (u: number, v: number, o: number) => [x0 + b.x + c * u - s * o, y + v, z0 + b.z + s * u + c * o]
  const t = tones[b.tone]
  const [w, d] = [b.w / 2, b.d / 2]
  face([...at(-w, 0, d), ...at(w, 0, d), ...at(w, b.h, d), ...at(-w, b.h, d)], [-s, 0, c], t, FULL, 0, 1)
  face([...at(w, 0, -d), ...at(-w, 0, -d), ...at(-w, b.h, -d), ...at(w, b.h, -d)], [s, 0, -c], t, FULL, 0, 1)
  face([...at(w, 0, d), ...at(w, 0, -d), ...at(w, b.h, -d), ...at(w, b.h, d)], [c, 0, s], t, FULL, 0, 1)
  face([...at(-w, 0, -d), ...at(-w, 0, d), ...at(-w, b.h, d), ...at(-w, b.h, -d)], [-c, 0, -s], t, FULL, 0, 1)
  face([...at(-w, b.h, d), ...at(w, b.h, d), ...at(w, b.h, -d), ...at(-w, b.h, -d)], [0, 1, 0], t, FULL, 0, 1)
}

/** Draws a face that lies as it likes. */
export function drawSlope(face: Face, p: Slope, tones: readonly Tone[], x0: number, z0: number) {
  const m = p.at.length / 3
  const at = (i: number) => [x0 + p.at[i * 3], p.at[i * 3 + 1], z0 + p.at[i * 3 + 2]] as const
  // (By all its points: any three of them may lie on one line.)
  const n = [0, 0, 0]
  for (let i = 0; i < m; i++) {
    const [a, b] = [at(i), at((i + 1) % m)]
    for (let j = 0; j < 3; j++) n[j] += (a[(j + 1) % 3] - b[(j + 1) % 3]) * (a[(j + 2) % 3] + b[(j + 2) % 3])
  }
  const a = at(0)
  const l = Math.hypot(...n) || 1
  const variant = Math.floor(hash(Math.round(a[0] * 9), Math.round(a[2] * 9 + a[1])) * 4)
  for (let i = 1; i < m - 1; i += 2) {
    const corners = [0, i, i + 1, Math.min(i + 2, m - 1)]
    face(corners.flatMap((j) => at(j)), [n[0] / l, n[1] / l, n[2] / l], tones[p.tone], corners.flatMap((j) => [p.uv[j * 2], p.uv[j * 2 + 1]]), variant, 1)
  }
}
