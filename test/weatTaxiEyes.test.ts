// What the taxis of the machines see with (taxiEyes.ts): each may be struck from wherever one stands, and shot off; and
// what they do without it.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { CAR_STANDS, healthOf, spotOf, unharmed } from '@/weat/carHarm'
import { harmedParts, seenHarm } from '@/weat/carModel'
import { inCar, sizeOf, TAXI, TAXIS, TWO_SEATER } from '@/weat/cars'
import { calm, newsOf } from '@/weat/driverless'
import { World } from '@/weat/game'
import { HEIGHT } from '@/weat/grid'
import { OPEN_LANES } from '@/weat/openLanes'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { carInWay, MUZZLE_H, wayToCar } from '@/weat/shot'
import { type Eye, eyeHealth, eyesOf, lossOf, meantHigh, seesTo, TAXIS_HAVE } from '@/weat/taxiEyes'
import type { Lane } from '@/weat/traffic'
import { isInFirstPart, wholeLand } from './weatWholeLand'

const lanes: readonly Lane[] = OPEN_LANES
const land = await wholeLand()
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const long = lanes
  .map((l, i) => ({ i, l, far: Math.hypot(l.at.at(-2)! - l.at[0], l.at.at(-1)! - l.at[1]) }))
  .filter(({ l }) => !l.isTurn && l.at.length === 4 && isInFirstPart(l))
  .sort((a, b) => b.far - a.far)[1]
/** One on its lane, and someone so far before it, and to its left; it has not seen them yet. */
function meeting(look: number, along = 14, across = 3, seed = 3) {
  const w = new World(sandbox, land, undefined, seeded(seed), () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: false, hasCars: true })
  Object.assign(w.traffic, { come: () => {} })
  const c = w.traffic.add(long.i, Math.floor(long.far / 3), look)
  const p = w.join('a', 'a')
  const at = inCar(c, along, across)
  Object.assign(p, { x: at.x, z: at.z, y: w.grid.floorUnder(at.x, at.z, HEIGHT), sparedUntil: 0 })
  return { w, c, p }
}
function run(w: World, s: number, each?: () => void) {
  const news: News[] = []
  for (let i = 0; i < s * 10; i++) w.tick(0.1), each?.(), news.push(...w.drain().all.news)
  return news
}
const off = (e: Eye) => Math.hypot(e.along, e.across)

