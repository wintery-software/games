// What becomes of a car that is shot at, struck and blown up.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { CAR_HEALTH, PANES, SEAT, spotOf, strikeOf, unharmed, type CarHarm } from '@/weat/carHarm'
import { harmedParts, seenHarm } from '@/weat/carModel'
import { AXLE, inCar, sizeOf } from '@/weat/cars'
import { World } from '@/weat/game'
import type { GearKind } from '@/weat/gear'
import { GUNS, type GunKind } from '@/weat/guns'
import { HEIGHT } from '@/weat/grid'
import { LAND_URL, readLand } from '@/weat/land'
import LANES from '@/weat/lanes.json'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import type { Car, Lane } from '@/weat/traffic'

const lanes: readonly Lane[] = LANES
const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))))
const seeded = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const long = lanes
  .map((l, i) => ({ i, l, far: Math.hypot(l.at.at(-2)! - l.at[0], l.at.at(-1)! - l.at[1]) }))
  .filter(({ l }) => !l.isTurn && l.at.length === 4)
  .sort((a, b) => b.far - a.far)[0]

/** A car on its way along a straight lane, and no other, with someone `across` to its left (its middle), armed; `isStill`: it stands. */
function scene({ seed = 3, across = 6, along = 0, isStill = true, kind = 'huntingRifle' as GearKind, look = 0 } = {}) {
  const w = new World(sandbox, land, undefined, seeded(seed), () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasZombies: true, hasCars: true })
  Object.assign(w.traffic, { come: () => {} })
  Object.assign(w.horde, { come: () => {} })
  const c = w.traffic.add(long.i, Math.floor(long.far / 2))
  c.look = look
  if (isStill) Object.assign(c, { v: 0, vTo: 0, thinkAt: Infinity })
  const p = w.join('a', 'a')
  const at = inCar(c, along, across)
  Object.assign(p, { x: at.x, z: at.z, y: w.grid.floorUnder(at.x, at.z, HEIGHT), sparedUntil: 0 })
  p.pack[p.hand = 0] = { kind, n: 1, left: 500, loaded: 500 }
  return { w, c, p }
}
function run(w: World, s: number, each?: () => void) {
  const news: News[] = []
  for (let i = 0; i < s * 10; i++) each?.(), w.tick(0.1), news.push(...w.drain().all.news)
  return news
}
/** Shots at a place of it, one after another as fast as it goes, `n` at the most, until `isDone`: how many. */
function shootAt(w: World, c: Car, kind: GunKind, aim: { along: number; across: number; high: number }, n: number, isDone: () => boolean) {
  for (let i = 0; i < n; i++) {
    if (isDone()) return i
    w.hear('a', { t: 'shoot', facing: 0, aim: { car: c.id, ...aim } })
    run(w, GUNS[kind].everyS + 0.1)
  }
  return n
}
const HEAD = { ...SEAT, high: 1.15 }

describe('where a shot goes into a car', () => {
  const { w, l } = sizeOf(0)
  /** From its left, level, at a height. */
  const from = (along: number, high: number, side = 1) => strikeOf(0, { along, across: side * 6, high }, { along: 0, across: -side, high: 0 }, 40)
  test('its tyres, each by itself', () => {
    expect(from(AXLE, 0.3)).toMatchObject({ part: 'tyre', at: 0, far: 6 - w / 2 })
    expect(from(AXLE, 0.3, -1)).toMatchObject({ part: 'tyre', at: 1 })
    expect(from(-AXLE, 0.3)).toMatchObject({ part: 'tyre', at: 2 })
    expect(from(-AXLE, 0.3, -1)).toMatchObject({ part: 'tyre', at: 3 })
    expect(from(0, 0.3)).toMatchObject({ part: 'body' })
  })
  test('its windows, and whoever drives behind them', () => {
    expect(from(SEAT.along, 1.1)).toMatchObject({ part: 'pane', at: PANES.indexOf('left'), isAtDriver: true })
    expect(from(-1.2, 1.1)).toMatchObject({ part: 'pane', at: PANES.indexOf('left'), isAtDriver: false })
    expect(strikeOf(0, { along: 8, across: SEAT.across, high: 1.1 }, { along: -1, across: 0, high: 0 }, 40)).toMatchObject({ part: 'pane', at: PANES.indexOf('front'), isAtDriver: true })
    expect(strikeOf(0, { along: -8, across: -0.5, high: 1.1 }, { along: 1, across: 0, high: 0 }, 40)).toMatchObject({ part: 'pane', at: PANES.indexOf('back'), isAtDriver: false })
  })
  test('over it, past it and short of it, nothing', () => {
    expect(from(0, 2)).toBeNull()
    expect(from(l, 0.6)).toBeNull()
    expect(strikeOf(0, { along: 0, across: 6, high: 0.6 }, { along: 0, across: -1, high: 0 }, 3)).toBeNull()
    expect(strikeOf(0, { along: 0, across: 6, high: 0.6 }, { along: 0, across: 1, high: 0 }, 30)).toBeNull()
    // (Down onto its hood.)
    expect(strikeOf(0, { along: 6, across: 0, high: 1.3 }, { along: -1, across: 0, high: -0.1 }, 40)).toMatchObject({ part: 'body' })
  })
})

