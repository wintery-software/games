// The cars people flee in, on the land itself: along its real streets, round whoever is in their way.


import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { CAR_L, CAR_W, deepIn, outOfCar, sizeOf } from '@/weat/cars'
import { World } from '@/weat/game'
import { cornerOf, Grid, HEIGHT, isInside } from '@/weat/grid'
import { OPEN_LANES } from '@/weat/openLanes'
import { Builder, car } from '@/weat/model'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { ramHarm } from '@/weat/driving'
import { type Car, CARS_MAX, dotsOf, type Lane, laneAt } from '@/weat/traffic'
import { freeNear, isBlockedAt, PLAYER_R, walk } from '@/weat/walk'
import { isHere, isInFirstPart, wholeLand } from './weatWholeLand'

const lanes: readonly Lane[] = OPEN_LANES
const land = await wholeLand()
const NOON = Date.UTC(2026, 11, 21, 20)
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})

const make = (seed = 3, hasRobots = false) => new World(sandbox, land, undefined, seeded(seed), () => NOON, undefined, { isBuildable: false, hasRobots, hasCars: true })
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
/** The longest straight lane, driven fast: where it is so far along, and `side` to the right of it. */
const long = lanes
  .map((l, i) => ({ i, l, far: Math.hypot(l.at.at(-2)! - l.at[0], l.at.at(-1)! - l.at[1]), way: lengthOf(l) }))
  .filter(({ far, way, l }) => !l.isTurn && far > way * 0.9998 && isInFirstPart(l))
  // (By the longest there is too much at the kerb.)
  .sort((a, b) => b.far - a.far)[1]
function lengthOf({ at }: Lane) {
  let far = 0
  for (let i = 2; i < at.length; i += 2) far += Math.hypot(at[i] - at[i - 2], at[i + 1] - at[i - 1])
  return far
}
const along = (s: number, side = 0) => {
  const [x0, z0, x1, z1] = [long.l.at[0], long.l.at[1], long.l.at.at(-2)!, long.l.at.at(-1)!]
  const [dx, dz] = [(x1 - x0) / long.far, (z1 - z0) / long.far]
  return { x: x0 + dx * s - dz * side, z: z0 + dz * s + dx * side }
}
/** No other comes. */
const alone = (w: World) => Object.assign(w.traffic, { come: () => {} })

describe('the lanes', () => {
  test('each leads into others, or out of the area', () => {
    for (const { at, to } of lanes) {
      const [x, z] = at.slice(-2)
      if (to.length) for (const j of to) expect(Math.hypot(lanes[j].at[0] - x, lanes[j].at[1] - z)).toBeLessThan(0.6)
      else expect([[8, 0], [-8, 0], [0, 8], [0, -8]].some(([dx, dz]) => !isInside(x + dx, 0, z + dz))).toBe(true)
    }
  })
  test('none has a step in it, and all that stands in one is driven round', () => {
    const grid = new Grid(land.chunk)
    const steps: string[] = []
    const blocked = new Set<number>()
    const dots = (lane: number) => dotsOf(lanes[lane])
    const isAllHere = ({ at }: Lane) => at.every((_, i) => i % 2 || isHere(at[i], at[i + 1]))
    lanes.forEach(({ at }, lane) => {
      if (!isAllHere(lanes[lane])) return
      let y = laneAt(grid, lanes, dots, lane, 0)
      for (let i = 2; i < at.length; i += 2) {
        const [x0, z0, x1, z1] = at.slice(i - 2, i + 2)
        const far = Math.hypot(x1 - x0, z1 - z0)
        for (let s = 0; s < far; s += 0.5) {
          const [ux, uz] = [(x1 - x0) / far, (z1 - z0) / far]
          const [x, z] = [x0 + ux * s, z0 + uz * s]
          const floor = grid.floorUnder(x, z, y + 1.1)
          if (Math.abs(floor - y) > 0.55) steps.push(`${lane}: ${x} ${z}`)
          y = floor
          for (const side of [-0.5, 0, 0.5]) if (grid.floorUnder(x - uz * side * 1.4, z + ux * side * 1.4, y + 1.4) > y + 0.55) blocked.add(lane)
        }
      }
    })
    expect(steps).toEqual([])
    expect(blocked.size).toBeLessThan(lanes.filter(isAllHere).length * 0.01)
    for (const lane of blocked) {
      const w = make()
      alone(w)
      put(w, lanes[lane].at[0], lanes[lane].at[1]).sparedUntil = Infinity
      const c = w.traffic.add(lane)
      const far = lengthOf(lanes[lane])
      // (On a ramp the ground beside it may be over its wheels as it goes by.)
      let through = 0
      run(w, 60, () => c.s < far && w.traffic.all.has(c.id) && w.grid.isBlocked(c.x - 0.6, c.y + 0.6, c.z - 0.6, c.x + 0.6, c.y + 1.4, c.z + 0.6) && through++)
      expect(through, `${lane}`).toBeLessThan(7)
    }
  })
})

