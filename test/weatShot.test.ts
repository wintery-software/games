import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { World } from '@/weat/game'
import { newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { GUNS, STRAY_RUN, STRAY_WALK, type GunKind } from '@/weat/guns'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { carInWay, MUZZLE_H, wayOfShot, wayToCar } from '@/weat/shot'
import { strayNow } from '@/weat/stats'
import { zombieOf } from '@/weat/zombies'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const [X, Z] = [47.5, 47.5]
/** Of 0.5 alone: every shot goes straight. */
function make(kind: GunKind, rnd = () => 0.5) {
  const w = new World(sandbox, VILLAGE, undefined, rnd, () => NOON, undefined, { isBuildable: false, hasZombies: false })
  const p = w.join('a', '甲')
  Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0, hand: 0 })
  p.pack.fill(null)
  p.pack[0] = { ...newStack(kind, NOON), loaded: GUNS[kind].holds }
  w.drain()
  const zombie = (x: number, z: number) => w.horde.add('walker', x, w.grid.floorUnder(x, z, HEIGHT), z)
  /** What the page shows of it, from what it knows. */
  const shown = (facing: number) => wayOfShot(w.grid, p, facing, 0, GUNS[kind], [...w.horde.all.values()].map((z) => ({ at: { ...z }, h: zombieOf(z.kind).h, id: z.id })), (from, x, z, rise, range) => carInWay(w.traffic.all.values(), from, x, z, rise, range)?.at ?? null)
  const fire = (facing: number) => {
    w.hear('a', { t: 'shoot', facing })
    w.tick(0.1)
    return (w.drain().all.news.find((n) => n.t === 'shoots') as Extract<News, { t: 'shoots' }>).ends
  }
  return { w, p, zombie, shown, fire }
}
const near = (a: { x: number; y: number; z: number }, [x, y, z]: [number, number, number]) => Math.hypot(a.x - x, a.y - y, a.z - z)

describe('where a shot is shown to go', () => {
  test('is where it goes: to whoever is in the way, a wall, or as far as it reaches', () => {
    for (const kind of ['pistol', 'huntingRifle'] as const)
      for (const [facing, isWalled, others] of [[0, false, [[X + 0.2, Z + 6]]], [0, false, []], [0, true, [[X, Z + 6]]], [0.4, true, []], [2, false, [[X + 3, Z - 1.4], [X, Z + 3]]]] as [number, boolean, [number, number][]][]) {
        const { w, p, zombie, shown, fire } = make(kind)
        if (isWalled) for (let x = 40; x < 56; x++) for (let y = Math.floor(p.y); y < p.y + 4; y++) w.grid.set(x, y, 50, 1)
        for (const at of others) zombie(...at)
        const { end } = shown(facing)
        expect(near(end, fire(facing)[0])).toBeLessThan(0.02)
      }
  })
  test('strikes those it is shown to, and no others', () => {
    const { w, zombie, shown, fire } = make('huntingRifle')
    for (const far of [3, 4.2, 5.4, 6.6]) zombie(X, Z + far)
    zombie(X + 1, Z + 4)
    const { struck } = shown(0)
    expect(struck).toHaveLength(GUNS.huntingRifle.through)
    fire(0)
    const hurt = [1, 2, 3, 4, 5].filter((id) => (w.horde.all.get(id)?.health ?? 0) < zombieOf('walker').health)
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
    const { p, fire } = make('shotgun', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
    let widest = 0
    for (const [how, times] of [[{ isMoving: false, isRunning: false }, 1], [{ isMoving: true, isRunning: false }, STRAY_WALK], [{ isMoving: true, isRunning: true }, STRAY_RUN]] as const) {
      expect(strayNow(p, how)).toBeCloseTo(times)
      p.pack[0]!.loaded = 5
      p.swungAt = -Infinity
      Object.assign(p, how)
      const most = GUNS.shotgun.spreadDeg * strayNow(p, how) * (Math.PI / 180)
      const off = Math.max(...fire(0).map(([x, , z]) => Math.abs(Math.atan2(x - X, z - Z))))
      expect(off).toBeLessThanOrEqual(most + 0.01)
      expect(off).toBeGreaterThan(widest)
      widest = off
    }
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