describe('a car that is shot at', () => {
  test('its driver dies of a few shots, through the window fewer than half as many of a rifle than of a pistol', () => {
    const shots = (kind: GunKind) => {
      const { w, c } = scene({ kind })
      const n = shootAt(w, c, kind, HEAD, 20, () => c.harm.driver === 'dead')
      expect(c.harm.driver).toBe('dead')
      expect(c.harm.glass & (1 << PANES.indexOf('left'))).toBeTruthy()
      expect(c.harm.health).toBeGreaterThan(CAR_HEALTH * 0.7)
      return n
    }
    const [rifle, pistol] = [shots('huntingRifle'), shots('pistol')]
    expect(rifle).toBeGreaterThan(0)
    expect(pistol).toBeGreaterThan(rifle)
    expect(pistol).toBeLessThan(12)
  })
  test('glass takes some of the harm to one behind it, once', () => {
    const { w, c } = scene()
    const spot = { x: 0, y: 0, z: 0 }
    const at = { far: 1, part: 'pane', at: 2, isAtDriver: true } as const
    w.traffic['shot'](c, at, 40, spot, 'a')
    expect(c.driverHealth).toBeCloseTo(76)
    w.traffic['shot'](c, at, 40, spot, 'a')
    expect(c.driverHealth).toBeCloseTo(36)
  })
  test('with a tyre shot it rolls on a little, and stands', () => {
    const { w, c } = scene({ isStill: false })
    const v = c.v
    w.traffic['shot'](c, { far: 1, part: 'tyre', at: 1 }, 30, { x: 0, y: 0, z: 0 }, 'a')
    expect(c.harm.flat).toBe(2)
    run(w, 1)
    expect(c.v).toBeGreaterThan(v * 0.4)
    run(w, 7)
    expect(c.v).toBeLessThan(0.05)
    expect(c.harm.driver).toBe('in')
    expect(w.traffic.all.has(c.id)).toBe(true)
  })
  test('with its driver dead it rolls to a stop', () => {
    const { w, c } = scene({ isStill: false })
    w.traffic['hurtDriver'](c, 200)
    run(w, 9)
    expect(c.v).toBeLessThan(0.05)
  })
  test('it stands much, then burns, blows up, and is a wreck that stays', () => {
    const { w, c, p } = scene({ kind: 'huntingRifle', across: 14 })
    const n = shootAt(w, c, 'huntingRifle', { along: 0, across: 0, high: 0.6 }, 80, () => c.harm.health === 0)
    expect(n).toBeGreaterThan(5)
    expect(c.harm.burnS).toBeGreaterThan(0)
    const near = inCar(c, 0, -2)
    const z = w.horde.add('walker', near.x, c.y, near.z)
    const news = run(w, 6)
    expect(c.harm).toMatchObject({ isWreck: true, burnS: 0, flat: 15, glass: 15 })
    expect(news.some((m) => m.t === 'blast')).toBe(true)
    expect(news.some((m) => m.t === 'carHarm' && m.harm.isWreck)).toBe(true)
    expect(z.health).toBeLessThanOrEqual(0)
    expect(p.health).toBe(100)
    run(w, 40)
    expect(w.traffic.all.has(c.id)).toBe(true)
  })
  test('one who stands by as it blows up is thrown down', () => {
    const { w, c, p } = scene({ across: 2.6 })
    w.traffic['wear'](c, 9999, c, null)
    const news = run(w, 6)
    expect(news.some((m) => m.t === 'knocked' && m.id === 'a')).toBe(true)
    expect(p.health).toBeLessThan(80)
  })
  test('all the pellets of a shot are told of once', () => {
    const { w, c } = scene({ kind: 'shotgun', across: 4 })
    w.hear('a', { t: 'shoot', facing: 0, aim: { car: c.id, along: 0, across: 0, high: 0.6 } })
    const news = run(w, 0.1)
    expect(news.filter((m) => m.t === 'carHarm').length).toBe(1)
    expect(c.harm.health).toBeLessThan(CAR_HEALTH)
  })
  test('what is behind it is not struck', () => {
    const { w, c } = scene()
    const at = inCar(c, 0, -3)
    const z = w.horde.add('walker', at.x, c.y, at.z)
    const { health } = z
    w.hear('a', { t: 'shoot', facing: 0, aim: { car: c.id, along: 0, across: 0, high: 0.6 } })
    run(w, 0.1)
    expect(z.health).toBe(health)
  })
})

