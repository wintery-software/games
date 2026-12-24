// A car a player takes: getting in and out, how it drives, what it burns, and what it does to whoever is in its way.


import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { CAR_STANDS, paneOf, unharmed } from '@/weat/carHarm'
import { inCar, ofCar, outOfCar, sizeOf } from '@/weat/cars'
import { burnt, crashCost, drive, DRIVE, filled, isAtPumps, powerOf, type Driven, type Wheel } from '@/weat/driving'
import { World } from '@/weat/game'
import { HEIGHT } from '@/weat/grid'
import { OPEN_LANES } from '@/weat/openLanes'
import type { FromWorld, News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import type { Car, Lane } from '@/weat/traffic'
import { isInFirstPart, wholeLand } from './weatWholeLand'

const lanes: readonly Lane[] = OPEN_LANES
const land = await wholeLand()
const seeded = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const long = lanes
  .map((l, i) => ({ i, l, far: Math.hypot(l.at.at(-2)! - l.at[0], l.at.at(-1)! - l.at[1]) }))
  .filter(({ l }) => !l.isTurn && l.at.length === 4 && isInFirstPart(l))
  // (By the longest there is too much at the kerb.)
  .sort((a, b) => b.far - a.far)[1]
const GAS: Wheel = { gas: 1, steer: 0, isBraking: false }
const REST: Wheel = { gas: 0, steer: 0, isBraking: false }

/** A car that stands on a long straight, no one in it, and someone at its door. */
function scene({ driver = 'out' as 'out' | 'dead' | 'in', at = 0.25, seed = 3 } = {}) {
  const w = new World(sandbox, land, undefined, seeded(seed), () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: true, hasCars: true })
  Object.assign(w.traffic, { come: () => {}, mind: () => {} })
  Object.assign(w.horde, { come: () => {} })
  const c = w.traffic.add(long.i, Math.floor(long.far * at))
  Object.assign(c, { v: 0, vTo: 0, thinkAt: Infinity, look: 0, fuel: 0.5 })
  c.harm.driver = driver
  const p = w.join('a', 'a')
  stand(w, p, inCar(c, 0.1, sizeOf(0).w / 2 + 0.5))
  p.sparedUntil = 0
  return { w, c, p }
}
const stand = (w: World, p: { x: number; y: number; z: number }, at: { x: number; z: number }) => Object.assign(p, at, { y: w.grid.floorUnder(at.x, at.z, HEIGHT) })
const board = (w: World, c: Car) => w.hear('a', { t: 'act', fixture: `seat ${c.id}`, ask: {} })
/** Driven as the page does it: moved on every 20th of a second, and told of. */
function ride(w: World, c: Car, s: number, wheel: Wheel | ((d: Driven) => Wheel), each?: (d: Driven) => void) {
  const news: News[] = []
  const own: FromWorld[] = []
  const d: Driven = { x: c.x, y: c.y, z: c.z, facing: c.facing, tilt: c.tilt, v: c.v, steer: 0 }
  for (let i = 0; i < s * 20; i++) {
    const hit = drive(d, c.look, typeof wheel === 'function' ? wheel(d) : wheel, powerOf(c.harm, c.fuel, c.look), 0.05, w.grid, [...w.traffic.all.values()].filter((o) => o !== c))
    w.hear('a', { t: 'drive', x: d.x, y: d.y, z: d.z, facing: d.facing, tilt: d.tilt, v: d.v, ...(hit.v && { hit }) })
    each?.(d)
    if (i % 2) continue
    w.tick(0.1)
    const out = w.drain()
    news.push(...out.all.news)
    own.push(...out.each.map((e) => e.msg))
  }
  return { d, news, own }
}

