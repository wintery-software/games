// What an explosion leaves on the ground for good: a pit, the earth thrown up round it, and dust. It is kept a square
// (grid.ts CHUNK) at a time as two pictures of the ground, half a metre to a point: how much lower it lies than it was
// made, and how much dust is on it. A pit is drawn smooth from these (chunk.ts); to walk on, the cells of the ground
// are taken down with it, to the nearest half cell, so the two always say the same.
//
// However many explosions there are, there is no more to keep, and no pit is deeper than PIT_MOST.

import { middleOf, type FineSquare } from './fine'
import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, isInside } from './grid'
import { cellOf, heightOf, isCar, isMaterial, isPlant, isTree, kindOf, toneOf } from './kinds'
import { noise, type Land } from './land'

/** Points to a metre, and along a square's side, its far edge's (the next square's first) with them. */
const POINTS = 2
export const SIDE_N = CHUNK * POINTS + 1
/** The depths are kept in parts of a metre. */
const PARTS = 64
/** The deepest a pit is ever, in all (m). */
export const PIT_MOST = 1.25
/** No pit goes through what the land lies on. */
const PIT_LOWEST_Y = 0.5
/** How much deeper more explosions make a pit than one does. */
const AGAIN_TIMES = 1.6
/** How high the earth is thrown up round a pit, for its depth; how wide that is, and how far the dust goes, for its radius. */
const RIM_K = 0.14
const RIM_W = 0.45
const DUST_R = 2
/** From one point to the next a pit goes down so much at most (m): from one cell to the next, half a cell, which is walked and driven over. */
const SLOPE_MOST = 0.25
/** Ground that steps up or down by more (m) keeps its edge: there is no pit across it. */
const STEP_MOST = 0.6
/** Ground is as high as it was measured, but for so much (m): higher, a building stands on it. */
const OFF_MOST = 0.6
/** An explosion marks the ground no farther than this over or under it (m). */
const LEVEL = 1.6

const DIRT = cellOf('dirt')
const DIRT_SLAB = cellOf('dirt', 'slab')

export type Scar = { /** How much lower the ground is, in parts of a metre (less than 0: higher). */ deep: Int8Array; /** 0 to 255. */ dust: Uint8Array }
/** An explosion's own: how wide its pit is, and how deep (m). */
export type Pit = { r: number; deep: number }
/** What one of a reach leaves; and a robot's bursting, which is softer. */
export const pitOf = (r: number): Pit => ({ r: r * 0.95, deep: Math.min(PIT_MOST, r * 0.26) })
export const burstPitOf = (r: number): Pit => ({ r: r * 0.7, deep: r * 0.14 })

export const newScar = (): Scar => ({ deep: new Int8Array(SIDE_N ** 2), dust: new Uint8Array(SIDE_N ** 2) })
export function packScar({ deep, dust }: Scar) {
  const b = new Uint8Array(SIDE_N ** 2 * 2)
  b.set(new Uint8Array(deep.buffer, deep.byteOffset, deep.length))
  b.set(dust, deep.length)
  return b
}
export function unpackScar(b: Uint8Array): Scar {
  const own = b.slice()
  return { deep: new Int8Array(own.buffer, 0, SIDE_N ** 2), dust: new Uint8Array(own.buffer, SIDE_N ** 2, SIDE_N ** 2) }
}

