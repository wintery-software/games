// Fences and walls that go on without a break, whichever way they go: along any line, from corner to corner, in stretches
// of the same length from post to post, up and down with the ground, each beginning just where the last one ends
// (fenceModel.ts draws them so). The land's own are as they are mapped (fences.json, scripts/weat-fences.mjs); in its
// cells they are only told a cell at a time, each facing one of two ways, and so stood apart wherever they went at a slant.

import { isByCordon } from './cordon'
import { stretchOf, type FenceKind, type Stretch } from './fenceModel'
import FENCES from './fences.json'
import { slopeAt } from './fine'
import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, isLand } from './grid'
import { cellOf, heightOf, isMaterial, kindOf } from './kinds'
import type { Land } from './land'
import type { Stand } from './ruin'

type Point = readonly [x: number, z: number]
/** How high it is, and the cell that is its top. */
type Ground = { y: number; under: Stand['under'] }

/** What the land's cells have for a fence, and for a wall (scripts/weat-map.py). */
const STEEL_WALLS = [0, 1].map((look) => cellOf('steel', 'wall', look as 0 | 1))
const WALL = cellOf('concrete', 'block', 1)
export const isOldFence = (cell: number) => STEEL_WALLS.includes(cell)
export const isOldWall = (cell: number) => cell === WALL

const isSame = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
/** How far a corner of the line goes out, for each metre that something stands out from it (to its left, going along): 0 where it goes straight on. */
function mitreAt(before: Point | undefined, at: Point, after: Point | undefined) {
  if (!before || !after) return 0
  const turn = Math.atan2(after[1] - at[1], after[0] - at[0]) - Math.atan2(at[1] - before[1], at[0] - before[0])
  return Math.max(-1.5, Math.min(1.5, Math.tan(Math.atan2(Math.sin(turn), Math.cos(turn)) / 2)))
}

/** Ground that goes up or down by more than this within a stretch (m) is a wall's foot and its top: there one goes level to the wall, and the next on from it. */
const STEP_MOST = 1.2

/** The stretches along a line, their left ends first, whose middles `isIn` says are wanted. `heightAt`: the ground there; a line that ends where it began is closed. */
export function stretchesAlong(kind: FenceKind, line: readonly Point[], heightAt: (x: number, z: number) => Ground | null, isIn: (x: number, z: number) => boolean = isLand): Stand[] {
  const isClosed = line.length > 2 && isSame(line[0], line.at(-1)!)
  const all: Stand[] = []
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const far = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.round(far / stretchOf(kind)))
    const mitres = [mitreAt(i > 1 ? line[i - 2] : isClosed ? line.at(-2) : undefined, a, b), mitreAt(a, b, i + 1 < line.length ? line[i + 1] : isClosed ? line[1] : undefined)]
    const dot = (k: number): Point => (k === n ? b : [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
    for (let k = 0; k < n; k++) {
      const [from, to] = [dot(k), dot(k + 1)]
      const [x, z] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
      if (!isIn(Math.floor(x), Math.floor(z))) continue
      const middle = heightAt(x, z)
      if (!middle) continue
      const at = [from, to].map(([ex, ez]) => heightAt(ex, ez)?.y ?? middle.y)
      // (One place of the three on a house beside it, or in a hole, is not what it goes by.)
      const y = [middle.y, ...at].sort((p, q) => p - q)[1]
      const rise = at.map((end) => (Math.abs(end - y) > STEP_MOST ? 0 : end - y)) as [number, number]
      const stretch: Stretch = {
        l: far / n,
        rise,
        mitre: [k ? 0 : mitres[0], k < n - 1 ? 0 : mitres[1]],
        isFirst: !isClosed && i === 1 && !k,
        isLast: !isClosed && i === line.length - 1 && k === n - 1,
      }
      all.push({ kind, x, z, y, turn: Math.atan2(a[1] - b[1], b[0] - a[0]), seed: ((Math.abs(x * 31 + z * 17) * 10) % 997) / 997 + 0.001, under: middle.under, stretch })
    }
  }
  return all
}

/** The ground's height on a land, as it is drawn, at any place of it: the last squares asked of are kept at hand. */
export function heightsOf(land: Pick<Land, 'chunk' | 'fineOf'>) {
  const kept = new Map<number, { cells: Uint16Array; fine: ReturnType<Land['fineOf']> }>()
  const squareOf = (c: number) => {
    let s = kept.get(c)
    if (!s) {
      if (kept.size > 16) kept.clear()
      kept.set(c, (s = { cells: land.chunk(c), fine: land.fineOf(c) }))
    }
    return s
  }
  return (x: number, z: number): Ground | null => {
    const [i, k] = [Math.floor(x), Math.floor(z)]
    if (!isLand(i, k)) return null
    const c = chunkOf(i, k)
    const { cells, fine } = squareOf(c)
    let n = 0
    while (n < HEIGHT && heightOf(cells[inChunk(i, n, k)]) && isMaterial(kindOf(cells[inChunk(i, n, k)]))) n++
    if (!n) return null
    const top = n - 1 + heightOf(cells[inChunk(i, n - 1, k)])
    const [x0, z0] = cornerOf(c)
    return { y: slopeAt(fine, x - x0, z - z0, top) ?? top, under: [i, n - 1, k] }
  }
}

const pairs = (flat: readonly number[]): Point[] => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]])
/** The land's own, each by its kind. */
export const LINES = [...FENCES.fences.map((l) => ['railing', pairs(l)] as const), ...FENCES.walls.map((l) => ['lowWall', pairs(l)] as const)]