describe('getting in and out', () => {
  test('at its door, of one no one is in: they are where it is, and it is told of', () => {
    const { w, c, p } = scene()
    board(w, c)
    expect(p.drives).toBe(c.id)
    w.tick(0.1)
    expect(w.drain().all.news.some((n) => n.t === 'carHarm' && n.harm.driver === 'player' && n.harm.who === 'a')).toBe(true)
    w.hear('a', { t: 'alight' })
    expect(p.drives).toBeNull()
    expect(c.harm).toMatchObject({ driver: 'out' })
    expect(c.harm.who).toBeUndefined()
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(2)
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(1)
  })
  test('not of one with its driver in it, one that goes, burns, or is a wreck, nor from afar', () => {
    for (const change of [(c: Car) => void (c.harm.driver = 'in'), (c: Car) => void (c.v = 4), (c: Car) => void (c.harm.burnS = 3), (c: Car) => void (c.harm.isWreck = true)]) {
      const { w, c, p } = scene()
      change(c)
      board(w, c)
      expect(p.drives).toBeNull()
    }
    const { w, c, p } = scene()
    stand(w, p, inCar(c, 0, 5))
    board(w, c)
    expect(p.drives).toBeNull()
  })
  test('two are not at one wheel', () => {
    const { w, c, p } = scene()
    const q = w.join('b', 'b')
    stand(w, q, inCar(c, 0.1, -1.5))
    board(w, c)
    w.hear('b', { t: 'act', fixture: `seat ${c.id}`, ask: {} })
    expect([p.drives, q.drives]).toEqual([c.id, null])
  })
  test('whoever lies dead at its wheel is laid beside it, with what they had: no coins', () => {
    const lie = Array.from({ length: 6 }, () => {
      const { w, c, p } = scene({ driver: 'dead' })
      board(w, c)
      expect(p.drives).toBe(c.id)
      return [...w.drops.values()].map((d) => d.kind)
    }).flat()
    expect(lie).not.toContain('coins')
  })
  /** Cars that stand around a place in this one's own frame: so far along it and across it, and turned so. */
  const hem = (w: World, c: Car, at: [along: number, across: number, turn: number][]) =>
    at.map(([along, across, turn], i) => {
      const o = w.traffic.add(long.i, i * 8)
      const q = inCar(c, along, across)
      Object.assign(o, { ...q, y: w.grid.floorUnder(q.x, q.z, c.y + 1), facing: c.facing + turn, look: 0, v: 0, vTo: 0, way: [], thinkAt: Infinity })
      o.harm.driver = 'out'
      return o
    })
  const isInAny = (w: World, p: { x: number; y: number; z: number }) => [...w.traffic.all.values()].some((c) => outOfCar(p, 0.2, 1.7, c))
  /** The pocket at its left: one car beside it, one across at either end. */
  const POCKET: [number, number, number][] = [[0, sizeOf(0).w + 0.8, 0], [sizeOf(0).l / 2 + 1.1, 1.4, Math.PI / 2], [-sizeOf(0).l / 2 - 1.1, 1.4, Math.PI / 2]]
  test('where cars stand close at one side, they get out at the other', () => {
    const { w, c, p } = scene()
    board(w, c)
    hem(w, c, POCKET)
    w.hear('a', { t: 'alight' })
    expect(ofCar(c, p).across).toBeLessThan(-1)
    expect(isInAny(w, p)).toBe(false)
  })
  test('with cars all round it, they get out past them', () => {
    const { w, c, p } = scene()
    board(w, c)
    hem(w, c, [...POCKET, [0, -sizeOf(0).w - 0.8, 0], [sizeOf(0).l / 2 + 1.1, -1.4, Math.PI / 2], [-sizeOf(0).l / 2 - 1.1, -1.4, Math.PI / 2]])
    w.hear('a', { t: 'alight' })
    expect(isInAny(w, p)).toBe(false)
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(2)
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(9)
  })
  test('shut in between cars, they are let out after a few seconds, and not where there is a way', () => {
    const { w, c, p } = scene()
    p.sparedUntil = Infinity
    const cars = hem(w, c, POCKET)
    const at = inCar(c, 0.1, sizeOf(0).w / 2 + 0.4)
    stand(w, p, at)
    const run = (s: number) => { for (let i = 0; i < s * 10; i++) w.tick(0.1) }
    run(2)
    expect([p.x, p.z]).toEqual([at.x, at.z])
    w.drain()
    run(3)
    expect(isInAny(w, p)).toBe(false)
    expect(Math.hypot(p.x - at.x, p.z - at.z)).toBeGreaterThan(1)
    expect(w.drain().each.some((e) => e.to === 'a' && e.msg.t === 'back')).toBe(true)
    // (One of them gone: there is a way.)
    w.traffic.all.delete(cars[1].id)
    stand(w, p, at)
    run(6)
    expect([p.x, p.z]).toEqual([at.x, at.z])
  })
  test('out of one that goes fast they are thrown down, and it rolls on without them', () => {
    const { w, c, p } = scene()
    board(w, c)
    ride(w, c, 4, GAS)
    const { v, x, z } = c
    expect(v).toBeGreaterThan(8)
    w.hear('a', { t: 'alight' })
    expect(p.health).toBeLessThan(95)
    expect(p.flooredUntil).toBeGreaterThan(w.time)
    run(w, 1)
    expect(Math.hypot(c.x - x, c.z - z)).toBeGreaterThan(5)
    run(w, 14)
    expect(c.v).toBe(0)
    expect(w.traffic.all.has(c.id)).toBe(true)
  })
  test('one who leaves the world, falls or is put elsewhere is out of it', () => {
    const gone = scene()
    board(gone.w, gone.c)
    const kept = gone.w.leave('a')!
    expect(gone.c.harm.driver).toBe('out')
    expect(gone.w.grid.isBlocked(kept.x - 0.2, kept.y + 0.1, kept.z - 0.2, kept.x + 0.2, kept.y + 1.6, kept.z + 0.2)).toBe(false)
    const fallen = scene()
    board(fallen.w, fallen.c)
    fallen.w['hurt'](fallen.p, 999, { what: 'robot', by: null })
    expect(fallen.p.isDown).toBe(true)
    expect(fallen.p.drives).toBeNull()
    expect(fallen.c.harm.driver).toBe('out')
  })
})
function run(w: World, s: number) {
  const news: News[] = []
  for (let i = 0; i < s * 10; i++) w.tick(0.1), news.push(...w.drain().all.news)
  return news
}

