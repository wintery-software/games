// The ways into the buildings that have a room behind them (rooms.ts), as the land is drawn: found anew in each make of
// it, so a building drawn again keeps its room.

import { CHUNK, CHUNKS, cornerOf, type Grid, HEIGHT } from './grid'
import type { Land } from './land'
import { boundsOfArea, isInArea } from './places'
import type { Place, Side } from './rooms'
import { floorAt, isBlockedAt } from './walk'

/** A way in: the middle of its foot, the way it faces (out of the building), and how wide it is. */
export type Door = { place: string; x: number; y: number; z: number; nx: number; nz: number; w: number }

const FACES: Record<Side, [x: number, z: number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }
/** One is at a door from so far before it to so far in (m), and stands so far before it, come out. */
const BEFORE = 0.8
const BEHIND = 1.8
const COME_OUT = 1.7
/** How far a way in may be over or under who comes to it. */
const LEVEL = 1.6

export function doorsOf(land: Land, places: readonly Place[]): Door[] {
  return places.flatMap((place) => {
    const told = (place.doors ?? []).map(({ x, z, faces, w }): Door => {
      const [nx, nz] = typeof faces === 'string' ? FACES[faces] : faces
      return { place: place.id, x, z, y: -1, nx, nz, w }
    })
    const bounds = place.area && boundsOfArea(place.area)
    if (!bounds) return told
    const by: string[] = place.by ?? ['door']
    const [x0, z0, x1, z1] = bounds.map((v, i) => Math.min(CHUNKS - 1, Math.max(0, Math.floor((v + (i < 2 ? -1 : 1)) / CHUNK))))
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const c = cx * CHUNKS + cz
        const [ox, oz] = cornerOf(c)
        for (const p of land.fineOf(c)?.pieces ?? []) {
          if (p.isElsewhere || !by.includes(p.kind)) continue
          const w = Math.hypot(p.bx - p.ax, p.bz - p.az)
          const [nx, nz] = [-(p.bz - p.az) / w, (p.bx - p.ax) / w]
          const [x, z] = [ox + (p.ax + p.bx) / 2, oz + (p.az + p.bz) / 2]
          if (isInArea(place.area!, x - nx, z - nz)) told.push({ place: place.id, x, y: p.y, z, nx, nz, w })
        }
      }
    return told
  })
}

/** The way in someone is at. */
export function doorAt(doors: readonly Door[], at: { x: number; y: number; z: number }, slack = 0): Door | null {
  return (
    doors.find((d) => {
      const [dx, dz] = [at.x - d.x, at.z - d.z]
      const out = dx * d.nx + dz * d.nz
      return out < BEFORE + slack && out > -BEHIND - slack && Math.abs(dx * d.nz - dz * d.nx) < d.w / 2 + slack && (d.y < 0 || Math.abs(at.y - d.y) < LEVEL + slack)
    }) ?? null
  )
}
/** Where one stands, come out of a door, and the way they face; null where there is no room. */
export function outOf(grid: Grid, d: Door) {
  const [x, z] = [d.x + d.nx * COME_OUT, d.z + d.nz * COME_OUT]
  const { y } = floorAt(grid, [], x, z, d.y < 0 ? HEIGHT : d.y + LEVEL)
  return isBlockedAt(grid, [], x, y, z) ? null : { x, y, z, facing: Math.atan2(d.nx, d.nz) }
}