/** The columns that one of them goes through, and those with their middle nearer to it than this (m), where a car would touch it. */
const CAR_BY = 2.2
const beside = new Map<number, Uint8Array>()
for (const [, line] of LINES)
  for (let i = 1; i < line.length; i++) {
    const [[ax, az], [bx, bz]] = [line[i - 1], line[i]]
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 4)
    for (let k = 0; k <= n; k++) {
      const [x, z] = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]
      for (let cx = Math.floor(x - CAR_BY); cx <= x + CAR_BY; cx++)
        for (let cz = Math.floor(z - CAR_BY); cz <= z + CAR_BY; cz++) {
          const isThrough = cx === Math.floor(x) && cz === Math.floor(z)
          if (!isLand(cx, cz) || (!isThrough && Math.hypot(cx + 0.5 - x, cz + 0.5 - z) > CAR_BY)) continue
          const c = chunkOf(cx, cz)
          if (!beside.has(c)) beside.set(c, new Uint8Array(CHUNK * CHUNK))
          beside.get(c)![(cx & (CHUNK - 1)) * CHUNK + (cz & (CHUNK - 1))] |= isThrough ? 3 : 1
        }
    }
  }
const besideAt = (x: number, z: number) => (isLand(x, z) ? (beside.get(chunkOf(x, z))?.[(x & (CHUNK - 1)) * CHUNK + (z & (CHUNK - 1))] ?? 0) : 0)
/** Nothing lies nearer to the wall round the land (cordonLand.ts) than this, nor is a car's middle nearer (m). */
const CORDON_FREE = 1.1
const CORDON_CAR_BY = 3.2
/** Whether one goes through the column of (x, z); and whether a car with its middle there would touch one. */
export const isFenced = (x: number, z: number) => besideAt(x, z) > 1 || isByCordon(x + 0.5, z + 0.5, CORDON_FREE)
export const isByFence = (x: number, z: number) => besideAt(x, z) > 0 || isByCordon(x + 0.5, z + 0.5, CORDON_CAR_BY)

/** The land with its own fences and walls along their lines, in place of what its cells had for them. */
export function withFences(land: Land): Land {
  /** The columns of a square that a wall goes by (x · CHUNK + z, in the square), and the lines that come to it. */
  const walls = new Map<number, Set<number>>()
  const near = new Map<number, Set<(typeof LINES)[number]>>()
  const add = <T,>(all: Map<number, Set<T>>, c: number, one: T) => void (all.get(c) ?? all.set(c, new Set()).get(c)!).add(one)
  for (const line of LINES)
    for (let i = 1; i < line[1].length; i++) {
      const [[ax, az], [bx, bz]] = [line[1][i - 1], line[1][i]]
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2)
      for (let k = 0; k <= n; k++)
        for (const dx of [-1, 0, 1])
          for (const dz of [-1, 0, 1]) {
            const [x, z] = [Math.floor(ax + ((bx - ax) * k) / n) + dx, Math.floor(az + ((bz - az) * k) / n) + dz]
            if (!isLand(x, z)) continue
            add(near, chunkOf(x, z), line)
            if (line[0] === 'lowWall') add(walls, chunkOf(x, z), (x & (CHUNK - 1)) * CHUNK + (z & (CHUNK - 1)))
          }
    }
  /** Where one goes over what is hollow, a way under the tracks: how high it stands there, by its column of the land. */
  const over = new Map<string, number>()
  const chunk = (c: number) => {
    const cells = land.chunk(c)
    const byWall = walls.get(c)
    for (let at = 0; at < cells.length; at += HEIGHT) {
      let n = 0
      while (n < HEIGHT && cells[at + n]) n++
      for (let k = n + 1; k < HEIGHT - 1; k++) {
        // (A balcony's rail is one cell high, and stays.)
        if (!isOldFence(cells[at + k]) || !isOldFence(cells[at + k + 1])) continue
        const [x0, z0] = cornerOf(c)
        over.set(`${x0 + Math.floor(at / HEIGHT / CHUNK)},${z0 + ((at / HEIGHT) % CHUNK)}`, k)
        cells[at + k] = cells[at + k + 1] = 0
      }
      // (One that no line goes by is too short to be drawn.)
      for (let k = n - 1; k >= 0; k--) {
        if (!isOldFence(cells[at + k])) continue
        // (A lamp's pole that was put on one comes down to the ground.)
        cells[at + k] = k < n - 1 ? cells[at + k + 1] : 0
        if (k === n - 1) n--
      }
      if (n && byWall?.has(at / HEIGHT) && isOldWall(cells[at + n - 1])) cells[at + n - 1] = 0
    }
    return cells
  }
  const groundAt = heightsOf({ chunk, fineOf: land.fineOf })
  const heightAt = (x: number, z: number): Ground | null => {
    const ground = groundAt(x, z)
    const [i, k] = [Math.floor(x), Math.floor(z)]
    const y = over.get(`${i},${k}`)
    return y === undefined ? ground : { y, under: [i, y - 1, k] }
  }
  const made = new Map<number, Stand[]>()
  const standsOf = (c: number) => {
    const known = made.get(c)
    if (known) return known
    const all = [...near.get(c)!].flatMap(([kind, line]) => stretchesAlong(kind, line, heightAt, (x, z) => chunkOf(x, z) === c))
    // (Not of a part of the land that is not here yet.)
    if (land.parts?.isReady(c) !== false) made.set(c, all)
    return all
  }
  return { ...land, chunk, standsOf: (c) => (near.has(c) ? [...(land.standsOf?.(c) ?? []), ...standsOf(c)] : (land.standsOf?.(c) ?? [])) }
}