describe('how it drives', () => {
  test('it pulls away to its best, and never faster; brakes sooner than it rolls out; backs up slowly', () => {
    const { w, c } = scene({ at: 0.2 })
    board(w, c)
    let most = 0
    const { own } = ride(w, c, 9, GAS, (d) => (most = Math.max(most, d.v)))
    expect(most).toBeGreaterThan(DRIVE.v * 0.75)
    expect(most).toBeLessThanOrEqual(DRIVE.v + 0.01)
    // (The world never had to put it back.)
    expect(own.some((m) => m.t === 'carBack')).toBe(false)
    ride(w, c, 2, { ...REST, isBraking: true })
    expect(Math.abs(c.v)).toBeLessThan(0.3)
    const back = ride(w, c, 3, { ...REST, gas: -1 })
    expect(back.d.v).toBeLessThan(-3)
    expect(back.d.v).toBeGreaterThan(-6)
  })
  test('to its left with the wheel to the left, and tighter the slower it goes', () => {
    const turn = (v: number) => {
      const { w } = scene()
      const d: Driven = { x: 300, y: 0, z: 300, facing: 0, tilt: 0, v, steer: 0 }
      const free = Object.assign(Object.create(w.grid), { isBlocked: () => false, floorUnder: () => 0 })
      for (let i = 0; i < 20; i++) (d.v = v), drive(d, 0, { ...REST, steer: 1 }, 1, 0.05, free, [])
      return d.facing / v
    }
    expect(turn(4)).toBeGreaterThan(0)
    expect(turn(4)).toBeGreaterThan(turn(14) * 1.5)
  })
  test('one with little health left, or a flat, goes slower; with no fuel, or alight, not at all', () => {
    const whole = unharmed()
    expect(powerOf(whole, 0.5, 0)).toBe(1)
    expect(powerOf({ ...whole, health: CAR_STANDS.health * 0.1 }, 0.5, 0)).toBeLessThan(0.6)
    expect(powerOf({ ...whole, flat: 1 }, 0.5, 0)).toBeLessThan(0.6)
    expect(powerOf(whole, 0, 0)).toBe(0)
    expect(powerOf({ ...whole, burnS: 2 }, 0.5, 0)).toBe(0)
  })
  test('it stops at a house, and is the worse for it', () => {
    const { w, c, p } = scene()
    board(w, c)
    // (Off the road, wherever that leads.)
    let hits = 0
    for (let i = 0; i < 6 && !hits; i++) {
      const { d } = ride(w, c, 3, (d) => ({ ...GAS, steer: d.v > 6 ? 0.6 : 0 }))
      if (c.harm.health < CAR_STANDS.health) hits++
      const r = 0.2
      expect(w.grid.isBlocked(d.x - r, d.y + 0.8, d.z - r, d.x + r, d.y + 1.3, d.z + r)).toBe(false)
    }
    expect(hits).toBe(1)
    expect(p.drives).toBe(c.id)
  })
  test('one told to be too far off, or in a wall, is put back', () => {
    const { w, c } = scene()
    board(w, c)
    const { x, z } = c
    w.hear('a', { t: 'drive', x: x + 60, y: c.y, z, facing: 0, tilt: 0, v: 10 })
    expect([c.x, c.z]).toEqual([x, z])
    expect(w.drain().each.some((e) => e.msg.t === 'carBack')).toBe(true)
  })
  test('hard into another car, both are worn', () => {
    const { w, c } = scene({ at: 0.2 })
    const o = w.traffic.add(long.i, Math.floor(long.far * 0.2) + 40)
    Object.assign(o, { v: 0, vTo: 0, thinkAt: Infinity })
    board(w, c)
    ride(w, c, 6, GAS)
    expect(c.harm.health).toBeLessThan(CAR_STANDS.health - 40)
    expect(o.harm.health).toBeLessThan(CAR_STANDS.health - 40)
    expect(crashCost(DRIVE.v)).toBeLessThan(CAR_STANDS.health * 0.4)
  })
})