test('a bat dents it, as much as it would hurt anyone', () => {
  const { w, c, p } = scene({ across: 1.7, kind: 'bat' })
  w.hear('a', { t: 'swing', facing: Math.atan2(c.x - p.x, c.z - p.z) })
  const news = run(w, 0.1)
  expect(c.harm.health).toBeLessThan(CAR_HEALTH - 5)
  expect(c.harm.health).toBeGreaterThan(CAR_HEALTH - 80)
  expect(news.some((m) => m.t === 'carHarm')).toBe(true)
})

describe('what is pointed at on a car', () => {
  /** Looked at from above its left, down on a place of it. */
  const at = (along: number, across: number, high: number) => {
    const way = { along: 0, across: -0.8, high: -0.6 }
    return spotOf(0, { along, across: across + 8, high: high + 6 }, way)
  }
  test('a wheel, the head of whoever drives, and any other place as it is', () => {
    const { w } = sizeOf(0)
    expect(at(AXLE + 0.2, w / 2, 0.4)).toMatchObject({ along: AXLE, high: 0.33 })
    expect(at(-AXLE, w / 2, 0.3)).toMatchObject({ along: -AXLE, high: 0.33 })
    expect(at(SEAT.along, SEAT.across, 1.44)).toMatchObject(SEAT)
    expect(at(-1.2, 0, 1.44)!.along).toBeCloseTo(-1.2)
    expect(at(0, w / 2, 0.6)).toMatchObject({ along: 0 })
    expect(at(0, w / 2, 0.6)!.high).toBeCloseTo(0.6)
    expect(at(4, 0, 0.5)).toBeNull()
  })
  test('what is meant there is struck there, from every side of it', () => {
    for (let a = 0; a < 16; a++) {
      const from = { along: Math.sin((a * Math.PI) / 8) * 9, across: Math.cos((a * Math.PI) / 8) * 9, high: 1.05 }
      const to = { ...SEAT, high: at(SEAT.along, SEAT.across, 1.44)!.high }
      const far = Math.hypot(to.along - from.along, to.across - from.across)
      expect(strikeOf(0, from, { along: (to.along - from.along) / far, across: (to.across - from.across) / far, high: (to.high - from.high) / far }, 40), `${a}`).toMatchObject({ part: 'pane', isAtDriver: true })
    }
  })
})

test('one that has been harmed is drawn so: only what is seen builds it anew', () => {
  const whole = unharmed()
  expect(seenHarm(whole)).toBe('')
  expect(seenHarm({ ...whole, health: CAR_HEALTH - 10 })).toBe('')
  const states: CarHarm[] = [{ ...whole, flat: 5 }, { ...whole, glass: 4 }, { ...whole, health: 100 }, { ...whole, driver: 'dead' }, { ...whole, driver: 'out' }, { health: 0, flat: 15, glass: 15, driver: 'dead', burnS: 0, isWreck: true }]
  expect(new Set(states.map(seenHarm)).size).toBe(states.length)
  for (const look of [0, 12, 40])
    for (const s of states) {
      const { body, lamps } = harmedParts(look, 7, s)
      expect(body.attributes.position.count).toBeGreaterThan(300)
      expect(lamps.attributes.position.count > 0).toBe(!s.isWreck)
    }
})