describe('the traffic', () => {
  test('comes and goes out of sight, drives on, and keeps on the ground and apart', () => {
    const w = make(5)
    const p = put(w, along(long.far / 2, 9).x, along(long.far / 2, 9).z)
    w.dev('a', { do: 'be', isSafe: true, speed: 1 })
    let [ticks, cars, far, met] = [0, 0, 0, 0]
    const was = new Map<Car, { x: number; z: number }>()
    const news = run(w, 240, () => {
      const all = [...w.traffic.all.values()]
      ticks++
      cars += all.length
      for (const c of all) {
        const last = was.get(c)
        if (last) {
          far += Math.hypot(c.x - last.x, c.z - last.z)
          expect(Math.hypot(c.x - last.x, c.z - last.z)).toBeLessThan(3)
        } else expect(Math.hypot(c.x - p.x, c.z - p.z)).toBeGreaterThan(70)
        was.set(c, { x: c.x, z: c.z })
        // (Not where a road goes on into a part of the land that is not kept with the code.)
        if (isHere(c.x, c.z, 8)) expect(Math.abs(c.y - w.grid.floorUnder(c.x, c.z, c.y + 1))).toBeLessThan(0.75)
        for (const o of all) if (o.id > c.id && outOfCar({ x: o.x, y: o.y, z: o.z }, CAR_W * 0.4, 1, c, 0.9)) met++
      }
    })
    const n = cars / ticks
    expect(n).toBeGreaterThan(3)
    expect(n).toBeLessThanOrEqual(CARS_MAX)
    // (On the way most of the time.)
    expect(far / cars / 0.1).toBeGreaterThan(4)
    expect(met / cars).toBeLessThan(0.01)
    expect(news.filter((t) => t.t === 'car').length).toBeGreaterThan(8)
    expect(news.filter((t) => t.t === 'carGone').length).toBeGreaterThan(4)
  })
  test('is never in one another, at the junctions either, and does not jam there', () => {
    let [cars, stuck] = [0, 0]
    for (const [seed, x, z] of [[3, 588, 588], [4, 387, 172], [1, 500, 500], [2, 232, 482]]) {
      const w = make(seed)
      put(w, x, z).sparedUntil = Infinity
      w.dev('a', { do: 'be', isSafe: true, speed: 1 })
      run(w, 180, () => {
        const all = [...w.traffic.all.values()]
        cars += all.length
        stuck += all.filter((c) => c.stuckS > 7).length
        for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(deepIn(a, b).deep, `${a.id} in ${b.id} at ${a.x} ${a.z}`).toBeLessThan(0.05)
      })
    }
    expect(stuck / cars).toBeLessThan(0.05)
  }, 60_000)
  test('goes round a car a player has stopped in its lane, and is back in its own only once all of it is past', () => {
    const w = make()
    alone(w)
    put(w, along(50, 14).x, along(50, 14).z).sparedUntil = Infinity
    const mine = w.traffic.add(long.i, 40)
    w.traffic.take(mine, 'a', { gender: 'female' } as never)
    const c = w.traffic.add(long.i, 0)
    let side = 0
    run(w, 9, () => {
      mine.v = 0
      if (w.traffic.all.has(c.id)) side = Math.max(side, Math.abs(c.side))
      expect(deepIn(mine, c).deep).toBe(0)
    })
    expect(side).toBeGreaterThan(CAR_W)
    expect(c.s).toBeGreaterThan(50)
    expect(Math.abs(c.side)).toBeLessThan(0.3)
  })
  test('leaves at the end of its road', () => {
    const w = make()
    alone(w)
    // (Every road that is still driven leads on; this one is made to end.)
    const out = long.i
    Object.assign(w.traffic, { lanes: lanes.map((l, n) => (n === out ? { ...l, to: [] } : l)) })
    const [x, z] = lanes[out].at.slice(-2)
    put(w, x, z).sparedUntil = Infinity
    // (Even one put down at the very end of it.)
    w.traffic.add(out, Math.floor(lengthOf(lanes[out])) - 1)
    const news = run(w, 3)
    expect(news.some((n) => n.t === 'carGone')).toBe(true)
    expect(w.traffic.all.size).toBe(0)
  })
  test('steers round a robot, most times', () => {
    let missed = 0
    const N = 20
    for (let seed = 1; seed <= N; seed++) {
      const w = make(seed)
      alone(w)
      put(w, along(40, 12).x, along(40, 12).z)
      const at = along(45)
      const z = w.horde.add('humanoid', at.x, w.grid.floorUnder(at.x, at.z, HEIGHT), at.z)
      const c = w.traffic.add(long.i, 0)
      let side = 0
      const news = run(w, 9, () => (side = Math.max(side, Math.abs(c.side))))
      expect(side).toBeGreaterThan(0.8)
      expect(c.s).toBeGreaterThan(55)
      if (z.health > 0 && !news.some((n) => n.t === 'ram')) missed++
    }
    // (A slow one may run into it.)
    expect(missed).toBeGreaterThan(N * 0.55)
  })
  test('runs into one it sees too late, and hurts and throws it', () => {
    const w = make()
    alone(w)
    put(w, along(40, 14).x, along(40, 14).z)
    const c = w.traffic.add(long.i, 0)
    let z: ReturnType<World['horde']['add']> | null = null
    let thrown = 0
    const news = run(w, 6, () => {
      if (!z && c.s > 25) {
        const at = along(c.s + 7, c.side)
        z = w.horde.add('demolisher', at.x, w.grid.floorUnder(at.x, at.z, HEIGHT), at.z)
      }
      if (z) thrown = Math.max(thrown, Math.hypot(z.push.x, z.push.z))
    })
    expect(news.some((n) => n.t === 'ram')).toBe(true)
    expect(news.some((n) => n.t === 'robotHurt' && n.damage > 20)).toBe(true)
    expect(thrown).toBeGreaterThan(2)
  })
  test('goes through a crowd right across the road, slower for each it runs into', () => {
    const w = make()
    alone(w)
    put(w, along(40, 14).x, along(40, 14).z)
    for (let side = -7; side <= 7; side += 0.7) {
      const at = along(45, side)
      w.horde.add('humanoid', at.x, w.grid.floorUnder(at.x, at.z, HEIGHT), at.z)
    }
    const c = w.traffic.add(long.i, 0)
    let least = Infinity
    const news = run(w, 12, () => c.s > 20 && (least = Math.min(least, c.v)))
    expect(news.filter((n) => n.t === 'ram').length).toBeGreaterThan(0)
    expect(least).toBeLessThan(long.l.v * 0.65)
    expect(c.s).toBeGreaterThan(60)
  })
  test('does not stop for a player: goes round them, or throws them down', () => {
    const w = make()
    alone(w)
    const p = put(w, along(45).x, along(45).z)
    let c = w.traffic.add(long.i, 0)
    c.temper = 'angry'
    let news = run(w, 8, () => Object.assign(p, along(45)))
    expect(c.s).toBeGreaterThan(55)
    expect(news.some((n) => n.t === 'honk')).toBe(true)
    // (Stepped out right before it.)
    w.traffic.all.clear()
    c = w.traffic.add(long.i, 0)
    news = run(w, 8, () => c.s < 43 && Object.assign(p, along(c.s + 3.6, c.side)))
    expect(news.some((n) => n.t === 'ram')).toBe(true)
    expect(news.some((n) => n.t === 'knocked' && n.id === 'a' && n.s > 1)).toBe(true)
    const [harm] = news.flatMap((n) => (n.t === 'hurt' ? n.damage : []))
    expect(harm).toBeGreaterThan(20)
    expect(harm).toBeLessThan(90)
  })
  test('one knocked down is thrown some way, lies there and gets up; a heavy one only staggers', () => {
    const w = make(3, true)
    alone(w)
    Object.assign(w.horde, { come: () => {} })
    put(w, along(40, 14).x, along(40, 14).z)
    const z = w.horde.add('riot', along(45).x, 0, along(45).z)
    Object.assign(z, { y: w.grid.floorUnder(z.x, z.z, HEIGHT), health: 9999 })
    w.horde.knock(z, 5, { x: 14, z: 0 }, 2)
    const from = { x: z.x, z: z.z }
    run(w, 1.5)
    expect(Math.hypot(z.x - from.x, z.z - from.z)).toBeGreaterThan(1.2)
    const lay = { x: z.x, z: z.z }
    run(w, 0.8)
    expect(Math.hypot(z.x - lay.x, z.z - lay.z)).toBeLessThan(0.3)
    expect(z.downS).toBeGreaterThan(0)
    run(w, 1)
    expect(z.downS).toBeLessThanOrEqual(0)
    const brute = w.horde.add('demolisher', z.x + 3, z.y, z.z)
    const c = w.traffic.add(long.i, 0)
    c.v = 8
    const knocked: number[] = []
    w.traffic['host'].knock = (_, __, ___, downS) => knocked.push(downS)
    Object.assign(brute, { x: c.x + Math.sin(c.facing) * 2.4, y: c.y, z: c.z + Math.cos(c.facing) * 2.4 })
    w.traffic['meet'](c, [], [brute])
    expect(knocked).toEqual([0])
  })
  test('goes over one who lies in its way, and now and then drags them along until dead, or until it stands', () => {
    let over = 0
    let caught = 0
    for (let i = 0; i < 40; i++) {
      const w = make(i + 1)
      alone(w)
      const p = put(w, along(45).x, along(45).z)
      const c = w.traffic.add(long.i, 0)
      c.temper = i % 2 ? 'calm' : 'angry'
      let [underS, isLaid] = [0, false]
      const news = run(w, 14, () => {
        if (c.s < 36) p.sparedUntil = w.time + 0.05
        else if (!isLaid) (isLaid = true), Object.assign(p, along(c.s + 4, c.side), { flooredUntil: w.time + 2 })
        // (Under it, wherever it goes.)
        if (p.under === null) underS = 0
        else if (underS++ > 12) expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(2.6)
      })
      const of = news.filter((n) => (n.t === 'under' || n.t === 'died') && n.id === 'a')
      if (news.some((n) => n.t === 'hurt')) over++
      if (of[0]?.t !== 'under') continue
      caught++
      expect(news.filter((n) => n.t === 'hurt').length).toBeGreaterThan(1)
      const end = of[1]
      expect(end?.t === 'died' || (end?.t === 'under' && end.car === null)).toBe(true)
      if (end.t === 'under') expect(c.temper).toBe('calm')
    }
    expect(over).toBeGreaterThan(20)
    expect(caught).toBeGreaterThan(4)
    expect(caught).toBeLessThan(30)
  }, 120_000)
  test('one off their feet does nothing, and is moved by no one but the car', () => {
    const w = make()
    alone(w)
    const p = put(w, along(45, 5).x, along(45, 5).z)
    p.flooredUntil = w.time + 2
    w.hear('a', { t: 'swing', facing: 0 })
    expect(w.drain().all.news.some((n) => n.t === 'swing')).toBe(false)
    p.under = 1
    const { x } = p
    w.hear('a', { t: 'me', x: x + 0.5, y: p.y, z: p.z, facing: 0, isMoving: true })
    expect(p.x).toBe(x)
  })
  test('sounds its horn as its driver is: from far off and again and again, once now and then, or never', () => {
    const times = { calm: [0, 0], plain: [0, 0], angry: [0, 0] }
    for (const temper of ['calm', 'plain', 'angry'] as const)
      for (let i = 0; i < 12; i++) {
        const w = make(i + 1)
        alone(w)
        const p = put(w, along(45).x, along(45).z)
        p.sparedUntil = Infinity
        const c = w.traffic.add(long.i, 0)
        c.temper = temper
        const news = run(w, 6, () => Object.assign(p, along(45)))
        const n = news.filter((n) => n.t === 'honk' && n.id === c.id).length
        times[temper][0] += n ? 1 : 0
        times[temper][1] += n
      }
    expect(times.calm).toEqual([0, 0])
    expect(times.angry[0]).toBe(12)
    expect(times.angry[1]).toBeGreaterThan(20)
    expect(times.plain[0]).toBeGreaterThan(0)
    expect(times.plain[0]).toBeLessThan(12)
    expect(times.plain[1]).toBe(times.plain[0])
  })
  test('does no harm to one who has just come in', () => {
    const w = make()
    alone(w)
    const p = put(w, along(45).x, along(45).z)
    p.sparedUntil = Infinity
    const c = w.traffic.add(long.i, 0)
    run(w, 8, () => c.s < 43 && Object.assign(p, along(c.s + 3.6, c.side)))
    expect(p.health).toBe(100)
  })
  test('one stops behind another', () => {
    const w = make()
    alone(w)
    put(w, along(40, 14).x, along(40, 14).z)
    const slow = w.traffic.add(long.i, 30)
    const fast = w.traffic.add(long.i, 0)
    run(w, 5, () => Object.assign(slow, { v: 0, vTo: 0, thinkAt: Infinity, stuckS: 0 }))
    const gap = Math.hypot(fast.x - slow.x, fast.z - slow.z)
    // (Behind it, or past it at its side.)
    expect(outOfCar({ x: fast.x, y: fast.y, z: fast.z }, CAR_W * 0.4, 1, slow, 0.95)).toBeNull()
    expect(gap).toBeGreaterThan(CAR_W)
  })
})

