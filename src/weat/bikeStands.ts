// Where bicycles, scooters and motorcycles were left about the city: on the pavement by the kerb, at the same places for
// all, told by the squares of the land. Which are out just now is the traffic's to say (traffic.ts).

import { BIKE_KINDS, type BikeKind } from './bikes'
import { isByFence } from './fences'
import { isInside, type Grid } from './grid'
import { isGrass, kindOf } from './kinds'
import { numbers } from './numbers'

/** The land's squares for it (m a side). */
export const STANDS_SIDE = 64
/** `chance`: how often a square has any; the rest: how many of a hundred of those are which. */
export const STANDS = numbers('bikeStands', { chance: [0, 1], roadBike: [0, 100], mountainBike: [0, 100], electricBike: [0, 100], scooter: [0, 100], motorcycle: [0, 100], againMin: [1, 600] })
/** Rented scooters stand up to so many together, so far apart (m). */
const SCOOTERS = 3
const APART = 0.75
/** The kerb is looked for so far out from a lane (m), and a bike stands so far in from it. */
const KERB_FAR = [1.6, 13] as const
const STEP = 0.4
const IN = 0.85
/** It needs so much room round it, and so much over it (m); and the ground there goes up or down no more. */
const ROOM = 0.55
const LONG = 1.1
const HIGH = 1.8
const EVEN = 0.3
/** So many lanes' places of a square are tried. */
const TRIES = 20

export type BikeStand = { key: string; kind: BikeKind; x: number; y: number; z: number; facing: number; /** In its battery or its tank, of a full one. */ left: number }
type Dots = readonly { x: number; z: number; v: number }[]
type About = {
  grid: Grid
  /** The lanes near a place, by their numbers; a lane's places, a metre apart; whether it only leads round a corner; and how far a place is from the nearest lane. */
  near: (x: number, z: number, r: number) => readonly number[]
  dots: (lane: number) => Dots
  isTurn: (lane: number) => boolean
  farOf: (x: number, z: number) => number
}

/** Numbers from 0 to 1, the same for the same square. */
function seeded(i: number, k: number) {
  let s = (Math.imul(i, 73856093) ^ Math.imul(k, 19349663) ^ 0x5f3759df) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cellUnder = (grid: Grid, x: number, y: number, z: number) => grid.get(Math.floor(x), Math.max(0, Math.floor(y - 0.12)), Math.floor(z))
/** Paved, and no road. */
const isPavement = (cell: number) => !!cell && !isGrass(cell) && ['concrete', 'stone', 'tile', 'brick'].includes(kindOf(cell) ?? '')

/** Whether one can stand there, along `facing`. */
export function isRoomFor(grid: Grid, { x, y, z, facing }: Pick<BikeStand, 'x' | 'y' | 'z' | 'facing'>) {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)]
  return [-LONG, -LONG / 2, 0, LONG / 2, LONG].every((along) => {
    const [px, pz] = [x + sin * along, z + cos * along]
    return isInside(Math.floor(px), 0, Math.floor(pz)) && Math.abs(grid.floorUnder(px, pz, y + 1) - y) <= EVEN && !grid.isBlocked(px - ROOM, y + 0.3, pz - ROOM, px + ROOM, y + HIGH, pz + ROOM)
  })
}

/** What stands in a square of the land. */
export function standsIn(i: number, k: number, { grid, near, dots, isTurn, farOf }: About): BikeStand[] {
  const rnd = seeded(i, k)
  if (rnd() >= STANDS.chance) return []
  let at = rnd() * BIKE_KINDS.reduce((sum, kind) => sum + STANDS[kind], 0)
  const kind = BIKE_KINDS.find((one) => (at -= STANDS[one]) < 0) ?? BIKE_KINDS[0]
  const [mx, mz] = [(i + 0.5) * STANDS_SIDE, (k + 0.5) * STANDS_SIDE]
  const isIn = (x: number, z: number) => Math.abs(x - mx) <= STANDS_SIDE / 2 && Math.abs(z - mz) <= STANDS_SIDE / 2
  const lanes = near(mx, mz, STANDS_SIDE / 2).filter((lane) => !isTurn(lane))
  for (let tries = 0; lanes.length && tries < TRIES; tries++) {
    const way = dots(lanes[Math.floor(rnd() * lanes.length)])
    const n = Math.floor(rnd() * way.length)
    const turned = rnd()
    const left = 0.35 + 0.65 * rnd()
    const count = kind === 'scooter' ? 1 + Math.floor(rnd() * SCOOTERS) : 1
    const [a, b] = [way[Math.max(0, n - 1)], way[Math.min(way.length - 1, n + 1)]]
    const l = Math.hypot(b.x - a.x, b.z - a.z)
    if (!l || !isIn(way[n].x, way[n].z)) continue
    const [wx, wz] = [(b.x - a.x) / l, (b.z - a.z) / l]
    /** So far to the right of the lane, and on along it. */
    const beside = (off: number, on = 0) => ({ x: way[n].x - wz * off + wx * on, z: way[n].z + wx * off + wz * on })
    let y = grid.floorUnder(way[n].x, way[n].z, 1e4)
    for (let off = KERB_FAR[0]; off < KERB_FAR[1]; off += STEP) {
      const kerb = beside(off)
      if (!isInside(Math.floor(kerb.x), 0, Math.floor(kerb.z))) break
      const floor = grid.floorUnder(kerb.x, kerb.z, y + 0.7)
      if (Math.abs(floor - y) > 0.7) break
      y = floor
      if (!isPavement(cellUnder(grid, kerb.x, y, kerb.z))) continue
      // (Along the street, or, a motorcycle, with its back wheel to the kerb.)
      const facing = Math.atan2(wx, wz) + (kind === 'motorcycle' ? -0.9 : 0) + (turned < 0.5 ? Math.PI : 0) + (turned - 0.5) * 0.24
      const all = Array.from({ length: count }, (_, m): BikeStand => {
        const p = beside(off + IN, kind === 'scooter' ? m * APART : 0)
        return { key: `${i}/${k}/${m}`, kind, ...p, y: grid.floorUnder(p.x, p.z, y + 0.7), facing: kind === 'scooter' ? facing + Math.PI / 2 : facing, left }
      })
      const free = all.filter((s) => isPavement(cellUnder(grid, s.x, s.y, s.z)) && isRoomFor(grid, s) && !isByFence(s.x, s.z) && farOf(s.x, s.z) > 2.2)
      if (free.length) return free
      break
    }
  }
  return []
}
