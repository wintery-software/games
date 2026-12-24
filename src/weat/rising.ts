// Where one is up again after a fall: somewhere by lot, out of doors and not far from where they fell. They can stand
// there and walk away from it to the streets, but are not on one, where the cars stop for no one; and none of the robots
// is near, if there is such a place.

import { HEIGHT, isInside, isLand, type Grid } from './grid'
import { isMaterial, kindOf } from './kinds'
import type { Point } from './script'
import { farOfLane } from './traffic'
import { floorAt, isBlockedAt, isInWire } from './walk'

/** No farther than this from where they fell (m). */
export const RISE_R = 200
/** Nor so near the land's edge (m). */
const EDGE = 4
/** So near the middle of a lane cars may come (m): it is as wide as a car, and they steer round what is on it. And asphalt so near one is still the street. */
const LANE_R = 5
const STREET_R = 10
/** No robot is so near (m): farther than one sees. */
const QUIET_R = 25
/** So many places are looked at, at most; and of so many good ones with robots near, the one farthest from them is taken. */
const TRIES = 300
const GOOD_MAX = 6
/** The way to the street is looked for over so many cells, at most; one climbs so high and drops so far on it (m), up or down the same. */
const WAY_CELLS = 600
const CLIMB = 1.01
/** The ground is level to so much round where they stand (m). */
const LEVEL = 0.51

type Roads = readonly (readonly [number, number])[]
type Road = Roads[number]

/** The roads are kept by blocks of so many metres a side, for the nearest to be found among a few of them, not among all the land has. */
const ROADS_BLOCK = 64
type RoadsByBlock = { blocks: Map<number, { road: Road; n: number }[]>; from: [number, number]; to: [number, number] }
const byBlock = new WeakMap<Roads, RoadsByBlock>()
const blockOf = (v: number) => Math.floor(v / ROADS_BLOCK)
const blockKey = (i: number, k: number) => i * 65536 + k
/** How far it is to the middle of a road's cell. */
const farOfRoad = (x: number, z: number, [rx, rz]: Road) => Math.hypot(rx + 0.5 - x, rz + 0.5 - z)

/** The roads by block, sorted once for each list of them. */
function blocksOf(roads: Roads): RoadsByBlock {
  const known = byBlock.get(roads)
  if (known) return known
  const all: RoadsByBlock = { blocks: new Map(), from: [Infinity, Infinity], to: [-Infinity, -Infinity] }
  roads.forEach((road, n) => {
    const [i, k] = [blockOf(road[0] + 0.5), blockOf(road[1] + 0.5)]
    const key = blockKey(i, k)
    const block = all.blocks.get(key)
    if (block) block.push({ road, n })
    else all.blocks.set(key, [{ road, n }])
    all.from = [Math.min(all.from[0], i), Math.min(all.from[1], k)]
    all.to = [Math.max(all.to[0], i), Math.max(all.to[1], k)]
  })
  byBlock.set(roads, all)
  return all
}

/** The road nearest to (x, z), the first of those as near; none: there are none. Looked for in the blocks round it, the nearest first. */
export function nearestRoad(roads: Roads, x: number, z: number): Road | undefined {
  const { blocks, from, to } = blocksOf(roads)
  const [i, k] = [blockOf(x), blockOf(z)]
  const reach = Math.max(i - from[0], to[0] - i, k - from[1], to[1] - k)
  let best: { road: Road; n: number } | undefined
  let bestFar = Infinity
  for (let r = 0; r <= reach; r++) {
    for (let di = -r; di <= r; di++)
      for (let dk = -r; dk <= r; dk += Math.abs(di) === r ? 1 : 2 * r)
        for (const one of blocks.get(blockKey(i + di, k + dk)) ?? []) {
          const far = farOfRoad(x, z, one.road)
          if (far < bestFar || (far === bestFar && one.n < best!.n)) (best = one), (bestFar = far)
        }
    // (Whatever lies beyond these blocks is farther than that.)
    if (bestFar <= r * ROADS_BLOCK) break
  }
  return best?.road
}

