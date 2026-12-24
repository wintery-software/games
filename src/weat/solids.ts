// What stands about on the land and is drawn as it lies, at whatever slant (fine.ts, its boxes: benches, posts, rails, the
// planks of the tower in the park): in the way as it is drawn, and stood on. The land's cells know nothing of it.

import { solidsOfStretch } from './fenceModel'
import { CHUNK, chunkOf, cornerOf, isLand, squaresRound } from './grid'
import type { Land } from './land'
import type { Stand } from './ruin'
import { isSpill, lookOfStand } from './ruinModel'

/** From its foot `y` to its `top`, about its middle: `w` and `d`, half of it along its turn (cos, sin) and across; gone with the cell `under` it. `isWire`: one walks into it, and stands on nothing there. `bars`: from so high it is bars alone, that a look and a shot go between. */
export type Solid = { x: number; z: number; y: number; top: number; cos: number; sin: number; w: number; d: number; under: readonly [x: number, y: number, z: number]; isWire?: true; bars?: number }
export type Solids = { /** All that reaches over the cell of (x, z). */ at: (x: number, z: number) => readonly Solid[]; /** The walls of a square as they are drawn, seen from above. */ walls: (c: number) => readonly Wall[]; /** The land's own (land.ts). */ isOpen?: (x: number, z: number) => boolean }
/** A piece of a wall as it is drawn (fine.ts), its cells on both sides of it: from one end to the other, and from its foot to its top. */
export type Wall = { ax: number; az: number; bx: number; bz: number; y: number; top: number }
/** A line from a place, going (dx, dz) and up by `rise` for each metre. */
export type Line = { x: number; y: number; z: number; dx: number; dz: number; rise: number }

/** What is smaller than this every way (m) is in no one's way: letters, pebbles. */
const LEAST = 0.35
/** The tower's planks stand closer than anyone is wide: what is within them is full too, or who got in never got out. */
const TOWER = { x: 487, z: 534.6, side: 3, h: 5, under: [487, 13, 534] } as const

const solidOf = (x: number, z: number, y: number, w: number, d: number, h: number, turn: number, under: Solid['under']): Solid => ({ x, z, y, top: y + h, cos: Math.cos(turn), sin: Math.sin(turn), w: w / 2, d: d / 2, under })
const TOWER_FULL = [0, Math.PI / 4].map((turn) => solidOf(TOWER.x, TOWER.z, TOWER.under[1], TOWER.side, TOWER.side, TOWER.h, turn, TOWER.under))

/** What is in the way of something a war has left there (ruin.ts). */
const solidsOfStand = (s: Stand): Solid[] => {
  const [sin, cos] = [Math.sin(s.turn), Math.cos(s.turn)]
  if (s.stretch) {
    return solidsOfStretch(s.kind, s.stretch).map(({ x, w, d, y, h, bars }) => ({ ...solidOf(s.x + x * cos, s.z - x * sin, s.y + y, w, d, h, -s.turn, s.under), ...(bars !== undefined && { bars: s.y + bars }) }))
  }
  if (isSpill(s.kind)) return []
  const { solids = [], isWire } = lookOfStand(s.kind)
  return solids.map(([u, v, w, d, h, y = 0]) => ({ ...solidOf(s.x + u * cos + v * sin, s.z - u * sin + v * cos, s.y + y, w, d, h, -s.turn, s.under), ...(isWire && { isWire }) }))
}

export const isOver = (s: Solid, x: number, z: number) => {
  const [dx, dz] = [x - s.x, z - s.z]
  return Math.abs(dx * s.cos + dz * s.sin) <= s.w && Math.abs(dz * s.cos - dx * s.sin) <= s.d
}
/** Whether any of it is in the box from (x0, z0) to (x1, z1). (Two such are apart only if they are along a side of one of them.) */
export function meets(s: Solid, x0: number, z0: number, x1: number, z1: number) {
  const [w, d] = [(x1 - x0) / 2, (z1 - z0) / 2]
  const [dx, dz] = [(x0 + x1) / 2 - s.x, (z0 + z1) / 2 - s.z]
  const [cos, sin] = [Math.abs(s.cos), Math.abs(s.sin)]
  return (
    Math.abs(dx) < w + s.w * cos + s.d * sin &&
    Math.abs(dz) < d + s.w * sin + s.d * cos &&
    Math.abs(dx * s.cos + dz * s.sin) < s.w + w * cos + d * sin &&
    Math.abs(dz * s.cos - dx * s.sin) < s.d + w * sin + d * cos
  )
}