test('the way out of a car is the shorter one, and only for what is in it', () => {
  const car = { x: 10, y: 5, z: 10, facing: Math.PI / 2, look: 12 }
  // (Along x.)
  expect(outOfCar({ x: 10, y: 5, z: 10 + CAR_W / 2 }, 0.25, 1.7, car)!.z).toBeCloseTo(0.25)
  expect(outOfCar({ x: 10 + CAR_L / 2, y: 5, z: 10 }, 0.25, 1.7, car)!.x).toBeCloseTo(0.25)
  expect(outOfCar({ x: 10, y: 5, z: 12 }, 0.25, 1.7, car)).toBeNull()
  expect(outOfCar({ x: 10, y: 7, z: 10 }, 0.25, 1.7, car)).toBeNull()
  expect(ramHarm(1)).toBe(0)
  expect(ramHarm(12)).toBeGreaterThan(40)
  expect(ramHarm(12)).toBeLessThan(100)
})

describe('a parked car is in the way as it is drawn', () => {
  const grid = new Grid(land.chunk)
  const cars = Array.from({ length: 64 * 64 }, (_, c) => cornerOf(c)).flatMap(([x, z]) => grid.carsNear(x + 8, z + 8).slice(0, 1))
  const at = (car: (typeof cars)[number], along: number, across: number) => ({ x: car.x + car.sin * along + car.cos * across, z: car.z + car.cos * along - car.sin * across })
  test('there are both kinds of them, every way round', () => {
    expect(cars.length).toBeGreaterThan(30)
    expect(new Set(cars.map((c) => c.size.h)).size).toBe(2)
    expect(new Set(cars.map((c) => Math.round(Math.atan2(c.sin, c.cos) * 4))).size).toBeGreaterThan(5)
  })
  test('beside its kerb, on the road lower than its wheels, one is not in it, and walks on every way', () => {
    // (Between two parked in a row, half down the kerb: where a player could not move. The next car is 0.87 m off.)
    const from = { x: 527.058, y: 12.383, z: 509.744 }
    expect(grid.carsNear(from.x - 0.25, from.z - 0.25, from.x + 0.25, from.z + 0.25).map((c) => c.y)).toEqual([12.5])
    expect(isBlockedAt(grid, [], from.x, from.y, from.z)).toBe(false)
    for (let k = 0; k < 16; k++) {
      const w = { ...from, vy: 0, isGrounded: true, on: null }
      for (let i = 0; i < 90; i++) walk(w, Math.sin((k * Math.PI) / 8), Math.cos((k * Math.PI) / 8), false, true, 1 / 60, grid, [], { gravity: 1, speed: 1 })
      expect(Math.hypot(w.x - from.x, w.z - from.z), `${k}`).toBeGreaterThan(0.8)
    }
  })
  test('someone in one is put beside it', () => {
    for (const car of cars) {
      const y = car.y + 0.02
      const to = freeNear(grid, [], { ...at(car, 0, car.size.w / 2 - 0.2), y })
      if (to) expect(isBlockedAt(grid, [], to.x, to.y, to.z)).toBe(false)
      else expect(grid.carsNear(car.x, car.z).length).toBeGreaterThan(1)
    }
  })
  test('no one stands in it, and one may stand right against it', () => {
    const r = PLAYER_R
    for (const car of cars) {
      const { w, l, hood, h } = car.size
      const y = car.y + 0.02
      const isIn = (p: { x: number; z: number }) => grid.isBlocked(p.x - r, y, p.z - r, p.x + r, y + 1.7, p.z + r)
      for (let along = -l / 2 + 0.05; along <= l / 2 - 0.05; along += 0.3) for (const across of [-w / 2 + 0.05, 0, w / 2 - 0.05]) expect(isIn(at(car, along, across))).toBe(true)
      // (Clear of it by the corner of a player's own square, there is nothing of it there. Nor of another car, or a wall?)
      const clear = r * Math.SQRT2 + 0.02
      for (const side of [-1, 1]) {
        const p = at(car, 0, side * (w / 2 + clear))
        if (grid.carsNear(p.x - r, p.z - r, p.x + r, p.z + r).length < 2 && Math.abs(grid.floorUnder(p.x, p.z, y) - car.y) < 0.1) expect(outOfCar({ ...p, y }, r, 1.7, { ...car, facing: Math.atan2(car.sin, car.cos), look: h > 1.5 ? 12 : 0 })).toBeNull()
      }
      expect(grid.floorUnder(car.x, car.z, car.y + h + 0.1)).toBeCloseTo(car.y + h)
      const front = at(car, l / 2 - 0.3, 0)
      expect(grid.floorUnder(front.x, front.z, car.y + h + 0.1)).toBeCloseTo(car.y + hood)
    }
  })
  test('it is as large as its model', () => {
    for (const look of [0, 5, 12, 15]) {
      const b = new Builder(1)
      car(b, look)
      const g = b.geometry()
      g.computeBoundingBox()
      const { min, max } = g.boundingBox!
      const { w, l, h } = sizeOf(look)
      // (Its mirrors stand out beside it, and are in nobody's way.)
      expect(Math.abs(max.x - w / 2)).toBeLessThan(0.1)
      expect(Math.abs(max.z - l / 2)).toBeLessThan(0.1)
      expect(Math.abs(min.z + l / 2)).toBeLessThan(0.1)
      expect(Math.abs(max.y - h)).toBeLessThan(0.1)
    }
  })
})