/** A picture's value at a place in its square (from its corner, m), between its points. */
function valueAt(of: Int8Array | Uint8Array, x: number, z: number) {
  const [a, b] = [Math.max(0, Math.min(CHUNK, x)) * POINTS, Math.max(0, Math.min(CHUNK, z)) * POINTS]
  const [i, k] = [Math.min(SIDE_N - 2, Math.floor(a)), Math.min(SIDE_N - 2, Math.floor(b))]
  const [u, v] = [a - i, b - k]
  const at = i * SIDE_N + k
  return (of[at] * (1 - v) + of[at + 1] * v) * (1 - u) + (of[at + SIDE_N] * (1 - v) + of[at + SIDE_N + 1] * v) * u
}
/** How much lower the ground lies there (m), and how much dust is on it (0 to 1). */
export const deepAt = (s: Scar, x: number, z: number) => valueAt(s.deep, x, z) / PARTS
export const dustAt = (s: Scar, x: number, z: number) => valueAt(s.dust, x, z) / 255
/** Whether anything is on a cell of it: 2, the ground is not level there; 1, only dust; 0, nothing. */
export function markOn(s: Scar, x: number, z: number): 0 | 1 | 2 {
  let mark: 0 | 1 = 0
  for (let i = x * POINTS; i <= (x + 1) * POINTS; i++)
    for (let k = z * POINTS; k <= (z + 1) * POINTS; k++) {
      if (s.deep[i * SIDE_N + k]) return 2
      if (s.dust[i * SIDE_N + k]) mark = 1
    }
  return mark
}

// ── The ground ──

/** How many cells of a column, from the lowest up, are the ground, where an explosion can mark it; 0: a building stands there, or it is not ground. `cells`: its square as it was made; x and z in it. */
export function groundIn(cells: Uint16Array, fine: FineSquare | null, x: number, z: number) {
  const column = inChunk(x, 0, z)
  let n = 0
  while (n < HEIGHT && heightOf(cells[column + n]) && isMaterial(kindOf(cells[column + n]))) n++
  if (!n) return 0
  const top = n - 1 + heightOf(cells[column + n - 1])
  if (!fine) return n
  const made = middleOf(fine, x, z)
  return toneOf(cells[column + n - 1]) && (made === null || Math.abs(made - top) < OFF_MOST) ? n : 0
}
/** The ground's cells in a column so much lower: `made`, as they were. */
export function lowered(made: Uint16Array, deep: number) {
  const n = made.length
  const top = n - 1 + heightOf(made[n - 1])
  const to = Math.max(1, Math.round((top - deep) * 2) / 2)
  if (to >= top) return made
  const cells = made.slice()
  const whole = Math.floor(to)
  cells.fill(0, whole)
  if (to > whole) cells[whole] = DIRT_SLAB
  else cells[whole - 1] = DIRT
  return cells
}

/** A square's cells as the land has them, the pits it was made with dug (ruin.ts). */
export function withPits(land: Pick<Land, 'chunk' | 'fineOf' | 'pitsOf'>, c: number) {
  const cells = land.chunk(c)
  const scar = land.pitsOf?.(c)
  if (!scar) return cells
  const fine = land.fineOf(c)
  for (let x = 0; x < CHUNK; x++)
    for (let z = 0; z < CHUNK; z++) {
      const column = inChunk(x, 0, z)
      const n = groundIn(cells, fine, x, z)
      const deep = n ? deepAt(scar, x + 0.5, z + 0.5) : 0
      if (deep <= 0) continue
      const now = lowered(cells.slice(column, column + n), deep)
      cells.set(now, column)
      if (now[n - 1] === 0 && isPlant(kindOf(cells[column + n]))) cells[column + n] = 0
    }
  return cells
}

/** The land as it was made, and what is on it now. */
export type Made = { chunk: (c: number) => Uint16Array; fineOf: (c: number) => FineSquare | null; scarOf: (c: number) => Scar | null; get: (x: number, y: number, z: number) => number }
/**
 * Looks at the ground through its scars: `at` a place, its cells as they were made, if it is ground and still as its
 * scars have it (dug or built on by anyone since, it is not). What it has read of the land it keeps, so it is made anew for each task.
 */
