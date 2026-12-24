// What becomes of a car that is shot at, struck and blown up.


import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { CAR_STANDS, driveHealth, PANES, SEAT, spotOf, strikeOf, unharmed, type CarHarm } from '@/weat/carHarm'
import { harmedParts, seenHarm } from '@/weat/carModel'
import { AXLE, inCar, sizeOf, taxiLook } from '@/weat/cars'
import { World } from '@/weat/game'
import type { GearKind } from '@/weat/gear'
import { GUNS, type GunKind, PIERCE } from '@/weat/guns'
import { HEIGHT } from '@/weat/grid'
import { OPEN_LANES } from '@/weat/openLanes'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import type { Car, Lane, Temper } from '@/weat/traffic'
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
  .sort((a, b) => b.far - a.far)[0]

/** A car on its way along a straight lane, and no other, with someone `across` to its left (its middle), armed; `isStill`: it stands; `isNumb`: its driver minds nothing. */
function scene({ seed = 3, across = 6, along = 0, isStill = true, isNumb = true, kind = 'huntingRifle' as GearKind, look = 0 } = {}) {
  const w = new World(sandbox, land, undefined, seeded(seed), () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: true, hasCars: true })
  Object.assign(w.traffic, { come: () => {} })
  Object.assign(w.horde, { come: () => {} })
  if (isNumb) Object.assign(w.traffic, { mind: () => {}, frighten: () => {} })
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
      expect(c.harm.health).toBeGreaterThan(CAR_STANDS.health * 0.7)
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
    w.traffic['hurtDriver'](c, 200, 'a', 'player')
    run(w, 9)
    expect(c.v).toBeLessThan(0.05)
  })
  test('it stands much, then burns, blows up, and is a wreck that stays', () => {
    const { w, c, p } = scene({ kind: 'huntingRifle', across: 14 })
    const n = shootAt(w, c, 'huntingRifle', { along: 0, across: 0, high: 0.6 }, 80, () => c.harm.health === 0)
    expect(n).toBeGreaterThan(5)
    expect(c.harm.burnS).toBeGreaterThan(0)
    const near = inCar(c, 0, -2)
    const z = w.horde.add('humanoid', near.x, c.y, near.z)
    // (It stays there.)
    z.stunS = 20
    const news = run(w, 6)
    expect(c.harm).toMatchObject({ isWreck: true, burnS: 0, flat: 15, glass: 15 })
    expect(news.some((m) => m.t === 'blast')).toBe(true)
    expect(news.some((m) => m.t === 'carHarm' && m.harm.isWreck)).toBe(true)
    expect(z.health).toBeLessThan(40)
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
    expect(c.harm.health).toBeLessThan(CAR_STANDS.health)
  })
  test('what is behind it is not struck', () => {
    const { w, c } = scene()
    const at = inCar(c, 0, -3)
    const z = w.horde.add('humanoid', at.x, c.y, at.z)
    const { health } = z
    w.hear('a', { t: 'shoot', facing: 0, aim: { car: c.id, along: 0, across: 0, high: 0.6 } })
    run(w, 0.1)
    expect(z.health).toBe(health)
  })
})

describe('what a round does to a car goes by how well it pierces', () => {
  /** How many shots at a place of it destroy it. */
  const shots = (kind: GunKind, aim: { along: number; across: number; high: number }, look = 0) => {
    const { w, c } = scene({ kind, look })
    if (look) c.harm.driver = 'machine'
    return { n: shootAt(w, c, kind, aim, 40, () => c.harm.health === 0), c }
  }
  const DOOR = { along: SEAT.along, across: 0, high: 0.65 }
  test('the heaviest destroys one in two, by its door or its window, and kills who sits there', () => {
    for (const aim of [DOOR, HEAD]) {
      const { n, c } = shots('m82', aim)
      expect(n).toBe(2)
      expect(c.harm.driver).toBe('dead')
    }
  })
  test('a pistol hardly harms it, and no one behind its door', () => {
    const { n, c } = shots('pistol', DOOR)
    expect(n).toBeGreaterThan(20)
    expect(c.harm.driver).toBe('in')
  })
  test('the better it pierces, the fewer it takes', () => {
    const all = (['ar15', 'huntingRifle', 'axmc', 'm82'] as const).map((k) => shots(k, HEAD).n)
    expect(all).toEqual(all.toSorted((a, b) => b - a))
    expect(new Set(all).size).toBe(4)
  })
  test('a taxi of the machines falls to one or two of the heaviest', () => {
    for (const kind of ['driverless', 'twoSeater'] as const) expect(shots('m82', DOOR, taxiLook(kind)).n).toBeLessThanOrEqual(2)
  })
})

