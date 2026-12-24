// What goes on two wheels: how each goes and on what, who rides it, what throws them off, where they stand about the city,
// and how they are drawn.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { bikeParts } from '@/weat/bikeModel'
import { BIKE_KINDS, bikeLook, bikeOf, BIKES, isBike, leanOf, RIDES, RIDING, type BikeKind } from '@/weat/bikes'
import { BikeWheels } from '@/weat/bikeWheels'
import { STANDS_SIDE, standsIn, type BikeStand } from '@/weat/bikeStands'
import { healthOf, strikeOf, unharmed } from '@/weat/carHarm'
import { TAXIS } from '@/weat/cars'
import { drive, goingOf, ridePowerOf, type Driven, type Wheel } from '@/weat/driving'
import { isByFence } from '@/weat/fences'
import { World } from '@/weat/game'
import { HEIGHT } from '@/weat/grid'
import { OPEN_LANES } from '@/weat/openLanes'
import { linesOf } from '@/weat/lines'
import type { FromWorld, News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { type Car, dotsOf, type Lane } from '@/weat/traffic'
import { isHere, isInFirstPart, wholeLand } from './weatWholeLand'

const lanes: readonly Lane[] = OPEN_LANES
const land = await wholeLand()
const seeded = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const long = lanes
  .map((l) => ({ l, far: Math.hypot(l.at.at(-2)! - l.at[0], l.at.at(-1)! - l.at[1]) }))
  .filter(({ l }) => !l.isTurn && l.at.length === 4 && isInFirstPart(l))
  .sort((a, b) => b.far - a.far)[0]
const GAS: Wheel = { gas: 1, steer: 0, isBraking: false }
const REST: Wheel = { gas: 0, steer: 0, isBraking: false }

/** One stands on a long straight, and someone beside it. */
function scene(kind: BikeKind, { at = 0.1, left = 1 } = {}) {
  const w = new World(sandbox, land, undefined, seeded(3), () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: true, hasCars: true })
  Object.assign(w.traffic, { come: () => {}, mind: () => {}, setOut: () => {} })
  Object.assign(w.horde, { come: () => {} })
  const [x0, z0, x1, z1] = long.l.at
  const [sin, cos] = [(x1 - x0) / long.far, (z1 - z0) / long.far]
  const [x, z] = [x0 + sin * long.far * at, z0 + cos * long.far * at]
  const c = w.traffic.park(kind, { x, y: w.grid.floorUnder(x, z, HEIGHT), z, facing: Math.atan2(sin, cos) }, left)
  const p = w.join('a', 'a')
  Object.assign(p, { x: x + cos * 0.8, z: z - sin * 0.8, y: c.y, sparedUntil: 0 })
  return { w, c, p }
}
const board = (w: World, c: Car) => w.hear('a', { t: 'act', fixture: `seat ${c.id}`, ask: {} })
/** Ridden as the page does it: moved on every 20th of a second, and told of. */
function ride(w: World, c: Car, s: number, wheel: Wheel | ((d: Driven) => Wheel)) {
  const news: News[] = []
  const own: FromWorld[] = []
  const d: Driven = { x: c.x, y: c.y, z: c.z, facing: c.facing, tilt: c.tilt, v: c.v, steer: 0 }
  let fastest = 0
  for (let i = 0; i < s * 20; i++) {
    const is = typeof wheel === 'function' ? wheel(d) : wheel
    const hit = drive(d, c.look, is, ridePowerOf(c.look, c.harm, c.fuel, 1, false), 0.05, w.grid, [...w.traffic.all.values()].filter((o) => o !== c))
    w.hear('a', { t: 'drive', x: d.x, y: d.y, z: d.z, facing: d.facing, tilt: d.tilt, v: d.v, ...(is.gas > 0 && { isTrodden: true as const }), ...(hit.v && { hit }) })
    fastest = Math.max(fastest, d.v)
    if (i % 2) continue
    w.tick(0.1)
    const out = w.drain()
    news.push(...out.all.news)
    own.push(...out.each.map((e) => e.msg))
  }
  return { d, news, own, fastest }
}

