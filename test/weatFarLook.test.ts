import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { goneFar, pushOf, within } from '@/weat/farLook'
import { World } from '@/weat/game'
import { gearIn, newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { type Gun, type GunKind, GUNS } from '@/weat/guns'
import { Sandbox } from '@/weat/sandbox'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const [X, Z] = [47.5, 47.5]

describe('looking far along a gun', () => {
  test('stays while the pointer is near the middle, and goes the harder the nearer the edge', () => {
    expect(pushOf(800, 450, 1600, 900)).toEqual({ x: 0, y: 0 })
    expect(pushOf(900, 450, 1600, 900)).toEqual({ x: 0, y: 0 })
    const [some, all] = [pushOf(1100, 450, 1600, 900), pushOf(1590, 450, 1600, 900)]
    expect(some.x).toBeGreaterThan(0)
    expect(all.x).toBeGreaterThan(some.x)
    expect(all.x).toBeLessThanOrEqual(1)
    // (Up the picture is up.)
    expect(pushOf(800, 10, 1600, 900).y).toBeGreaterThan(0)
  })
  test('comes to the gun’s range in some seconds, and no farther', () => {
    let [at, s] = [{ x: 0, z: 0 }, 0]
    while (Math.hypot(at.x, at.z) < 800 && s < 30) (at = goneFar(at, { x: 1, z: 0 }, s, 1 / 60, 800)), (s += 1 / 60)
    expect(s).toBeGreaterThan(2)
    expect(s).toBeLessThan(9)
    expect(goneFar(at, { x: 1, z: 0 }, s, 1, 800).x).toBeCloseTo(800)
    // (Hardly on while the land there is not drawn.)
    expect(goneFar({ x: 100, z: 0 }, { x: 1, z: 0 }, 5, 0.1, 800, 0.5).x).toBeLessThan(101)
    expect(within({ x: 300, z: 400 }, 250)).toEqual({ x: 150, z: 200 })
  })
})

describe('the place looked at', () => {
  function make(kind: GunKind, far: number, hasZombies = false) {
    const roads = Array.from({ length: 100 }, (_, i) => [X + far - 45 + (i % 10) * 10, Z + Math.floor(i / 10) * 8] as [number, number])
    let seed = 7
    const rnd = hasZombies ? () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 : () => 0.5
    const w = new World(sandbox, { ...VILLAGE, roads }, undefined, rnd, () => NOON, undefined, { isBuildable: false, hasZombies })
    const p = w.join('a', '甲')
    Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0, hand: 0 })
    p.pack.fill(null)
    p.pack[0] = { ...newStack(kind, NOON), loaded: GUNS[kind].holds }
    const look = (at: number | null) => w.hear('a', { t: 'eye', at: at === null ? null : { x: X + at, z: Z } })
    const run = (s: number) => { for (let i = 0; i < s * 10; i++) w.tick(0.1) }
    const there = () => [...w.horde.all.values()].filter((z) => Math.hypot(z.x - X - far, z.z - Z) < 100)
    return { w, p, look, run, there }
  }
  test('has its zombies while it is looked at, and none once it is not', () => {
    const { w, look, run, there } = make('m82', 400, true)
    run(2)
    expect(there()).toHaveLength(0)
    look(400)
    expect(w.whereabouts()).toContainEqual({ x: X + 400, z: Z })
    run(1)
    expect(there().length).toBeGreaterThan(0)
    look(null)
    run(1)
    expect(there()).toHaveLength(0)
  })
  test('is told only as far as the gun in hand reaches', () => {
    const { w, p, look } = make('pistol', 400)
    look(400)
    expect(w.whereabouts()).toHaveLength(1)
    look(40)
    expect(w.whereabouts()).toHaveLength(2)
    p.pack[0] = null
    expect(w.whereabouts()).toHaveLength(1)
  })
  test('has whoever stands there struck, up or down a slope, for what is left of the harm so far off', () => {
    const { w, p, look, run } = make('m14', 440)
    const y = w.grid.floorUnder(X + 440, Z, HEIGHT)
    p.y = y + 12
    for (let x = Math.floor(X); x < X + 440; x++) for (let at = Math.floor(y); at < HEIGHT; at++) w.grid.set(x, at, Math.floor(Z), 0)
    const z = w.horde.add('walker', X + 440, y, Z, { level: 1, zone: null })
    z.health = 1e6
    look(440)
    const fire = (rise?: number) => (w.hear('a', { t: 'shoot', facing: Math.PI / 2, rise }), run(1.2), 1e6 - z.health)
    expect(fire()).toBe(0)
    const struck = fire(-12 / 440)
    expect(struck).toBeGreaterThan(0)
    expect(struck).toBeLessThan((gearIn(p.pack[0]!) as Gun).damage)
  })
})