/** The height of the ground at a cell's middle, if one can stand there under the open sky, on the ground itself (not on a roof, a car, a plane or a wall) and dry; else null. */
export function groundAt(grid: Grid, x: number, z: number): number | null {
  if (!grid.isKnown(x, z)) return null
  const y = grid.floorUnder(x, z, HEIGHT)
  if (y < grid.waterY || isBlockedAt(grid, [], x, y, z) || isInWire(grid, { x, y, z })) return null
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      const top = grid.floorUnder(x + dx, z + dz, HEIGHT)
      if (Math.abs(top - y) > LEVEL) return null
      // (Under a roof, a deck or a plane's wing there is room; the ground is solid all the way down.)
      for (let k = Math.ceil(top) - 1; k >= 0; k--) if (!isMaterial(kindOf(grid.get(Math.floor(x) + dx, k, Math.floor(z) + dz)))) return null
    }
  return y
}

/** Whether one gets from there to the nearest of the `roads` on foot. */
function isWayOut(grid: Grid, roads: Roads, from: Point) {
  const steps = wayOut(grid, roads, from, new Set(), WAY_CELLS)
  for (;;) {
    const { done, value } = steps.next()
    if (done) return value
  }
}
/** The same, a cell at a time. `seen`: the cells already found to have no way there; those looked at are added. */
function* wayOut(grid: Grid, roads: Roads, from: Point, seen: Set<string>, cells: number): Generator<void, boolean> {
  // (Not by going through all of them: this is done for each place looked at, many in a tick.)
  const to = nearestRoad(roads, from.x, from.z)
  if (!to) return false
  const farOf = (x: number, z: number) => farOfRoad(x, z, to)
  // (The cells nearest to it first, by whole metres.)
  const open: Point[][] = []
  const come = (p: Point) => {
    const key = `${p.x},${p.y},${p.z}`
    if (seen.has(key)) return
    seen.add(key)
    ;(open[Math.floor(farOf(p.x, p.z))] ??= []).push(p)
  }
  come(from)
  for (let n = 0; n < cells; n++) {
    const p = open.find((ring) => ring?.length)?.pop()
    if (!p) return false
    if (farOf(p.x, p.z) < 1) return true
    yield
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [x, z] = [p.x + dx, p.z + dz]
      if (!isInside(Math.floor(x), 0, Math.floor(z))) continue
      const { y } = floorAt(grid, [], x, z, p.y + CLIMB)
      if (Math.abs(y - p.y) <= CLIMB && !isBlockedAt(grid, [], x, y, z) && !isInWire(grid, { x, y, z }) && (y <= p.y || !isBlockedAt(grid, [], p.x, y, p.z))) come({ x, y, z })
    }
  }
  return false
}

/** Whether cars drive there, or at its edge. */
function isStreet(grid: Grid, { x, y, z }: Point) {
  const far = farOfLane(x, z)
  return far < LANE_R || (far < STREET_R && kindOf(grid.get(Math.floor(x), Math.ceil(y) - 1, Math.floor(z))) === 'asphalt')
}