/** How far along a line it comes to that, from outside; Infinity: it goes by, over, or between its bars. */
export function metAt(s: Solid, { x, y, z, dx, dz, rise }: Line) {
  let [into, out] = [-Infinity, Infinity]
  for (const [at, v, from, to] of [
    [(x - s.x) * s.cos + (z - s.z) * s.sin, dx * s.cos + dz * s.sin, -s.w, s.w],
    [(z - s.z) * s.cos - (x - s.x) * s.sin, dz * s.cos - dx * s.sin, -s.d, s.d],
    [y, rise, s.y, s.bars ?? s.top],
  ]) {
    if (Math.abs(v) < 1e-9) {
      if (at < from || at > to) return Infinity
      continue
    }
    const [a, b] = [(from - at) / v, (to - at) / v]
    into = Math.max(into, Math.min(a, b))
    out = Math.min(out, Math.max(a, b))
  }
  return into >= 0 && into <= out ? into : Infinity
}

const NONE: readonly Solid[] = []
const made = new WeakMap<Land, Solids>()

/** A land's: a square's is made as it is first asked for. */
export function solidsOf(land: Land): Solids {
  const known = made.get(land)
  if (known) return known
  const own = new Map<number, Solid[]>()
  const ownOf = (c: number) => {
    let all = own.get(c)
    if (all) return all
    const [x0, z0] = cornerOf(c)
    all = land.isFine(c)
      ? land.fineOf(c)!.boxes.filter((b) => Math.max(b.w, b.d, b.h) >= LEAST).map((b) => solidOf(x0 + b.x, z0 + b.z, b.y, b.w, b.d, b.h, b.turn, [x0 + b.under[0], b.under[1], z0 + b.under[2]]))
      : []
    all.push(...(land.standsOf?.(c) ?? []).flatMap(solidsOfStand))
    if (c === chunkOf(TOWER.under[0], TOWER.under[2]) && land.isFine(c)) all.push(...TOWER_FULL)
    own.set(c, all)
    return all
  }
  /** For each square, what reaches over each of its cells; null: nothing over any. */
  const squares = new Map<number, Map<number, Solid[]> | null>()
  const squareOf = (c: number) => {
    const was = squares.get(c)
    if (was !== undefined) return was
    const [x0, z0] = cornerOf(c)
    const cells = new Map<number, Solid[]>()
    // (What stands on a square beside it may reach over it.)
    for (const near of squaresRound(c))
      for (const s of ownOf(near)) {
        const [rx, rz] = [s.w * Math.abs(s.cos) + s.d * Math.abs(s.sin), s.w * Math.abs(s.sin) + s.d * Math.abs(s.cos)]
        for (let x = Math.max(x0, Math.floor(s.x - rx)); x <= Math.min(x0 + CHUNK - 1, Math.floor(s.x + rx)); x++)
          for (let z = Math.max(z0, Math.floor(s.z - rz)); z <= Math.min(z0 + CHUNK - 1, Math.floor(s.z + rz)); z++) {
            if (!meets(s, x, z, x + 1, z + 1)) continue
            const at = (x - x0) * CHUNK + z - z0
            cells.set(at, [...(cells.get(at) ?? []), s])
          }
      }
    const square = cells.size ? cells : null
    squares.set(c, square)
    return square
  }
  const walls = new Map<number, Wall[]>()
  const solids: Solids = {
    isOpen: land.isOpen,
    walls: (c) => {
      let all = walls.get(c)
      if (all) return all
      const [x0, z0] = cornerOf(c)
      all = (land.isFine(c) ? land.fineOf(c)!.pieces : []).filter((p) => !p.isElsewhere && p.kind !== 'open').map((p) => ({ ax: x0 + p.ax, az: z0 + p.az, bx: x0 + p.bx, bz: z0 + p.bz, y: p.y, top: p.y + p.h }))
      walls.set(c, all)
      return all
    },
    at: (x, z) => {
      if (!isLand(x, z)) return NONE
      return squareOf(chunkOf(x, z))?.get((x & (CHUNK - 1)) * CHUNK + (z & (CHUNK - 1))) ?? NONE
    },
  }
  made.set(land, solids)
  return solids
}
