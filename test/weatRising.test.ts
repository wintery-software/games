import { describe, expect, test } from 'vitest'
import { doorsOf } from '@/weat/doors'
import { World } from '@/weat/game'
import { chunkOf, Grid, HEIGHT, PART_SIZE } from '@/weat/grid'
import { LANDMARKS } from '@/weat/landmarks'
import { parkPlanes } from '@/weat/parkPlanes'
import { groundAt, nearestRoad, riseNear, RISE_R } from '@/weat/rising'
import { boundsOfArea } from '@/weat/places'
import { PLACES, planOf } from '@/weat/rooms/all'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { farOfLane } from '@/weat/traffic'
import { PLAYER_H, PLAYER_R } from '@/weat/walk'
import { through } from './weatVillage'
import { squaresHere, wholeLand } from './weatWholeLand'

const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const made = parkPlanes(await wholeLand())
const land = survivorsLand(made)
const grid = new Grid(squaresHere(land), solidsOf(land))
const isFree = (p: { x: number; y: number; z: number }) => !grid.isBlocked(p.x - PLAYER_R, p.y, p.z - PLAYER_R, p.x + PLAYER_R, p.y + PLAYER_H, p.z + PLAYER_R)
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

/** Whether what lies there is here, and is made: by a part that is not, it waits for that. */
const isMade = ({ x, z }: { x: number; z: number }) => land.parts?.isReady(chunkOf(x, z)) !== false

