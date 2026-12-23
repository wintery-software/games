// The planes (planes.ts), put on the land as it is opened, in cells of their own: all that looks at cells (what one
// sees over, how far a square is drawn) finds them there.

import { chunkOf, HEIGHT, inChunk, isInside } from './grid'
import { GROWTHS, heightOf } from './kinds'
import type { Land } from './land'
import { headingCell, PARKED, planeCell, PLANES, TURNS, type PlaneKind, type PlaneShape } from './planes'

const BODY = GROWTHS.planeBody.id
/** A body narrower than this (half, m) would have gaps in its cells. */
const NARROWEST = 0.72

/** What of a plane is over a place `along` it from its middle and `across`: from the ground up to a height, or at one height only (cells over its foot); null: nothing. */
export function overOf(kind: PlaneKind, along: number, across: number): { from: number; to: number } | null {
  const { l, span, r, y, wing, fin, engine }: PlaneShape = PLANES[kind]
  const side = Math.abs(across)
  const finTop = Math.floor(fin.top)
  if (Math.abs(along) < l / 2 && side < Math.max(r, NARROWEST)) return { from: 0, to: along < fin.z - 0.5 && along > fin.z - fin.root - fin.back && side < NARROWEST ? finTop : Math.round(y + r) }
  if (engine.x && Math.abs(side - engine.x) < engine.r + 0.1 && Math.abs(along - engine.z) < engine.l / 2) return { from: 1, to: Math.round(engine.y + engine.r) }
  const k = side / (span / 2)
  if (k > 1) return null
  const front = wing.z - wing.back * k
  // (A tip narrower than a cell still takes one.)
  const deep = Math.max(1.1, wing.root + (wing.tip - wing.root) * k)
  return along < front + 0.1 && along > front - deep ? { from: Math.floor(wing.y), to: Math.floor(wing.y) + 1 } : null
}

/** The land with its planes on it: only where nothing is. */
export function parkPlanes(land: Land): Land {
  /** For each square: the columns something of a plane is over, and how high (cells). */
  const squares = new Map<number, { x: number; z: number; from: number; to: number; isDown: boolean; cell: number }[]>()
  const tops = new Map<number, number>()
  const wide = new Map<number, number>()
  for (const p of PARKED) {
    const [mx, mz] = [Math.floor(p.x), Math.floor(p.z)]
    const cells = land.chunk(chunkOf(mx, mz))
    let foot = HEIGHT - 1
    while (foot > 0 && !heightOf(cells[inChunk(mx, foot - 1, mz)])) foot--
    const heading = (headingCell(p) * Math.PI * 2) / TURNS
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
    const { l, span } = PLANES[p.kind]
    const reach = Math.ceil(Math.max(l, span) / 2) + 1
    wide.set(chunkOf(mx, mz), Math.max(wide.get(chunkOf(mx, mz)) ?? 0, reach))
    for (let x = mx - reach; x <= mx + reach; x++)
      for (let z = mz - reach; z <= mz + reach; z++) {
        if (!isInside(x, 0, z)) continue
        const [dx, dz] = [x - mx, z - mz]
        const over = overOf(p.kind, dx * sin + dz * cos, dx * cos - dz * sin)
        if (!over) continue
        const c = chunkOf(x, z)
        if (!squares.has(c)) squares.set(c, [])
        squares.get(c)!.push({ x, z, from: foot + over.from, to: foot + over.to, isDown: !over.from, cell: x === mx && z === mz ? planeCell(p) : BODY })
        tops.set(c, Math.max(tops.get(c) ?? 0, foot + over.to))
      }
  }
  return {
    ...land,
    topOf: (c) => Math.max(land.topOf(c), tops.get(c) ?? 0),
    wideOf: (c) => wide.get(c) ?? 0,
    chunk: (c) => {
      const cells = land.chunk(c)
      for (const { x, z, from, to, isDown, cell } of squares.get(c) ?? []) {
        const column = inChunk(x, 0, z)
        for (let y = from; y < to; y++) if (!cells[column + y]) cells[column + y] = cell !== BODY && y === from ? cell : BODY
        // (Where the ground is lower there, down to it.)
        if (isDown) for (let y = from - 1; y > 0 && !cells[column + y]; y--) cells[column + y] = BODY
      }
      return cells
    },
  }
}