describe('each side of a car is another', () => {
  const [FRONT, BACK, LEFT] = ['front', 'back', 'left'].map((k) => PANES.indexOf(k as (typeof PANES)[number]))
  const hit = (look: number, side: number, pierce = 0) => {
    const { w, c } = scene({ look })
    const fuel = (c.fuel = 0.8)
    w.traffic['shot'](c, { far: 1, part: 'body', side, isAtDriver: true }, 400, { x: 0, y: 0, z: 0 }, 'a', pierce)
    return { lost: CAR_STANDS.health - c.harm.health, drive: driveHealth(look, c.harm) / c.harm.health, leaked: fuel - c.fuel, isDead: c.harm.driver === 'dead', dents: c.harm.dents! }
  }
  test('with an engine: that is before it, its tank at the back', () => {
    const [front, back, left] = [hit(0, FRONT), hit(0, BACK), hit(0, LEFT)]
    expect(front.lost).toBeGreaterThan(back.lost)
    expect(back.lost).toBeGreaterThan(left.lost)
    expect(front.drive).toBeLessThan(1)
    expect([back.drive, left.drive]).toEqual([1, 1])
    expect(back.leaked).toBeGreaterThan(0)
    expect([front.leaked, left.leaked]).toEqual([0, 0])
  })
  test('without one: its motor is at the back, its battery to either side', () => {
    const [front, back, left] = [hit(6, FRONT), hit(6, BACK), hit(6, LEFT)]
    expect(left.lost).toBeGreaterThan(front.lost)
    expect([front.drive, left.drive]).toEqual([1, 1])
    expect(back.drive).toBeLessThan(1)
    expect(left.leaked).toBeGreaterThan(0)
    expect(back.leaked).toBe(0)
  })
  test('the heaviest goes through a door to whoever drives, and not through an engine', () => {
    expect([hit(0, LEFT, PIERCE.heavyRounds).isDead, hit(0, FRONT, PIERCE.heavyRounds).isDead, hit(6, FRONT, PIERCE.heavyRounds).isDead, hit(0, LEFT, PIERCE.rifleRounds).isDead]).toEqual([true, false, true, false])
  })
  test('it is dented where it was struck, and drawn so', () => {
    const at = (side: number) => ({ ...unharmed(), health: 400, dents: PANES.map((_, i) => (i === side ? 0.5 : 0)) })
    for (const side of [FRONT, BACK, LEFT]) expect(hit(0, side).dents.map((d) => d > 0)).toEqual(PANES.map((_, i) => i === side))
    expect(new Set([FRONT, BACK, LEFT].map((side) => seenHarm(at(side)))).size).toBe(3)
    const box = (side: number) => {
      const { body } = harmedParts(0, 7, at(side))
      body.computeBoundingBox()
      return body.boundingBox!
    }
    expect(box(FRONT).max.z).toBeLessThan(box(BACK).max.z)
    expect(box(BACK).min.z).toBeGreaterThan(box(FRONT).min.z)
  })
  test('run into from the side, it is that side that is dented, and the other one\'s front', () => {
    const { w, c } = scene()
    const at = inCar(c, 0, 3.4)
    const o = w.traffic.add(long.i, Math.floor(long.far / 2) + 14)
    Object.assign(o, { x: at.x, z: at.z, facing: Math.atan2(c.x - at.x, c.z - at.z), v: 0, look: 0 })
    w.traffic.crash(o, 12, c.id, null)
    expect(c.harm.dents!.map((d) => d > 0)).toEqual([false, false, true, false])
    expect(c.harm.glass).toBe(1 << LEFT)
    expect(o.harm.dents!.map((d) => d > 0)).toEqual([true, false, false, false])
  })
})