describe('its fuel', () => {
  test('is burnt as it goes, and it goes no farther without', () => {
    const { w, c } = scene()
    board(w, c)
    c.fuel = burnt(10, 1.5)
    const { own } = ride(w, c, 5, GAS)
    expect(c.fuel).toBe(0)
    expect(own.some((m) => m.t === 'fuel' && m.left === 0)).toBe(true)
    ride(w, c, 14, GAS)
    expect(c.v).toBeLessThan(0.1)
  })
  test('is filled up at the pumps, standing', () => {
    const { w, c, p } = scene()
    board(w, c)
    stand(w, c, { x: 191, z: 660 })
    stand(w, p, c)
    c.fuel = 0.1
    expect(isAtPumps(c)).toBe(true)
    run(w, (1 / filled(1)) / 2)
    expect(c.fuel).toBeGreaterThan(0.5)
    run(w, (1 / filled(1)))
    expect(c.fuel).toBeGreaterThan(0.99)
  })
})

describe('whoever is in its way', () => {
  test('a robot is run down, to the credit of whoever drives; the engine brings those who hear it', () => {
    const { w, c, p } = scene()
    const at = inCar(c, 28, 0)
    const z = w.horde.add('humanoid', at.x, w.grid.floorUnder(at.x, at.z, c.y + 2), at.z)
    const aside = inCar(c, 4, 9)
    const y = w.horde.add('humanoid', aside.x, w.grid.floorUnder(aside.x, aside.z, c.y + 2), aside.z)
    y.facing = Math.atan2(y.x - c.x, y.z - c.z)
    board(w, c)
    const { news } = ride(w, c, 5, GAS)
    expect(news.some((n) => n.t === 'ram' && n.car === c.id)).toBe(true)
    expect(z.health).toBeLessThanOrEqual(0)
    expect(p.life.slain).toBe(1)
    expect(y.prey).toBe('a')
  })
  test('a player is thrown down, and it is known by whom', () => {
    const { w, c } = scene()
    const q = w.join('b', 'b')
    stand(w, q, inCar(c, 26, 0.6))
    q.sparedUntil = 0
    q.health = 12
    board(w, c)
    const { news } = ride(w, c, 5, GAS)
    expect(news.find((n) => n.t === 'died' && n.id === 'b')).toMatchObject({ cause: { what: 'car', by: { id: 'a' } } })
  })
  test('one of the same team is thrown down, unhurt', () => {
    const { w, c } = scene()
    const q = w.join('b', 'b')
    stand(w, q, inCar(c, 26, 0.6))
    q.sparedUntil = 0
    w.hear('a', { t: 'invite', id: 'b' })
    w.hear('b', { t: 'answer', id: 'a', isYes: true })
    board(w, c)
    const { news } = ride(w, c, 5, GAS)
    expect(news.some((n) => n.t === 'knocked' && n.id === 'b')).toBe(true)
    expect(news.some((n) => n.t === 'hurt' && n.id === 'b')).toBe(false)
  })
  test('robots beat on it, and get at whoever is in it once a window is broken', () => {
    const { w, c, p } = scene()
    board(w, c)
    for (const side of [2, -2]) { const at = inCar(c, 0, side); w.horde.add('humanoid', at.x, w.grid.floorUnder(at.x, at.z, c.y + 2), at.z) }
    run(w, 9)
    expect(c.harm.health).toBeLessThan(CAR_STANDS.health)
    expect(p.health).toBe(100)
    c.harm.glass = 4
    run(w, 9)
    expect(p.health).toBeLessThan(100)
  })
  test('a window keeps off what beats on its side, whatever the others are, until it breaks; and is seen to crack first', () => {
    const { w, c, p } = scene()
    board(w, c)
    c.harm.glass = 1 | 2 | 8
    const at = inCar(c, 0, 2)
    w.horde.add('humanoid', at.x, w.grid.floorUnder(at.x, at.z, c.y + 2), at.z)
    let isCracked = false
    for (let i = 0; i < 60 && paneOf(c.harm, 2) !== 'broken'; i++) {
      run(w, 1)
      isCracked ||= paneOf(c.harm, 2) === 'cracked'
      expect([p.health, p.effects]).toEqual([100, {}])
    }
    expect(isCracked).toBe(true)
    expect(c.harm.glass & 4).toBe(4)
    run(w, 9)
    expect(p.health).toBeLessThan(100)
  })
  test('one that bursts or sprays beside whole windows does them no harm, nor poisons them', () => {
    for (const kind of ['charger', 'sprayer'] as const) {
      const { w, c, p } = scene()
      board(w, c)
      const at = inCar(c, 0, kind === 'sprayer' ? 6 : 2)
      w.horde.add(kind, at.x, w.grid.floorUnder(at.x, at.z, c.y + 2), at.z)
      run(w, 8)
      expect(c.harm.health).toBeLessThan(CAR_STANDS.health)
      expect([p.health, p.effects]).toEqual([100, {}])
    }
  })
  test('what it runs into harms whoever is in it only if that breaks the window', () => {
    for (const v of [5, 8.5, 9.9, 10.5, 17]) {
      const { w, c, p } = scene()
      board(w, c)
      c.v = v
      w.traffic.crash(c, v, null, null)
      expect(c.harm.health).toBeLessThan(CAR_STANDS.health)
      expect(p.health < 100).toBe(c.harm.glass > 0)
      expect(p.health < 100).toBe(v > 10)
    }
  })
  test('it blows up under them: they are thrown out of it, and hurt', () => {
    const { w, c, p } = scene()
    board(w, c)
    w.traffic.wear(c, 9999, c, null)
    run(w, 6)
    expect(c.harm.isWreck).toBe(true)
    expect(p.drives).toBeNull()
    expect(p.health).toBeLessThan(80)
  })
})

test('its trunk is searched, once, for as long as it takes', () => {
  const { w, c, p } = scene()
  stand(w, p, inCar(c, -sizeOf(0).l / 2 - 0.6, 0))
  const search = (ask: object) => {
    w.hear('a', { t: 'act', fixture: `trunk ${c.id}`, ask: ask as Record<string, unknown> })
    return w.drain().each.map((e) => e.msg).flatMap((m) => (m.t === 'shows' ? [m.what as { is: string; s: number; got?: unknown[] }] : []))
  }
  const [begun] = search({})
  expect(begun.is).toBe('begun')
  run(w, begun.s)
  const [found] = search({ isDone: true })
  expect(found).toMatchObject({ is: 'found' })
  expect(found.got!.length).toBeGreaterThan(0)
  expect(search({})[0].is).toBe('empty')
})