export function groundReader({ chunk, fineOf, scarOf, get }: Made) {
  const squares = new Map<number, { cells: Uint16Array; fine: FineSquare | null; scar: Scar | null }>()
  const square = (c: number) => {
    let s = squares.get(c)
    if (!s) {
      // (As it is now: it is about to be marked.)
      const scar = scarOf(c)
      squares.set(c, (s = { cells: chunk(c), fine: fineOf(c), scar: scar && { deep: scar.deep.slice(), dust: scar.dust } }))
    }
    return s
  }
  const columns = new Map<number, Uint16Array | null>()
  const read = (x: number, z: number) => {
    if (!isInside(x, 0, z)) return null
    const { cells, fine, scar } = square(chunkOf(x, z))
    const [i, k] = [x & (CHUNK - 1), z & (CHUNK - 1)]
    const n = groundIn(cells, fine, i, k)
    if (!n) return null
    const column = inChunk(x, 0, z)
    const made = cells.slice(column, column + n)
    const now = scar ? lowered(made, deepAt(scar, i + 0.5, k + 0.5)) : made
    return now.every((cell, y) => get(x, y, z) === cell) ? made : null
  }
  return {
    at: (x: number, z: number) => {
      const key = x * 65536 + z
      let made = columns.get(key)
      if (made === undefined) columns.set(key, (made = read(x, z)))
      return made
    },
    /** What stands on it. */
    on: (x: number, y: number, z: number) => kindOf(get(x, y, z)),
  }
}
export type GroundReader = ReturnType<typeof groundReader>
const topOf = (made: Uint16Array) => made.length - 1 + heightOf(made[made.length - 1])

/** How far a point's ground may be lowered (m); 0 where it is held: against a wall, at a ledge, under a tree or a car, or where it is not ground at all. */
function roomAt(ground: GroundReader, x: number, z: number) {
  let [low, high] = [Infinity, -Infinity]
  for (const i of new Set([Math.ceil(x) - 1, Math.floor(x)]))
    for (const k of new Set([Math.ceil(z) - 1, Math.floor(z)])) {
      const made = ground.at(i, k)
      if (!made) return 0
      const on = ground.on(i, made.length, k)
      if (isTree(on) || isCar(on)) return 0
      low = Math.min(low, topOf(made))
      high = Math.max(high, topOf(made))
    }
  return high - low > STEP_MOST ? 0 : Math.max(0, Math.min(PIT_MOST, low - PIT_LOWEST_Y))
}