test('a guard before it stops a pistol, and not the heaviest', () => {
  const lost = (kind: GunKind, turn: number) => {
    const { w, c, p } = scene({ kind })
    w.traffic.all.delete(c.id)
    const z = w.horde.add('riot', p.x, p.y, p.z + 5)
    Object.assign(z, { health: 9999, facing: turn, stunS: 9 })
    w.horde.shoot(p, 0, { ...GUNS[kind], spreadDeg: 0 }, 0)
    return (9999 - z.health) / GUNS[kind].damage
  }
  expect(lost('pistol', Math.PI)).toBeLessThan(lost('pistol', 0) * 0.7)
  expect(lost('m82', Math.PI)).toBeGreaterThan(0.8)
})

test('a bat dents it, as much as it would hurt anyone', () => {
  const { w, c, p } = scene({ across: 1.7, kind: 'bat' })
  w.hear('a', { t: 'swing', facing: Math.atan2(c.x - p.x, c.z - p.z) })
  const news = run(w, 0.1)
  expect(c.harm.health).toBeLessThan(CAR_STANDS.health - 5)
  expect(c.harm.health).toBeGreaterThan(CAR_STANDS.health - 80)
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
  expect(seenHarm({ ...whole, health: CAR_STANDS.health - 10 })).toBe('')
  const states: CarHarm[] = [{ ...whole, flat: 5 }, { ...whole, glass: 4 }, { ...whole, health: 100 }, { ...whole, driver: 'dead' }, { ...whole, driver: 'out' }, { health: 0, flat: 15, glass: 15, driver: 'dead', burnS: 0, isWreck: true }]
  expect(new Set(states.map(seenHarm)).size).toBe(states.length)
  for (const look of [0, 12, 40])
    for (const s of states) {
      const { body, lamps } = harmedParts(look, 7, s)
      expect(body.attributes.position.count).toBeGreaterThan(300)
      expect(lamps.attributes.position.count > 0).toBe(!s.isWreck)
    }
})

describe('a driver held up at gunpoint', () => {
  /** What drivers of a temper do, over so many: how each ends, with the gun on them until they are out or gone by. */
  const held = (temper: Temper, n: number, before?: (c: Car, w: World) => void) => {
    const did: Record<string, number> = { halt: 0, leave: 0, fight: 0, ram: 0, bolt: 0 }
    const outs: string[] = []
    for (let seed = 1; seed <= n; seed++) {
      const { w, c, p } = scene({ seed, isStill: false, isNumb: false, along: 12, across: -4, kind: 'pistol' })
      c.temper = temper
      before?.(c, w)
      w.hear('a', { t: 'aim', car: c.id })
      let does: string | null = null
      for (let i = 0; i < 60 && w.traffic.all.has(c.id); i++) {
        w.tick(0.1)
        w.drain()
        does ??= c.fright?.does ?? null
        p.health = 100
      }
      if (does) did[does]++
      const one = w.folk.all.get(`driver ${c.id}`)
      if (one) outs.push(one.mood)
    }
    return { did, outs }
  }
  test('stops, runs, drives on, or comes at them, as they are', () => {
    const calm = held('calm', 24)
    expect(Object.values(calm.did).reduce((a, b) => a + b)).toBe(24)
    expect(calm.did.ram + calm.did.fight).toBe(0)
    expect(Math.min(calm.did.halt, calm.did.leave, calm.did.bolt)).toBeGreaterThan(1)
    const angry = held('angry', 24)
    expect(angry.did.ram).toBeGreaterThan(2)
    expect(angry.did.fight).toBeGreaterThan(2)
    expect(angry.outs).toContain('fights')
    // (48 worlds made: near the usual limit on a busy machine.)
  }, 90_000)
  test('one whose tyre is flat sits there, or gets out: it neither goes at anyone nor away', () => {
    const { did, outs } = held('plain', 20, (c, w) => w.traffic['flatten'](c, 0))
    expect(did.ram + did.bolt).toBe(0)
    expect(outs.length).toBeGreaterThan(5)
    expect(outs.length).toBeLessThan(20)
  })
  test('with no gun, or from too far off, none minds', () => {
    for (const [kind, across] of [['bat', 5], ['pistol', 19]] as const) {
      const { w, c } = scene({ kind, across, isNumb: false })
      w.hear('a', { t: 'aim', car: c.id })
      run(w, 1.5)
      expect(c.fright).toBeNull()
    }
  })
  test('one who only sits drives on once the gun is gone; one before whom it is held gets out', () => {
    const { w, c, p } = scene({ isStill: false, isNumb: false, along: 9, across: -4 })
    p.sparedUntil = 0
    c.fright = { by: 'a', at: 0, does: 'halt', until: 5, aimedAt: 0, isShot: false }
    run(w, 3)
    expect(c.v).toBeLessThan(0.1)
    expect(c.harm.driver).toBe('in')
    run(w, 14)
    expect(c.fright).toBeNull()
    c.fright = { by: 'a', at: 0, does: 'halt', until: Infinity, aimedAt: 0, isShot: false }
    run(w, 3)
    const at = inCar(c, 0, 2.4)
    Object.assign(p, { x: at.x, z: at.z })
    w.hear('a', { t: 'aim', car: c.id })
    run(w, 1)
    expect(c.harm.driver).toBe('out')
  })
})