describe('up again near where one fell', () => {
  test('wherever that was: not far, by lot, on the open ground and dry, off the streets', () => {
    const rnd = seeded()
    for (let i = 0; i < 80; i++) {
      // (The corners and edges of the land too, and the middle of a building.)
      const at = i < 4 ? { x: i & 1 ? 2 : PART_SIZE - 2, z: i & 2 ? 2 : PART_SIZE - 2 } : { x: rnd() * PART_SIZE, z: rnd() * PART_SIZE }
      if (!isMade(at)) continue
      const p = riseNear(grid, land.roads, [], at, rnd)!
      expect(p, `${at.x}, ${at.z}`).not.toBeNull()
      expect(far(p, at)).toBeLessThanOrEqual(RISE_R)
      expect(isFree(p)).toBe(true)
      expect(p.y).toBe(grid.floorUnder(p.x, p.z, HEIGHT))
      expect(p.y).toBeGreaterThan(0)
      expect(farOfLane(p.x, p.z)).toBeGreaterThanOrEqual(5)
    }
    const { birthplace } = land
    const all = Array.from({ length: 40 }, () => riseNear(grid, land.roads, [], birthplace, rnd)!)
    expect(new Set(all.map((p) => `${p.x},${p.z}`)).size).toBeGreaterThan(35)
    expect(all.some((p) => far(p, birthplace) < 100)).toBe(true)
    expect(all.some((p) => far(p, birthplace) > 150)).toBe(true)
  }, 60_000)
  test('away from the robots, or as far as there is to go', () => {
    const { x, z } = land.birthplace
    const rnd = seeded(5)
    const mob = Array.from({ length: 60 }, () => ({ x: x + (rnd() - 0.5) * 400, z: z + (rnd() - 0.5) * 400 }))
    for (let i = 0; i < 10; i++) {
      const p = riseNear(grid, land.roads, mob, land.birthplace, rnd)!
      expect(Math.min(...mob.map((q) => far(p, q)))).toBeGreaterThan(14)
    }
  }, 60_000)

  test('the road a way is looked for to is the nearest of them all, the first of those as near', () => {
    const rnd = seeded(11)
    const roads = Array.from({ length: 2000 }, () => [Math.floor((rnd() - 0.5) * 3000), Math.floor((rnd() - 0.5) * 3000)] as [number, number])
    // (One where another is already: the one before it is the nearest.)
    roads.push([roads[5][0], roads[5][1]])
    const farOf = (x: number, z: number, [rx, rz]: readonly number[]) => Math.hypot(rx + 0.5 - x, rz + 0.5 - z)
    const nearest = (x: number, z: number) => roads.reduce((a, b) => (farOf(x, z, b) < farOf(x, z, a) ? b : a))
    const asked = [[roads[5][0] + 0.5, roads[5][1] + 0.5], ...Array.from({ length: 500 }, () => [(rnd() - 0.5) * 6000, (rnd() - 0.5) * 6000])]
    for (const [x, z] of asked) expect(nearestRoad(roads, x, z), `${x}, ${z}`).toBe(nearest(x, z))
    expect(nearestRoad([], 0, 0)).toBeUndefined()
  })
  test("a fall reads each of the land's roads once at most, however many places are tried", () => {
    // (Each place tried looks for its way to the nearest: by going through all of them, a tick took seconds.)
    let reads = 0
    const roads = new Proxy(land.roads, {
      get(to, key, by) {
        if (typeof key === 'string' && /^\d+$/.test(key)) reads++
        return Reflect.get(to, key, by)
      },
    })
    // (Robots all about: no place is quiet, and as many good ones as there are to be are tried.)
    const { x, z } = land.birthplace
    const mob = Array.from({ length: 25 * 25 }, (_, i) => ({ x: x - 240 + (i % 25) * 20, z: z - 240 + Math.floor(i / 25) * 20 }))
    const rnd = seeded(7)
    for (let i = 0; i < 2; i++) expect(riseNear(grid, roads, mob, land.birthplace, rnd)).not.toBeNull()
    expect(reads).toBeLessThan(2 * land.roads.length)
  }, 60_000)

  const none = { start: () => ({ asks: [], error: null }), step: () => ({ asks: [], error: null }), end: () => {} } as never
  const make = () => new World(none, made, undefined, seeded(), () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: false })
  /** They fall, from high up. */
  function fall(w: World, id: string) {
    const p = w.players.get(id)!
    p.health = 1
    p.fallFrom = p.y + 30
    w.hear(id, { t: 'me', x: p.x, y: p.y, z: p.z, facing: 0, isMoving: false })
    return p
  }
  test('in the world: near where they fell, and in the same place if they go before they are up', () => {
    const w = make()
    const p = w.join('a', '甲')
    const at = { x: p.x, z: p.z }
    fall(w, 'a')
    expect(p.isDown).toBe(true)
    const place = { x: p.x, z: p.z }
    expect(far(place, at)).toBeLessThanOrEqual(RISE_R)
    expect(far(place, at)).toBeGreaterThan(5)
    const kept = structuredClone(w.playerKept(p))
    w.hear('a', { t: 'rise' })
    expect(p).toMatchObject({ ...place, isDown: false })
    expect(isFree(p)).toBe(true)
    expect(make().join('a', '甲', kept)).toMatchObject(place)
  })
  test('fallen in a room, near its door', () => {
    const w = make()
    const p = w.join('a', '甲')
    const door = doorsOf(land, PLACES).find((d) => !planOf(d.place).isPrivate)!
    Object.assign(p, { x: door.x + door.nx * 0.5, y: Math.max(door.y, grid.floorUnder(door.x + door.nx, door.z + door.nz, HEIGHT)), z: door.z + door.nz * 0.5 })
    w.hear('a', { t: 'enter' })
    through(w, p)
    expect(p.inside).not.toBeNull()
    fall(w, 'a')
    expect(p.isDown).toBe(true)
    w.hear('a', { t: 'rise' })
    expect(p.inside).toBeNull()
    expect(far(p, door)).toBeLessThanOrEqual(RISE_R + 2)
    expect(isFree(p)).toBe(true)
  })
  test("every place the map names has a way to it: its door's, where there is a room behind it", () => {
    const doors = doorsOf(land, PLACES)
    const w = make()
    const p = w.join('a', '甲')
    const bad: string[] = []
    for (const { id, to } of LANDMARKS) {
      w.hear('a', { t: 'mark', at: to })
      for (let i = 0; i < 80; i++) w.tick(0.01)
      const at = p.mark!
      const own = doors.filter((d) => d.place === id)
      const near = own.length ? Math.min(...own.map((d) => far(d, at))) : far(to, at)
      if (near > 5) bad.push(`${id} ${near}`)
    }
    expect(bad).toEqual([])
  }, 60_000)
  test('a place marked on the map comes to where one can: to the door of a building with a room, else to the ground nearest', () => {
    const w = make()
    const p = w.join('a', '甲')
    const put = (x: number, z: number) => {
      w.hear('a', { t: 'mark', at: { x, z } })
      for (let i = 0; i < 80; i++) w.tick(0.01)
      return p.mark!
    }
    const { birthplace } = land
    expect(put(birthplace.x + 0.5, birthplace.z + 0.5)).toEqual({ x: birthplace.x + 0.5, z: birthplace.z + 0.5 })
    const [x0, z0, x1, z1] = boundsOfArea("McDonald's")!
    const door = put((x0 + x1) / 2, (z0 + z1) / 2)
    const doors = doorsOf(land, PLACES).filter((d) => d.place === 'mcdonalds')
    expect(Math.min(...doors.map((d) => far(d, door)))).toBeLessThan(2.5)
    // (The door nearest to there is on a deck, eight metres up.)
    const alba = put(626.6, 559.38)
    expect(grid.floorUnder(alba.x, alba.z, HEIGHT)).toBeLessThan(16)
    // (Any roof, wall or car: within reach of it, one can stand on the ground.)
    const rnd = seeded(9)
    for (let i = 0; i < 30; i++) {
      const to = { x: 20 + rnd() * (PART_SIZE - 40), z: 20 + rnd() * (PART_SIZE - 40) }
      if (!isMade(to)) continue
      const at = put(to.x, to.z)
      let isNear = false
      for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) isNear ||= Math.hypot(dx, dz) < 4 && groundAt(grid, Math.floor(at.x) + dx + 0.5, Math.floor(at.z) + dz + 0.5) !== null
      expect(isNear, `${at.x}, ${at.z}`).toBe(true)
    }
    w.hear('a', { t: 'mark', at: { x: 400, z: 400 } })
    w.hear('a', { t: 'mark', at: null })
    w.tick(0.01)
    expect(p.mark).toBeNull()
  }, 60_000)
})
