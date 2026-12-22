// A machine: what a code stone's code built, one body of cells that moves without turning. It is held together: a
// piece cut off from the rest falls from it. Legs and wheels walk it over the ground, propellers fly it.

import { Grid, SIZE } from './grid'
import { addTo, cellOf, costOf, isGrowth, isMaterial, isPart, isShape, kindOf, type Bag, type Facing, type Part } from './kinds'
import type { PieceAsk } from './script'

/** The largest machine: across, up, and in cells. */
export const MACHINE_W = 12
export const MACHINE_H = 10
export const PIECES_MAX = 200
/** What one propeller lifts (cells). */
export const LIFT = 25

/** A cell of a machine, from its middle at the lowest: where, and what (kinds.ts). */
export type Piece = [x: number, y: number, z: number, cell: number]

/** The pieces a script asked for, checked; or what is wrong with them, in the player's words. */
export function piecesOf(asks: PieceAsk[], have: readonly Piece[] = []): Piece[] | string {
  const at = new Map(have.map((p) => [p.slice(0, 3).join(), p] as const))
  if (!Array.isArray(asks)) return '搭建的内容有误'
  for (const ask of asks) {
    if (!Array.isArray(ask)) return '搭建的内容有误'
    const [kind, shape, facing, x, y, z] = ask
    if ((!isMaterial(kind) && !isPart(kind)) || kind === 'tablet') return `没有「${String(kind).slice(0, 20)}」这种材料或零件`
    if (!isShape(shape)) return `没有「${String(shape).slice(0, 20)}」这种形状`
    if (![x, y, z].every((v) => Number.isInteger(v) && Math.abs(v) < 64)) return '位置应为整数'
    // (A later one takes an earlier one's place.)
    at.set([x, y, z].join(), [x, y, z, cellOf(kind, isPart(kind) ? 'block' : shape, ((facing | 0) & 3) as Facing)])
  }
  const pieces = [...at.values()]
  if (!pieces.length) return []
  if (pieces.length > PIECES_MAX) return `最多 ${PIECES_MAX} 块，现在有 ${pieces.length} 块`
  const b = boundsOf(pieces)
  if (b.x1 - b.x0 > MACHINE_W || b.z1 - b.z0 > MACHINE_W || b.y1 - b.y0 > MACHINE_H) return `太大了：最大 ${MACHINE_W}×${MACHINE_W}×${MACHINE_H} 格`
  if (bodiesOf(pieces).length > 1) return '有的部分没有连在一起'
  return pieces
}

/** The box a machine's cells fill, from its middle: up to but not at x1, y1, z1. */
export function boundsOf(pieces: readonly Piece[]) {
  const b = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity }
  for (const [x, y, z] of pieces) {
    b.x0 = Math.min(b.x0, x)
    b.y0 = Math.min(b.y0, y)
    b.z0 = Math.min(b.z0, z)
    b.x1 = Math.max(b.x1, x + 1)
    b.y1 = Math.max(b.y1, y + 1)
    b.z1 = Math.max(b.z1, z + 1)
  }
  return b
}

/** The pieces, by what holds together (side to side, or edge to edge: a roof's steps, a leg at a deck's corner), the largest first. */
export function bodiesOf(pieces: readonly Piece[]): Piece[][] {
  const left = new Map<string, Piece>(pieces.map((p) => [`${p[0]},${p[1]},${p[2]}`, p] as const))
  const bodies: Piece[][] = []
  while (left.size) {
    const first = left.entries().next().value!
    left.delete(first[0])
    const body = [first[1]]
    for (let i = 0; i < body.length; i++) {
      const [x, y, z] = body[i]
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            const near = Math.abs(dx) + Math.abs(dy) + Math.abs(dz)
            if (near === 0 || near === 3) continue
            const key = `${x + dx},${y + dy},${z + dz}`
            const p = left.get(key)
            if (p) left.delete(key), body.push(p)
          }
    }
    bodies.push(body)
  }
  return bodies.sort((a, b) => b.length - a.length)
}

/** How many of each part it still has. */
export function partsOf(pieces: readonly Piece[]) {
  const parts: Partial<Record<Part, number>> = {}
  for (const p of pieces) {
    const k = kindOf(p[3])
    if (isPart(k)) parts[k] = (parts[k] ?? 0) + 1
  }
  return parts
}

/** What the pieces are worth in materials. */
export function worthOf(pieces: readonly Piece[]): Bag {
  const bag: Bag = {}
  for (const p of pieces) addTo(bag, costOf(kindOf(p[3])!))
  return bag
}

/** Whether a machine at (x, y, z) runs into anything of the land. Growing things are run down by one that walks (`fells`). */
export function isClear(grid: Grid, pieces: readonly Piece[], x: number, y: number, z: number, fells = false) {
  const e = 1e-3
  for (const [px, py, pz] of pieces) {
    const [x0, y0, z0] = [x + px, y + py, z + pz]
    if (x0 < 0 || z0 < 0 || x0 + 1 > SIZE || z0 + 1 > SIZE || y0 < 0) return false
    for (let i = Math.floor(x0 + e); i <= Math.floor(x0 + 1 - e); i++)
      for (let k = Math.floor(z0 + e); k <= Math.floor(z0 + 1 - e); k++)
        for (let j = Math.floor(y0 + e); j <= Math.floor(y0 + 1 - e); j++) {
          const cell = grid.get(i, j, k)
          if (cell && !(fells && isGrowth(kindOf(cell)))) return false
        }
  }
  return true
}

/** The height the lowest pieces of a machine at (x, z) stand at, looking down from `from`: the highest ground under any of them. */
export function standingY(grid: Grid, pieces: readonly Piece[], x: number, z: number, from: number) {
  const y0 = boundsOf(pieces).y0
  const e = 1e-3
  let y = 0
  for (const [px, py, pz] of pieces) {
    if (py !== y0) continue
    for (const cx of [x + px + e, x + px + 1 - e])
      for (const cz of [z + pz + e, z + pz + 1 - e]) {
        let top = grid.floorUnder(cx, cz, from + y0)
        // (What grows is stood through, not on.)
        while (top > 0 && isGrowth(kindOf(grid.get(Math.floor(cx), Math.ceil(top) - 1, Math.floor(cz))))) top = grid.floorUnder(cx, cz, Math.ceil(top) - 1)
        y = Math.max(y, top)
      }
  }
  return y - y0
}
