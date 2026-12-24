import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { World } from '@/weat/game'
import { newStack } from '@/weat/gear'
import { GUNS, SHOT, type GunKind } from '@/weat/guns'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { carInWay, MUZZLE_H, RISE_MOST, wayOfShot, wayToCar } from '@/weat/shot'
import { strayNow } from '@/weat/stats'
import { WALK } from '@/weat/walk'
import { robotOf } from '@/weat/robots'
import { Grid, HEIGHT } from '@/weat/grid'
import { isTree, kindOf } from '@/weat/kinds'
import { solidsOf } from '@/weat/solids'
import { survivorsLand } from '@/weat/shut'
import { wholeLand } from './weatWholeLand'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const [X, Z] = [47.5, 47.5]
/** Of 0.5 alone: every shot goes straight. */
function make(kind: GunKind, rnd = () => 0.5) {
  const w = new World(sandbox, VILLAGE, undefined, rnd, () => NOON, undefined, { isBuildable: false, hasRobots: false })
  const p = w.join('a', '甲')
  Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0, hand: 0 })
  p.pack.fill(null)
  p.pack[0] = { ...newStack(kind, NOON), loaded: GUNS[kind].holds }
  w.drain()
  const robot = (x: number, z: number) => w.horde.add('humanoid', x, w.grid.floorUnder(x, z, HEIGHT), z)
  /** What the page shows of it, from what it knows. */
  const shown = (facing: number) => wayOfShot(w.grid, p, facing, 0, GUNS[kind], [...w.horde.all.values()].map((z) => ({ at: { ...z }, h: robotOf(z.kind).h, id: z.id })), (from, x, z, rise, range) => carInWay(w.traffic.all.values(), from, x, z, rise, range)?.at ?? null)
  const fire = (facing: number) => {
    w.hear('a', { t: 'shoot', facing })
    w.tick(0.1)
    return (w.drain().all.news.find((n) => n.t === 'shoots') as Extract<News, { t: 'shoots' }>).ends
  }
  return { w, p, robot, shown, fire }
}
const near = (a: { x: number; y: number; z: number }, [x, y, z]: [number, number, number]) => Math.hypot(a.x - x, a.y - y, a.z - z)