/** The squares a pit, with its dust, lies in. */
export function squaresOf(x: number, z: number, { r }: Pit) {
  const far = r * DUST_R + 1
  const squares = new Set<number>()
  for (let i = Math.floor((x - far) / CHUNK); i <= (x + far) / CHUNK; i++) for (let k = Math.floor((z - far) / CHUNK); k <= (z + far) / CHUNK; k++) if (isInside(i * CHUNK, 0, k * CHUNK)) squares.add(chunkOf(i * CHUNK, k * CHUNK))
  return [...squares]
}
/** Marks one of them, `s` being what is on it already, with an explosion at (x, y, z). Whether anything has changed. */
export function mark(s: Scar, c: number, ground: GroundReader, x: number, y: number, z: number, pit: Pit) {
  const [x0, z0] = cornerOf(c)
  let isMarked = false
  for (let i = 0; i < SIDE_N; i++)
    for (let k = 0; k < SIDE_N; k++) {
      const [px, pz] = [x0 + i / POINTS, z0 + k / POINTS]
      const far = Math.hypot(px - x, pz - z)
      // (No two are alike, and none is a circle.)
      const r = pit.r * (0.8 + 0.4 * noise(px * 0.9 + x * 7, pz * 0.9 + z * 7))
      if (far >= r * DUST_R) continue
      const near = [...new Set([Math.ceil(px) - 1, Math.floor(px)])].flatMap((a) => [...new Set([Math.ceil(pz) - 1, Math.floor(pz)])].map((b) => ground.at(a, b)))
      if (!near.some((made) => made && Math.abs(topOf(made) - y) < LEVEL)) continue
      const at = i * SIDE_N + k
      const dust = Math.min(1, 1.35 * (1 - far / (r * DUST_R))) * (0.55 + 0.45 * noise(px * 1.7 + 9, pz * 1.7))
      const isDusty = Math.round(255 - (255 - s.dust[at]) * (1 - dust))
      const t = far / r
      const own = t < 1 ? pit.deep * (0.5 + 0.5 * Math.cos(Math.PI * t)) : t < 1 + RIM_W ? -pit.deep * RIM_K * Math.sin((Math.PI * (t - 1)) / RIM_W) : 0
      const was = s.deep[at] / PARTS
      const deeper = own > 0 ? Math.max(was, Math.min(pit.deep * AGAIN_TIMES, was > 0 ? Math.max(was, own) + 0.25 * Math.min(was, own) : own)) : was > 0 ? was : Math.min(was, own)
      const room = roomAt(ground, px, pz)
      const deep = room ? Math.round(Math.min(deeper, room) * PARTS) : 0
      if (isDusty === s.dust[at] && deep === s.deep[at]) continue
      s.dust[at] = isDusty
      s.deep[at] = deep
      isMarked = true
    }
  return isMarked
}
/** Eases the sides of what an explosion there has made of the ground: no point lies much lower than those beside it. `scarOf`: of the squares that have one. */
export function ease(scarOf: (c: number) => Scar | undefined, x: number, z: number, { r }: Pit) {
  const far = r * DUST_R
  const [i0, k0] = [Math.floor((x - far) * POINTS), Math.floor((z - far) * POINTS)]
  const n = Math.ceil(far * 2 * POINTS) + 2
  /** A point's places: it is in more than one square on their edges. */
  const placesOf = (i: number, k: number) => {
    const places: [Int8Array, number][] = []
    for (const a of i % (SIDE_N - 1) ? [0] : [0, -1])
      for (const b of k % (SIDE_N - 1) ? [0] : [0, -1]) {
        const [sx, sz] = [Math.floor(i / (SIDE_N - 1)) + a, Math.floor(k / (SIDE_N - 1)) + b]
        const s = isInside(sx * CHUNK, 0, sz * CHUNK) ? scarOf(chunkOf(sx * CHUNK, sz * CHUNK)) : undefined
        if (s) places.push([s.deep, (i - sx * (SIDE_N - 1)) * SIDE_N + k - sz * (SIDE_N - 1)])
      }
    return places
  }
  const places = Array.from({ length: n * n }, (_, at) => placesOf(i0 + Math.floor(at / n), k0 + (at % n)))
  const deep = Float32Array.from(places, ([p]) => (p ? p[0][p[1]] : 0))
  const most = SLOPE_MOST * PARTS
  for (let isMoved = true; isMoved; ) {
    isMoved = false
    for (let i = 1; i < n - 1; i++)
      for (let k = 1; k < n - 1; k++) {
        const at = i * n + k
        const to = Math.min(deep[at - 1], deep[at + 1], deep[at - n], deep[at + n]) + most
        if (deep[at] > to) (deep[at] = to), (isMoved = true)
      }
  }
  places.forEach((all, at) => all.forEach(([of, i]) => (of[i] = deep[at])))
}
/** Leaves so much of a square's scar at each place as `keep` says (0 to 1). */
export function soften(s: Scar, c: number, keep: (x: number, z: number) => number) {
  const [x0, z0] = cornerOf(c)
  for (let i = 0; i < SIDE_N; i++)
    for (let k = 0; k < SIDE_N; k++) {
      const at = i * SIDE_N + k
      if (!s.deep[at] && !s.dust[at]) continue
      const left = keep(x0 + i / POINTS, z0 + k / POINTS)
      s.deep[at] = Math.round(s.deep[at] * left)
      s.dust[at] = Math.round(s.dust[at] * left)
    }
}
/** Holds the ground of a square where it may not be lowered: for a scar carried over to another make of the land. */
export function hold(s: Scar, c: number, ground: GroundReader) {
  const [x0, z0] = cornerOf(c)
  for (let i = 0; i < SIDE_N; i++)
    for (let k = 0; k < SIDE_N; k++) {
      const at = i * SIDE_N + k
      if (!s.deep[at]) continue
      const room = Math.round(roomAt(ground, x0 + i / POINTS, z0 + k / POINTS) * PARTS)
      if (!room || s.deep[at] > room) s.deep[at] = room
    }
}