test('each look is of one kind, and no car’s', () => {
  for (const kind of BIKE_KINDS) for (const paint of [0, 1, 2, 3]) expect(bikeOf(bikeLook(kind, paint))).toBe(kind)
  for (const look of [0, 15, 63, ...TAXIS]) expect(isBike(look)).toBe(false)
})

describe('on the road', () => {
  test.each(BIKE_KINDS)('%s: got on, ridden to its own speed, and got off', (kind) => {
    const { w, c, p } = scene(kind)
    board(w, c)
    expect(p.drives).toBe(c.id)
    const { fastest, own } = ride(w, c, kind === 'motorcycle' ? 7 : 14, GAS)
    expect(fastest).toBeGreaterThan(goingOf(c.look).v * 0.85)
    expect(fastest).toBeLessThan(goingOf(c.look).v * RIDING.downhill + 0.1)
    expect(own.some((m) => m.t === 'carBack')).toBe(false)
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(0.1)
    ride(w, c, 12, { ...REST, isBraking: true })
    w.hear('a', { t: 'alight' })
    expect(p.drives).toBeNull()
    expect(c.harm.driver).toBe('out')
    expect(c.harm.isFallen).toBeFalsy()
  })
  test('legs take stamina, a motor spares it, and only a motor burns anything', () => {
    const spent = Object.fromEntries(
      BIKE_KINDS.map((kind) => {
        const { w, c, p } = scene(kind)
        board(w, c)
        const was = p.stamina.left
        ride(w, c, 10, GAS)
        return [kind, { stamina: was - p.stamina.left, left: c.fuel }]
      }),
    )
    expect(spent.roadBike.stamina).toBeGreaterThan(0.5)
    expect(spent.mountainBike.stamina).toBeGreaterThan(0.5)
    expect(spent.electricBike.stamina).toBeLessThan(spent.mountainBike.stamina / 2)
    expect(spent.motorcycle.stamina).toBe(0)
    for (const kind of BIKE_KINDS) expect(spent[kind].left < 1, kind).toBe(BIKES[kind].goesBy !== 'legs')
  })
  test('with nothing left, a motorcycle stands, and what has pedals still goes', () => {
    for (const [kind, isGoing] of [['motorcycle', false], ['electricBike', true]] as const) {
      const { w, c } = scene(kind, { left: 0 })
      board(w, c)
      const { fastest } = ride(w, c, 6, GAS)
      expect(fastest > 2, kind).toBe(isGoing)
      expect(fastest).toBeLessThan(RIDES[kind].v * 0.9)
    }
  })
  test('whoever rides is thrown off by what they run into, and it lies there', () => {
    const { w, c, p } = scene('motorcycle')
    board(w, c)
    const { v } = ride(w, c, 5, GAS).d
    expect(v).toBeGreaterThan(RIDING.throwV)
    const health = p.health
    w.hear('a', { t: 'drive', x: c.x, y: c.y, z: c.z, facing: c.facing, tilt: c.tilt, v: 0, hit: { v, car: null } })
    expect(p.drives).toBeNull()
    expect(p.health).toBeLessThan(health)
    expect(c.harm.isFallen).toBe(true)
    expect(c.harm.health).toBeLessThan(healthOf(c.look))
    // Picked up again, it stands.
    for (let i = 0; i < 80; i++) w.tick(0.1)
    if (p.health <= 0) return
    Object.assign(p, { x: c.x, z: c.z, y: c.y })
    board(w, c)
    expect(p.drives).toBe(c.id)
    expect(c.harm.isFallen).toBeFalsy()
  })
})

