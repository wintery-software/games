// The taxis of the machines (driverless.ts), on the land itself: they come at a player, and can be got away from and
// destroyed; the other cars are as they were.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, expect, test } from 'vitest'

import { healthOf, isDriven } from '@/weat/carHarm'
import { BODIES, isElectric, isTaxi, LOADS, partAt, TAXI, TAXIS, TWO_SEATER } from '@/weat/cars'
import { TAXI_HUNT } from '@/weat/driverless'
import { World } from '@/weat/game'
import { HEIGHT } from '@/weat/grid'
import { OPEN_LANES } from '@/weat/openLanes'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import type { Car, Lane } from '@/weat/traffic'
import { isInFirstPart, wholeLand } from './weatWholeLand'

const lanes: readonly Lane[] = OPEN_LANES
const land = await wholeLand()
const NOON = Date.UTC(2026, 11, 21, 20)
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const make = (seed = 3, hasRobots: boolean | 'placed' = false) => new World(sandbox, land, undefined, seeded(seed), () => NOON, undefined, { isBuildable: false, hasRobots, hasCars: true })
function put(w: World, x: number, z: number, id = 'a') {
  const p = w.join(id, id)
  Object.assign(p, { x, z, y: w.grid.floorUnder(x, z, HEIGHT), sparedUntil: 0 })
  return p
}
function run(w: World, s: number, each?: () => void) {
  const news: News[] = []
  for (let i = 0; i < s * 10; i++) {
    each?.()
    w.tick(0.1)
    news.push(...w.drain().all.news)
  }
  return news
}
const alone = (w: World) => Object.assign(w.traffic, { come: () => {} })
const lengthOf = ({ at }: Lane) => at.reduce((far, _, i) => (i < 2 || i & 1 ? far : far + Math.hypot(at[i] - at[i - 2], at[i + 1] - at[i - 1])), 0)
const long = lanes
  .map((l, i) => ({ i, l, far: Math.hypot(l.at.at(-2)! - l.at[0], l.at.at(-1)! - l.at[1]) }))
  .filter(({ far, l }) => !l.isTurn && far > lengthOf(l) * 0.9998 && isInFirstPart(l))
  // (By the longest there is too much at the kerb.)
  .sort((a, b) => b.far - a.far)[1]
const along = (s: number, side = 0) => {
  const [x0, z0, x1, z1] = [long.l.at[0], long.l.at[1], long.l.at.at(-2)!, long.l.at.at(-1)!]
  const [dx, dz] = [(x1 - x0) / long.far, (z1 - z0) / long.far]
  return { x: x0 + dx * s - dz * side, z: z0 + dz * s + dx * side }
}
const START = 60
/** One comes along the road at someone `ahead` of it, `side` of its lane. */
function meeting(ahead: number, side = 0, seed = 3, look = TAXI) {
  const w = make(seed)
  alone(w)
  const c = w.traffic.add(long.i, START, look)
  const at = along(START + ahead, side)
  return { w, c, p: put(w, at.x, at.z) }
}