describe('where a shot is shown to go', () => {
  test('is where it goes: to whoever is in the way, a wall, or as far as it reaches', () => {
    for (const kind of ['pistol', 'huntingRifle'] as const)
      for (const [facing, isWalled, others] of [[0, false, [[X + 0.2, Z + 6]]], [0, false, []], [0, true, [[X, Z + 6]]], [0.4, true, []], [2, false, [[X + 3, Z - 1.4], [X, Z + 3]]]] as [number, boolean, [number, number][]][]) {
        const { w, p, robot, shown, fire } = make(kind)
        if (isWalled) for (let x = 40; x < 56; x++) for (let y = Math.floor(p.y); y < p.y + 4; y++) w.grid.set(x, y, 50, 1)
        for (const at of others) robot(...at)
        const { end } = shown(facing)
        expect(near(end, fire(facing)[0])).toBeLessThan(0.02)
      }
  })
  test('strikes those it is shown to, and no others', () => {
    const { w, robot, shown, fire } = make('huntingRifle')
    for (const far of [3, 4.2, 5.4, 6.6]) robot(X, Z + far)
    robot(X + 1, Z + 4)
    const { struck } = shown(0)
    expect(struck).toHaveLength(GUNS.huntingRifle.through)
    fire(0)
    const hurt = [1, 2, 3, 4, 5].filter((id) => (w.horde.all.get(id)?.health ?? 0) < robotOf('humanoid').health)
    expect(hurt).toEqual(struck.map((s) => s.target.id))
  })
  test('ends at the face of a wall, not in it', () => {
    const { w, p, shown } = make('pistol')
    for (let x = 44; x < 52; x++) for (let y = Math.floor(p.y); y < p.y + 4; y++) w.grid.set(x, y, 50, 1)
    expect(shown(0).end.z).toBeGreaterThanOrEqual(50)
    expect(shown(0).end.z).toBeLessThan(50.11)
  })
  test('no pellet goes past the edges shown, standing, walking or running', () => {
    let seed = 5
    const { w, p, fire } = make('shotgun', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
    let widest = 0
    const run = WALK.v * WALK.runTimes
    for (const [v, times] of [[0, 1], [WALK.v / 2, (1 + SHOT.strayWalk) / 2], [WALK.v, SHOT.strayWalk], [(WALK.v + run) / 2, (SHOT.strayWalk + SHOT.strayRun) / 2], [run, SHOT.strayRun]] as const) {
      expect(strayNow(p, v)).toBeCloseTo(times)
      p.pack[0]!.loaded = 5
      p.swungAt = -Infinity
      w.hear('a', { t: 'me', x: p.x, y: p.y, z: p.z, facing: 0, isMoving: v > 0, isRunning: v > WALK.v, v })
      const most = GUNS.shotgun.spreadDeg * strayNow(p, v) * (Math.PI / 180)
      const off = Math.max(...fire(0).map(([x, , z]) => Math.abs(Math.atan2(x - X, z - Z))))
      expect(off).toBeLessThanOrEqual(most + 0.01)
      expect(off).toBeGreaterThan(widest)
      widest = off
    }
  })
  test('strays as one goes, also from one whose page says they stand while they run', () => {
    let drawn = 0
    const { w, p, fire } = make('shotgun', () => (drawn++ % 2 ? 0.2 : 0.9))
    const off = (v: number, told: number) => {
      p.goes = undefined
      for (let i = 0; i < 12; i++) {
        p.budget = 10
        w.hear('a', { t: 'me', x: X, y: p.y, z: Z + (i % 2 ? v * 0.1 : 0), facing: 0, isMoving: true, v: told })
        w.tick(0.1)
      }
      Object.assign(p, { x: X, z: Z, swungAt: -Infinity, reload: null })
      p.pack[0]!.loaded = 5
      w.drain()
      drawn = 0
      const [x, , z] = fire(0)[0]
      return Math.abs(Math.atan2(x - X, z - Z))
    }
    const run = WALK.v * WALK.runTimes
    const all = [0, WALK.v / 2, WALK.v, run].map((v) => off(v, v))
    for (let i = 1; i < all.length; i++) expect(all[i]).toBeGreaterThan(all[i - 1])
    expect(off(run, 0)).toBeCloseTo(all[3], 2)
  })
  test('goes up and down with the barrel, as far as one is raised', () => {
    const { w, p } = make('huntingRifle')
    const end = (m: { rise?: number }) => {
      p.pack[0]!.loaded = 5
      p.swungAt = -Infinity
      w.drain()
      w.hear('a', { t: 'shoot', facing: 0, ...m })
      w.tick(0.1)
      const [x, y, z] = (w.drain().all.news.find((n) => n.t === 'shoots') as Extract<News, { t: 'shoots' }>).ends[0]
      return (y - p.y - MUZZLE_H) / Math.hypot(x - X, z - Z)
    }
    expect(end({ rise: 0.1 })).toBeCloseTo(0.1, 2)
    expect(end({ rise: 9 })).toBeCloseTo(RISE_MOST, 2)
    expect(end({})).toBeCloseTo(0, 2)
  })
  test('at a car it goes to the place of it that is pointed at', () => {
    const car = { x: 10, y: 2, z: 20, facing: 0.7, look: 0 }
    const p = { x: 4, y: 2, z: 14 }
    const { facing, rise } = wayToCar(p, car, { along: 0.1, across: 0.38, high: 1.13 })
    const met = carInWay([car, { ...car, x: 14, z: 24 }], { ...p, y: p.y + MUZZLE_H }, Math.sin(facing), Math.cos(facing), rise, 30)
    expect(met?.car).toBe(car)
    expect(met?.at.far).toBeLessThan(Math.hypot(6, 6))
  })
})

describe('on the real land a shot ends at what is in its way, as that is drawn, and strikes no one behind it', async () => {
  const land = survivorsLand(await wholeLand())
  const solids = solidsOf(land)
  const grid = new Grid(land.chunk, solids)
  /** From `far` off, over level ground with nothing else on it, at what stands at (x, z), with someone as far behind it: where it ends, and whom it strikes. */
  const at = (x: number, z: number, y: number, far: number, h = 1.7) => {
    const all = []
    for (let k = 0; k < 16; k++) {
      const facing = (k * Math.PI) / 8
      const [fx, fz] = [Math.sin(facing), Math.cos(facing)]
      const p = { x: x - fx * far, y, z: z - fz * far }
      if (Math.abs(grid.floorUnder(p.x, p.z, y + 0.6) - y) > 0.01) continue
      const { end, struck } = wayOfShot(grid, p, facing, 0, { range: 60, through: 1 }, [{ at: { x: x + fx * far, y, z: z + fz * far }, h }], () => null)
      all.push({ far: Math.hypot(end.x - p.x, end.z - p.z), struck: struck.length })
    }
    return all
  }
  test('at a trunk, a parked car, and what a war has left', () => {
    let [trunks, cars, stands] = [0, 0, 0]
    for (let x = 400; x < 700; x++)
      for (let z = 400; z < 700; z++) {
        const top = grid.floorUnder(x + 0.5, z + 0.5, HEIGHT)
        if (isTree(kindOf(grid.get(x, top - 1, z)))) {
          const y = grid.floorUnder(x + 0.5, z + 0.5, top - 1)
          for (const { far, struck } of at(x + 0.5, z + 0.5, y, 3)) trunks++, expect(struck).toBe(0), expect(far).toBeLessThan(3)
        }
        for (const s of solids.at(x, z)) {
          const isTall = !s.isWire && Math.floor(s.x) === x && Math.floor(s.z) === z && s.top > s.y + 1.5 && Math.min(s.w, s.d) > 0.1 && Math.max(s.w, s.d) < 4
          // (With what it stands on dug away, it is gone.)
          if (isTall && grid.isBlocked(s.x - 0.01, s.y + 1.1, s.z - 0.01, s.x + 0.01, s.y + 1.3, s.z + 0.01)) for (const { far, struck } of at(s.x, s.z, s.y, 5)) stands++, expect(struck).toBe(0), expect(far).toBeLessThan(5)
        }
      }
    for (const car of grid.carsNear(400, 400, 700, 700)) for (const { far, struck } of at(car.x, car.z, car.y, 5)) cars++, expect(struck).toBe(0), expect(far).toBeLessThan(5)
    for (const n of [trunks, cars, stands]) expect(n).toBeGreaterThan(50)
  })
  test('where someone low is hidden by what a level shot would go over, it ends there and not beyond', () => {
    const flat = new Grid()
    for (let x = 0; x < 16; x++) for (let z = 0; z < 32; z++) flat.set(x, 0, z, 1)
    for (let x = 0; x < 16; x++) flat.set(x, 1, 12, 1)
    const { end, struck } = wayOfShot(flat, { x: 8, y: 1, z: 5 }, 0, 0, { range: 25, through: 1 }, [{ at: { x: 8, y: 1, z: 13.6 }, h: 0.6 }], () => null)
    expect(struck).toHaveLength(0)
    expect(end.z).toBeGreaterThan(11.99)
    expect(end.z).toBeLessThan(13.01)
  })
})
