// The ways into the buildings that have a room behind them (rooms.ts), as the land is drawn: found anew in each make of
// it, so a building drawn again keeps its room.

import { CHUNK, CHUNKS, cornerOf, type Grid, HEIGHT } from './grid'
import type { Land } from './land'
import { boundsOfArea, isInArea } from './places'
import type { GateKind } from './passage'
import type { Place, Side } from './rooms'
import { floorAt, isBlockedAt } from './walk'

/** A way in: the middle of its foot, the way it faces (out of the building), how wide it is, and how high where it is drawn (m); and what opens in it. */
export type Door = { place: string; kind: GateKind; x: number; y: number; z: number; nx: number; nz: number; w: number; h?: number }

export const FACES: Record<Side, [x: number, z: number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }
/** A door is at hand from so far before it to so far in, and so far past either side of it (m): in a hurry, too. One stands so far before it, come out. */
const BEFORE = 2.2
const BEHIND = 1.8
const PAST = 0.7
const COME_OUT = 1.7
/** How far a way in may be over or under who comes to it. */
const LEVEL = 1.6

export function doorsOf(land: Land, places: readonly Place[]): Door[] {
  return places.flatMap((place) => {
    if (place.isShut) return []
    const told = (place.doors ?? []).map(({ x, z, faces, w, kind = 'pull' }): Door => {
      const [nx, nz] = typeof faces === 'string' ? FACES[faces] : faces
      return { place: place.id, kind, x, z, y: -1, nx, nz, w }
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
          if (isInArea(place.area!, x - nx, z - nz)) told.push({ place: place.id, kind: p.kind === 'door' ? 'pull' : 'shutter', x, y: p.y, z, nx, nz, w, h: p.h })
        }
      }
    return told
  })
}

/** Whether someone on the land might go to it: no farther off than this (m). */
const ABOUT_R = 14
export const isAbout = (d: Door, at: { x: number; z: number }) => Math.hypot(d.x - at.x, d.z - at.z) < ABOUT_R
/** Before it, where one goes to use it. */
export const beforeOf = ({ x, z, nx, nz }: Door) => ({ x: x + nx * COME_OUT, z: z + nz * COME_OUT })
/** The way in at hand to someone: the nearest. */
export function doorAt(doors: readonly Door[], at: { x: number; y: number; z: number }, slack = 0): Door | null {
  let [best, least]: [Door | null, number] = [null, Infinity]
  for (const d of doors) {
    const [dx, dz] = [at.x - d.x, at.z - d.z]
    const out = dx * d.nx + dz * d.nz
    if (out > BEFORE + slack || out < -BEHIND - slack || Math.abs(dx * d.nz - dz * d.nx) > d.w / 2 + PAST + slack || (d.y >= 0 && Math.abs(at.y - d.y) > LEVEL + slack)) continue
    const far = Math.hypot(dx, dz)
    if (far < least) [best, least] = [d, far]
  }
  return best
}
/** Where one stands, come out of a door, and the way they face; null where there is no room. */
export function outOf(grid: Grid, d: Door) {
  const [x, z] = [d.x + d.nx * COME_OUT, d.z + d.nz * COME_OUT]
  const { y } = floorAt(grid, [], x, z, d.y < 0 ? HEIGHT : d.y + LEVEL)
  return isBlockedAt(grid, [], x, y, z) ? null : { x, y, z, facing: Math.atan2(d.nx, d.nz) }
}