describe.each(TAXIS)('the taxi %i', (look) => {
  const eyes = eyesOf(look)
  const car = { x: 0, y: 0, z: 0, facing: 0.7, look, harm: { eyes: 0 } }
  test('what it finds its way by is struck from all round it, near by and far off', () => {
    const e = eyes[0]
    for (let i = 0; i < 24; i++)
      for (const far of [4.5, 8, 20, 45]) {
        const a = (i / 24) * Math.PI * 2
        const p = { x: Math.sin(a) * far, y: 0, z: Math.cos(a) * far }
        const { facing, rise } = wayToCar(p, car, { ...e, high: meantHigh(e) })
        expect(carInWay([car], { ...p, y: MUZZLE_H }, Math.sin(facing), Math.cos(facing), rise, 60)?.at, `${i} ${far}`).toMatchObject({ part: 'eye', at: 0 })
      }
  })
  test('each other is struck from the side it is on', () => {
    for (const [i, e] of eyes.entries()) {
      const k = 9 / off(e)
      const p = { ...inCar(car, e.along * k, e.across * k), y: 0 }
      if (!i) continue
      const { facing, rise } = wayToCar(p, car, { ...e, high: meantHigh(e) })
      expect(carInWay([car], { ...p, y: MUZZLE_H }, Math.sin(facing), Math.cos(facing), rise, 60)?.at, `${i}`).toMatchObject({ part: 'eye', at: i })
    }
  })
  test('one who points at any of them means it, from whichever way they look down on it; gone, what is behind it', () => {
    for (const [i, e] of eyes.entries())
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2
        // (As steep as the camera looks down, and farther aside than any of it is from another.)
        const way = { along: Math.sin(a) * 0.6, across: Math.cos(a) * 0.6, high: -0.8 }
        const from = { along: e.along - way.along * 30, across: e.across - way.across * 30, high: e.high - way.high * 30 }
        const spot = spotOf(look, from, way)!
        // (One low on the far side of it is behind the car.)
        if (i && Math.hypot(spot.along - e.along, spot.across - e.across) > 0.01) {
          expect(e.along * way.along + e.across * way.across, `${i} ${k}`).toBeGreaterThan(-0.9)
          continue
        }
        expect(spot, `${i} ${k}`).toMatchObject({ along: e.along, across: e.across, high: meantHigh(e) })
        const behind = spotOf(look, from, way, 1 << i)
        expect(behind?.high).not.toBe(meantHigh(e))
      }
  })
  test('they stand on the car, not in it', () => {
    const { l, w, h } = sizeOf(look)
    for (const e of eyes) {
      expect(Math.abs(e.along) + e.l > l / 2 || Math.abs(e.across) + e.w > w / 2 || e.high + e.h > h || e.high > 0.9).toBe(true)
      expect(e.high).toBeLessThanOrEqual(2)
      expect(Math.abs(e.across)).toBeLessThanOrEqual(1)
    }
  })
  test('it stands far more than any other car', () => {
    expect(meeting(look).c.harm.health).toBe(healthOf(look))
    expect(healthOf(look)).toBeGreaterThanOrEqual(CAR_STANDS.health * 2)
    expect(healthOf(0)).toBe(CAR_STANDS.health)
  })
  test('each that is shot off is seen to be', () => {
    const whole = { ...unharmed(look), driver: 'machine' as const }
    const shapes = [0, ...eyes.map((_, i) => 1 << i)].map((gone) => {
      const at = [...harmedParts(look, 1, { ...whole, eyes: gone }).body.attributes.position.array]
      expect(at.every(Number.isFinite)).toBe(true)
      return at.join()
    })
    expect(new Set(shapes).size).toBe(eyes.length + 1)
    expect(new Set([0, 1, 2, 4].map((gone) => seenHarm({ ...whole, eyes: gone }, look))).size).toBe(4)
  })
  test('without what it finds its way by it is after no one, tells of it once, and in the end stands for good', () => {
    for (const seed of [3, 4, 5]) {
      const { w, c, p } = meeting(look, 20, 3, seed)
      run(w, 1)
      expect(c.hunt.who).toBe(p.id)
      const health = c.harm.health
      w.traffic['shot'](c, { far: 1, part: 'eye', at: 0 }, eyeHealth(eyes[0]) - 1, c, p.id)
      expect(c.harm.eyes ?? 0).toBe(0)
      expect(c.harm.health).toBeLessThan(health)
      w.traffic['shot'](c, { far: 1, part: 'eye', at: 0 }, 1, c, p.id)
      expect(c.harm.eyes).toBe(1)
      expect(c.hunt.who).toBeNull()
      p.isSafe = true
      let far = 0
      const from = { x: c.x, z: c.z }
      const news = run(w, look === TAXI ? TAXIS_HAVE.straysS : TAXIS_HAVE.faltersS, () => {
        far = Math.max(far, Math.hypot(c.x - from.x, c.z - from.z))
        expect(c.hunt.who).toBeNull()
      })
      expect(news.filter((n) => n.t === 'taxi').map((n) => n.does)).toEqual(['lost'])
      expect(news.some((n) => n.t === 'honk')).toBe(false)
      expect(far).toBeGreaterThan(1)
      run(w, 4)
      const at = { x: c.x, z: c.z }
      run(w, 5)
      expect(Math.hypot(c.x - at.x, c.z - at.z)).toBeLessThan(0.01)
      // (And struck again it is after no one still.)
      w.traffic.wear(c, 5, c, p.id)
      expect(c.hunt.who).toBeNull()
    }
  })
  test('destroyed by what it runs into then, it is whoever blinded it who destroyed it', () => {
    const { w, c, p } = meeting(look)
    p.isSafe = true
    w.traffic['shot'](c, { far: 1, part: 'eye', at: 0 }, 5000, c, p.id)
    w.traffic.wear(c, 9999, c, null)
    run(w, 6)
    expect(c.harm.isWreck).toBe(true)
    expect(p.codex.filter((e) => e.startsWith('robot:')).length).toBe(1)
  })
  test('a blast near by takes them all, a blow only one it comes to', () => {
    const { w, c, p } = meeting(look)
    const e = eyes[1]
    const at = inCar(c, e.along, e.across + 0.8)
    Object.assign(p, at, { y: c.y })
    const facing = Math.atan2(-Math.cos(c.facing), Math.sin(c.facing))
    expect(w.traffic.struckBy(p, facing, { reach: 1.6, arcDeg: 90, damage: 999 } as never, 1)).toBe(true)
    expect(c.harm.eyes).toBe(2)
    w.traffic.blast(c.x, c.y, c.z, 4, 1, null, 'bomb')
    expect(c.harm.eyes).toBe((1 << eyes.length) - 1)
  })
})