describe('one out of a car', () => {
  const out = (mood: 'flees' | 'fights', kind: GearKind = 'pistol', arm: GearKind | null = null) => {
    const s = scene({ across: 7, kind })
    s.c.harm.driver = 'out'
    s.w['getOut'](s.c, mood, 'a')
    const one = s.w.folk.all.get(`driver ${s.c.id}`)!
    one.p.pack.fill(null)
    if (arm) one.p.pack[0] = { kind: arm, n: 1, left: 200, loaded: 8 }
    return { ...s, one }
  }
  test('is told of as a person who is no player, runs from whoever held them up, and is gone once far off', () => {
    const { w, one, p } = out('flees')
    const news = run(w, 0.1)
    expect(news.some((m) => m.t === 'came' && m.player.isFolk)).toBe(true)
    const far = () => Math.hypot(one.p.x - p.x, one.p.z - p.z)
    const was = far()
    // (Round the car first, which stands between them and away.)
    run(w, 8)
    expect(far()).toBeGreaterThan(was + 6)
    expect(w.grid.isBlocked(one.p.x - 0.2, one.p.y + 0.1, one.p.z - 0.2, one.p.x + 0.2, one.p.y + 1.6, one.p.z + 0.2)).toBe(false)
    expect(run(w, 20).some((m) => m.t === 'went')).toBe(true)
    expect(w.folk.all.size).toBe(0)
    expect(Object.keys(w.save()).some((k) => k.startsWith('player:driver'))).toBe(false)
  })
  test('comes up to them and strikes them, or shoots from where they stand', () => {
    for (const arm of ['bat', 'pistol'] as const) {
      const { w, p } = out('fights', 'pistol', arm)
      let news: News[] = []
      for (let i = 0; i < 100 && p.health === 100; i++) news = news.concat(run(w, 0.1))
      expect(p.health, arm).toBeLessThan(100)
      expect(news.some((m) => m.t === (arm === 'bat' ? 'swing' : 'shoots'))).toBe(true)
    }
  })
  test('is shot down, and what they had lies there; and they are gone after a while', () => {
    const { w, one, p } = out('fights')
    one.p.coins = 9
    for (let i = 0; i < 12 && !one.p.isDown; i++) w.hear('a', { t: 'shoot', facing: Math.atan2(one.p.x - p.x, one.p.z - p.z) }), run(w, 0.4)
    expect(one.p.isDown).toBe(true)
    expect(p.life.felled).toBe(0)
    expect([...w.drops.values()].some((d) => d.kind === 'coins' && d.n === 9)).toBe(true)
    run(w, 47)
    expect(w.folk.all.size).toBe(0)
  })
  test('is hunted by the robots too', () => {
    const { w, one } = out('flees')
    const z = w.horde.add('hound', one.p.x + 1.5, one.p.y, one.p.z)
    z.prey = one.p.id
    z.knownAt = 1e9
    // (Off their feet, they do not get away.)
    one.p.flooredUntil = w.time + 4
    const news = run(w, 4)
    expect(news.some((m) => m.t === 'hurt' && m.id === one.p.id)).toBe(true)
  })
})