test('a shot strikes its wheels and its frame, and goes by over it', () => {
  const look = bikeLook('roadBike')
  const at = (along: number, high: number) => strikeOf(look, { along, across: 5, high }, { along: 0, across: -1, high: 0 }, 50)?.part
  expect(at(BIKES.roadBike.axle, BIKES.roadBike.r)).toBe('tyre')
  expect(at(0, 0.6)).toBe('body')
  expect(at(0, 1.4)).toBeUndefined()
})
test('it leans into its bend, the more the faster', () => {
  expect(leanOf('motorcycle', 8, 0.1)).toBeGreaterThan(leanOf('motorcycle', 4, 0.1))
  expect(Math.sign(leanOf('roadBike', 5, -0.2))).toBe(-1)
})

test('they stand about the streets, few, on the pavement, clear of what is there', () => {
  const w = new World(sandbox, land, undefined, seeded(3), () => 0, undefined, { isBuildable: false, hasRobots: false, hasCars: true })
  const lines = linesOf(lanes)
  const kept = new Map<number, ReturnType<typeof dotsOf>>()
  const dots = (lane: number) => kept.get(lane) ?? (kept.set(lane, dotsOf(lanes[lane])), kept.get(lane)!)
  const all: BikeStand[] = []
  const n = Math.floor(1000 / STANDS_SIDE)
  const was = performance.now()
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (isHere(i * STANDS_SIDE, k * STANDS_SIDE)) all.push(...standsIn(i, k, { grid: w.grid, near: (x, z, r) => lines.near(x, z, r), dots, isTurn: (lane) => !!lanes[lane].isTurn, farOf: () => 9 }))
  const ms = (performance.now() - was) / (n * n)
  const count = Object.fromEntries(BIKE_KINDS.map((kind) => [kind, all.filter((s) => s.kind === kind).length]))
  if (process.env.TELLS) console.log(count, all.length, `${ms.toFixed(2)} ms a square`, all.map((s) => `${s.kind} ${s.x.toFixed(0)} ${s.z.toFixed(0)} ${s.facing.toFixed(2)}`).join('\n'))
  for (const kind of BIKE_KINDS) expect(count[kind], kind).toBeGreaterThan(2)
  expect(all.length).toBeLessThan(n * n)
  for (const s of all) {
    expect(isByFence(s.x, s.z)).toBe(false)
    expect(Math.abs(w.grid.floorUnder(s.x, s.z, s.y + 1) - s.y)).toBeLessThan(0.05)
  }
})

describe('drawn', () => {
  /** Triangles. */
  const count = (g: { index: { count: number } | null; attributes: Record<string, { count: number }> }) => (g.index?.count ?? g.attributes.position.count) / 3
  test.each(BIKE_KINDS)('%s: of few triangles, as large as it is, and on the ground', (kind) => {
    for (const harm of [undefined, { ...unharmed(bikeLook(kind)), driver: 'player' as const }]) {
      const { body, moving } = bikeParts(bikeLook(kind), harm)
      expect(count(body) + count(moving.geometry)).toBeLessThan(3400)
      body.computeBoundingBox()
      moving.geometry.computeBoundingBox()
      const box = body.boundingBox!.clone().union(moving.geometry.boundingBox!)
      expect(box.min.y).toBeGreaterThan(-0.03)
      expect(box.min.y).toBeLessThan(0.03)
      expect(Math.abs(box.max.z - box.min.z - BIKES[kind].l)).toBeLessThan(0.16)
    }
  })
  test('its wheels go round with the ground, and its cranks only while they are trodden', () => {
    const wheels = new BikeWheels(bikeParts(bikeLook('roadBike')).moving)
    const { trodden } = wheels
    wheels.roll(0.2, 0, 0, false, 0.05)
    expect(wheels.rolled).toBeCloseTo(0.2 / BIKES.roadBike.r)
    expect(wheels.trodden).toBe(trodden)
    wheels.roll(0.2, 0, 0.3, true, 0.05)
    expect(wheels.trodden).toBeGreaterThan(trodden)
    expect(wheels.steer).toBeCloseTo(0.3)
  })
})