test('the tall one goes astray: off its lane, round, and by fits; the golden one hardly leaves the place', () => {
  const [farthest, turned] = [TAXI, TWO_SEATER].reduce<[number[], number[]]>(
    ([fars, turns], look) => {
      let [far, turn] = [0, 0]
      for (const seed of [3, 4, 5, 6]) {
        const { w, c, p } = meeting(look, 20, 3, seed)
        p.isSafe = true
        w.traffic['shot'](c, { far: 1, part: 'eye', at: 0 }, eyeHealth(eyesOf(look)[0]), c, null as never)
        let was = c.facing
        run(w, 10, () => {
          turn += Math.abs(Math.atan2(Math.sin(c.facing - was), Math.cos(c.facing - was)))
          was = c.facing
          far += Math.abs(c.v) * 0.1
        })
        expect(c.way.length).toBe(0)
      }
      return [[...fars, far / 4], [...turns, turn / 4]]
    },
    [[], []],
  )
  expect(farthest[0]).toBeGreaterThan(farthest[1] * 1.5)
  expect(turned[0]).toBeGreaterThan(Math.PI)
  expect(turned[1]).toBeLessThan(1)
})
test('what is left to them sees to its own side alone', () => {
  // The tall one: near by, a corner; far off, all round as long as what turns on its roof does.
  expect(seesTo(TAXI, 2, 5, 3)).toBe(false)
  expect(seesTo(TAXI, 2, 5, -3)).toBe(true)
  expect(seesTo(TAXI, 2, 20, 3)).toBe(true)
  expect(seesTo(TAXI, 1, 20, 3)).toBe(false)
  // The golden one: each side.
  for (const [i, [along, across]] of ([[10, 0], [0, 10], [0, -10], [-10, 0]] as const).entries()) {
    expect(seesTo(TWO_SEATER, 0, along, across)).toBe(true)
    expect(seesTo(TWO_SEATER, 1 << i, along, across)).toBe(false)
    expect(seesTo(TWO_SEATER, 15 & ~(1 << i), along, across)).toBe(true)
  }
  expect(seesTo(0, 0, 1, 1)).toBe(true)
  expect([lossOf(TAXI), lossOf(TAXI, 30), lossOf(TAXI, 1), lossOf(TWO_SEATER, 14), lossOf(TWO_SEATER, 1)]).toEqual([null, null, 'strays', null, 'falters'])
})
test('one on a side it no longer sees to is not found, though they shoot at it', () => {
  const { w, c, p } = meeting(TWO_SEATER, 0, 7)
  p.isSafe = false
  Object.assign(c, { v: 0, vTo: 0, thinkAt: Infinity })
  c.harm.eyes = 2
  run(w, 2)
  expect(c.hunt.who).toBeNull()
  w.traffic.wear(c, 5, c, p.id)
  expect(c.hunt.who).toBeNull()
  c.harm.eyes = 0
  w.traffic.wear(c, 5, c, p.id)
  expect(c.hunt.who).toBe(p.id)
})
test('it is told that it is lost, whatever it was about', () => {
  const c = { id: 1, look: TAXI, x: 0, y: 0, z: 0, facing: 0, tilt: 0, v: 0, harm: { ...unharmed(TAXI), eyes: 1 }, hunt: calm() }
  expect([newsOf(c, 1), newsOf(c, 2)]).toEqual(['lost', null])
})