type Flat = { x: number; z: number }
/** Where someone who fell at `at` is up again; null: nowhere about can one stand. */
export function riseNear(grid: Grid, roads: Roads, robots: readonly Flat[], at: Flat, rnd: () => number): Point | null {
  // (On a street only where there is nothing else.)
  return drawn(grid, roads, robots, at, rnd, (p) => !isStreet(grid, p)) ?? drawn(grid, roads, robots, at, rnd, () => true)
}
function drawn(grid: Grid, roads: Roads, robots: readonly Flat[], at: Flat, rnd: () => number, isFit: (p: Point) => boolean): Point | null {
  let best: { p: Point; quiet: number } | null = null
  for (let tries = 0, good = 0; tries < TRIES && good < GOOD_MAX; tries++) {
    // (Anywhere in the circle as likely as anywhere else.)
    const [far, way] = [RISE_R * Math.sqrt(rnd()), rnd() * Math.PI * 2]
    const [x, z] = [Math.floor(at.x + Math.cos(way) * far) + 0.5, Math.floor(at.z + Math.sin(way) * far) + 0.5]
    if (Math.hypot(x - at.x, z - at.z) > RISE_R || [-EDGE, EDGE].some((by) => !isLand(x + by, z) || !isLand(x, z + by))) continue
    const y = groundAt(grid, x, z)
    if (y === null || !isFit({ x, y, z }) || !isWayOut(grid, roads, { x, y, z })) continue
    good++
    const quiet = Math.min(...robots.map((q) => Math.hypot(q.x - x, q.z - z)))
    if (quiet > QUIET_R) return { x, y, z }
    if (!best || quiet > best.quiet) best = { p: { x, y, z }, quiet }
  }
  return best?.p ?? null
}

/** One who is stuck is put no nearer than this to where they are, nor so near a robot (m). */
const FREE_LEAST = 3
const FREE_QUIET_R = 12
/** The nearest place to where someone is stuck that is out of doors, off the streets, away from the robots, and with a way to the streets; null: none about. In small steps, as `reachableNear`. */
export function* freeNear(grid: Grid, roads: Roads, robots: readonly Flat[], at: Flat): Generator<void, Point | null> {
  const seen = new Set<string>()
  const [x0, z0] = [Math.floor(at.x) + 0.5, Math.floor(at.z) + 0.5]
  for (let r = FREE_LEAST; r <= NEAR_MAX; r++) {
    const ring: Flat[] = []
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz += Math.abs(dx) === r ? 1 : 2 * r) ring.push({ x: x0 + dx, z: z0 + dz })
    ring.sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))
    for (const { x, z } of ring) {
      yield
      const y = [-EDGE, EDGE].every((by) => isLand(x + by, z) && isLand(x, z + by)) ? groundAt(grid, x, z) : null
      if (y === null || isStreet(grid, { x, y, z }) || robots.some((q) => Math.hypot(q.x - x, q.z - z) < FREE_QUIET_R)) continue
      if (yield* wayOut(grid, roads, { x, y, z }, seen, MARK_CELLS)) return { x, y, z }
    }
  }
  return null
}

/** How far about a place marked on the map somewhere to stand is looked for (m); so near it (m), the mark can stay as it is; and over so many cells the way there is. */
const NEAR_MAX = 90
const AS_IS_R = 3
const MARK_CELLS = 3000
/** A place marked on the map, moved to where one can come: out of a building to its nearest door, if it has a way in, else to the nearest open ground. In small steps: it may take a second in all. */
export function* reachableNear(grid: Grid, roads: Roads, doorsOf: (at: Flat) => Point[], at: Flat): Generator<void, Flat> {
  const seen = new Set<string>()
  function* stands(x: number, z: number) {
    yield
    const y = isInside(Math.floor(x), 0, Math.floor(z)) ? groundAt(grid, x, z) : null
    return y !== null && (yield* wayOut(grid, roads, { x, y, z }, seen, MARK_CELLS))
  }
  const [x0, z0] = [Math.floor(at.x) + 0.5, Math.floor(at.z) + 0.5]
  for (let r = 0; r <= NEAR_MAX; r++) {
    let best: Flat | null = null
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz += Math.abs(dx) === r ? 1 : 2 * r) {
        const p = { x: x0 + dx, z: z0 + dz }
        if ((!best || Math.hypot(dx, dz) < Math.hypot(best.x - x0, best.z - z0)) && (yield* stands(p.x, p.z))) best = p
        if (!r) break
      }
    if (best) return Math.hypot(best.x - at.x, best.z - at.z) < AS_IS_R ? at : best
    if (r === 1) {
      // (Not one on a terrace or a deck, with no way up to it.)
      for (const door of doorsOf(at)) if (yield* wayOut(grid, roads, door, new Set(), MARK_CELLS)) return door
    }
  }
  return at
}