test('their looks are their own, after all the others', () => {
  expect(TAXIS).toEqual([BODIES * LOADS, BODIES * LOADS + 1])
  for (const look of TAXIS) {
    expect(isTaxi(look) && isElectric(look)).toBe(true)
    const { c } = meeting(200, 0, 3, look)
    expect([c.look, c.harm.driver, isDriven(c.harm)]).toEqual([look, 'machine', true])
  }
})
test('the golden one with two seats hunts as the other does', () => {
  const { w, c, p } = meeting(33, 5, 3, TWO_SEATER)
  const news = run(w, 14)
  expect(news.some((n) => n.t === 'honk' && n.id === c.id)).toBe(true)
  expect(p.health).toBeLessThan(100)
})
test('it sounds its horn at a player it sees, then leaves its lane and runs into them', () => {
  const { w, c, p } = meeting(33, 5)
  let struckAt = 0
  let honkedAt = 0
  let s = 0
  run(w, 14, () => {
    s += 0.1
    if (!honkedAt && c.hunt.who === p.id) honkedAt = s
    if (!struckAt && p.health < 100) struckAt = s
  })
  expect(honkedAt).toBeGreaterThan(0)
  expect(struckAt).toBeGreaterThan(honkedAt + TAXI_HUNT.warnS)
  expect(p.health).toBeGreaterThan(20)
  // (Having struck them it leaves them alone for a while.)
  expect(c.hunt.who).toBeNull()
})
test('the horn is told of', () => {
  const { w, c } = meeting(33)
  expect(run(w, 3).filter((n) => n.t === 'honk')).toEqual([{ t: 'honk', id: c.id, isLong: true }])
})
test('what it does is told as it changes: it finds someone, goes for them, and is done with them', () => {
  const { w, c } = meeting(33)
  const does = run(w, 14).flatMap((n) => (n.t === 'taxi' && n.id === c.id ? [n.does] : []))
  expect(does.slice(0, 2)).toEqual(['locks', 'charges'])
  expect(does).toContain('rests')
  expect(does.every((d, i) => d !== does[i - 1])).toBe(true)
  // (It backs only to go for them again.)
  for (const [i, d] of does.entries()) if (d === 'backs') expect(['charges', 'rests', undefined]).toContain(does[i + 1])
})
test('one who steps aside late is missed, and it comes round for another go', () => {
  const { w, c, p } = meeting(33, 4)
  let least = Infinity
  let turns = 0
  let isBy = false
  run(w, 20, () => {
    const far = Math.hypot(c.x - p.x, c.z - p.z)
    least = Math.min(least, far)
    // To the side it is not coming on, as fast as one runs.
    if (c.hunt.who && far < 11 && !p.flooredUntil) {
      const [sin, cos] = [Math.sin(c.facing), Math.cos(c.facing)]
      const s = (p.x - c.x) * cos - (p.z - c.z) * sin < 0 ? -1 : 1
      const to = { x: p.x + cos * s * 0.6, z: p.z - sin * s * 0.6 }
      if (!w.grid.isBlocked(to.x - 0.3, p.y + 0.6, to.z - 0.3, to.x + 0.3, p.y + 1.6, to.z + 0.3)) Object.assign(p, to, { y: w.grid.floorUnder(to.x, to.z, p.y + 1) })
    }
    if (c.v < -1 && !isBy) turns++
    isBy = c.v < -1
  })
  expect(least).toBeLessThan(6)
  expect(turns).toBeGreaterThan(0)
})
test('it gives up on one it no longer sees, and is back on a lane', () => {
  const { w, c, p } = meeting(30, 6)
  run(w, 4)
  expect(c.way.length).toBe(0)
  p.sparedUntil = Infinity
  let backAt = 0
  let s = 0
  run(w, 40, () => {
    s += 0.1
    if (!backAt && c.way.length) backAt = s
  })
  expect(backAt).toBeGreaterThan(0)
})
test('it lets those alone who are spared, and those out of a car', () => {
  const { w, c, p } = meeting(33)
  p.sparedUntil = Infinity
  run(w, 3, () => expect(c.hunt.who).toBeNull())
})
test('no one gets into it, and shots destroy it: it burns, blows up, and none comes there for a time', () => {
  const { w, c, p } = meeting(33)
  p.isSafe = true
  expect(partAt({ ...c, v: 0 }, { ...c })).toBeNull()
  let shots = 0
  const news = run(w, 12, () => {
    if (c.harm.burnS || c.harm.isWreck) return
    const far = Math.hypot(c.x - p.x, c.z - p.z)
    const at = { x: p.x, y: p.y + 1.2, z: p.z }
    w.traffic.inWay(at, (c.x - p.x) / far, (c.z - p.z) / far, 0, 50)?.hit(100, p.id, 0)
    shots++
  })
  expect(shots).toBeGreaterThan(healthOf(c.look) / 100)
  expect(shots).toBeLessThan((healthOf(c.look) / 100) * 3)
  expect(c.harm.isWreck).toBe(true)
  expect(p.xp).toBe(TAXI_HUNT.xp)
  expect(p.codex.filter((e) => e.startsWith('robot:'))).toEqual(['robot:driverless'])
  // (What it leaves is parts, and nothing else.)
  for (const d of w.drops.values()) expect(d.kind).toBe('parts')
  expect(news.some((n) => n.t === 'carHarm' && n.harm.isWreck)).toBe(true)
  expect((w.traffic as unknown as { isTaxiDue: (p: object) => boolean }).isTaxiDue(p)).toBe(false)
})
test('the codex has each for whoever destroys it, the golden one by itself, and for no one if none did', () => {
  for (const [look, by, met] of [[TWO_SEATER, 'a', ['robot:twoSeater']], [TAXI, null, []]] as const) {
    const { w, c, p } = meeting(33, 0, 3, look)
    p.isSafe = true
    w.traffic.wear(c, healthOf(look), c, by)
    run(w, 6)
    expect(c.harm.isWreck).toBe(true)
    expect(p.codex.filter((e) => e.startsWith('robot:'))).toEqual(met)
  }
})
test('one who shoots at it from afar has it after them', () => {
  const { w, c, p } = meeting(48)
  p.isSafe = true
  run(w, 0.2)
  expect(c.hunt.who).toBeNull()
  w.traffic.wear(c, 20, c, p.id)
  expect(c.hunt.who).toBe(p.id)
  expect(c.harm.health).toBe(healthOf(c.look) - 20)
})
test('it pushes the other machines aside and does them no harm', () => {
  const { w, c } = meeting(33)
  const at = along(START + 14)
  const z = w.horde.add('humanoid', at.x, w.grid.floorUnder(at.x, at.z, HEIGHT), at.z)
  const { health } = z
  run(w, 6, () => (z.health = Math.min(z.health, health)))
  expect(z.health).toBe(health)
  expect(c.harm.health).toBeGreaterThan(healthOf(c.look) * 0.8)
})
test('they come where there are machines, one at a time; else never', () => {
  for (const hasRobots of [true, false]) {
    const w = make(5, hasRobots)
    const at = along(long.far / 2, 9)
    put(w, at.x, at.z).sparedUntil = Infinity
    const seen = new Set<Car>()
    run(w, 420, () => {
      const taxis = [...w.traffic.all.values()].filter((c) => isTaxi(c.look))
      expect(taxis.length).toBeLessThan(2)
      taxis.forEach((c) => seen.add(c))
    })
    if (hasRobots) expect(seen.size).toBeGreaterThan(0)
    else expect(seen.size).toBe(0)
    expect(seen.size).toBeLessThan(5)
  }
})
test('destroyed by a player it leaves parts, more often than not; by itself, nothing', () => {
  const left = (by: string | null) =>
    [1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => {
      const { w, c } = meeting(60, 0, seed)
      w.traffic.wear(c, healthOf(c.look), c, by)
      run(w, 6)
      expect(c.harm.isWreck).toBe(true)
      return [...w.drops.values()].some((d) => d.kind === 'parts')
    }).length
  expect(left('a')).toBeGreaterThan(2)
  expect(left(null)).toBe(0)
})
