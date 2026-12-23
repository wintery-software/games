import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { type Kept, World } from '@/weat/game'
import { countOf, GEAR, load, newPack, newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { type Gun, GUNS, type GunKind, ON_PLAYERS } from '@/weat/guns'
import { slideIn } from '@/weat/hear'
import type { FromWorld, News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
/** Open, level ground of the village. */
const [X, Z] = [47.5, 47.5]
function make(kind: GunKind, loaded = GUNS[kind].holds, rounds = 0) {
  const w = new World(sandbox, VILLAGE, undefined, seeded(), () => NOON, undefined, { isBuildable: false, hasZombies: false })
  const p = w.join('a', '甲')
  Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0, hand: 0 })
  p.pack.fill(null)
  p.pack[0] = { ...newStack(kind, NOON), loaded }
  if (rounds) p.pack[5] = newStack(GUNS[kind].ammo, NOON, rounds)
  w.drain()
  const news: News[] = []
  const no: string[] = []
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s * 10); i++) {
      w.tick(0.1)
      const d = w.drain()
      news.push(...d.all.news)
      no.push(...d.each.flatMap(({ msg }) => (msg.t === 'no' ? [(msg as Extract<FromWorld, { t: 'no' }>).text] : [])))
    }
  }
  return { w, p, news, no, run, zombie: (x: number, z: number, k: 'walker' | 'riot' = 'walker') => w.horde.add(k, x, w.grid.floorUnder(x, z, HEIGHT), z), shots: () => news.filter((n) => n.t === 'shoots').length }
}

test('a gun does far more than any blow; to a player no more than they can take of the smaller ones', () => {
  const blows = Object.values(GEAR).flatMap((g) => (g.is === 'weapon' ? [g] : []))
  const [hardest, blade] = [Math.max(...blows.map((g) => g.damage)), GEAR.katana.damage]
  for (const [kind, g] of Object.entries(GUNS) as [GunKind, Gun][]) {
    expect(g.damage * g.pellets, kind).toBeGreaterThan(kind === 'rimfireRifle' ? blade : hardest)
    expect((g.damage * g.pellets) / g.everyS, kind).toBeGreaterThan(Math.max(...blows.map((b) => b.damage / b.everyS)) * 1.8)
  }
  expect(GUNS.pistol.damage * ON_PLAYERS * 3).toBeLessThan(100)
})

describe('a gun', () => {
  test('strikes whoever is that way, a round at a time, and no sooner than it can', () => {
    const { w, p, zombie, run, shots } = make('huntingRifle')
    const [ahead, behind] = [zombie(X, Z + 5), zombie(X, Z - 5)]
    w.hear('a', { t: 'shoot', facing: 0 })
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.1)
    expect(shots()).toBe(1)
    expect(p.pack[0]).toMatchObject({ loaded: 4, left: GUNS.huntingRifle.hits - 1 })
    expect([w.horde.all.has(ahead.id), w.horde.all.has(behind.id)]).toEqual([false, true])
  })
  test('one shot of a rifle goes through as many as it can, a pistol’s stops at the first', () => {
    const left = (kind: GunKind) => {
      const { w, zombie, run } = make(kind)
      const all = [3, 4.2, 5.4, 6.6].map((far) => zombie(X, Z + far))
      w.hear('a', { t: 'shoot', facing: 0 })
      run(0.1)
      return all.filter((z) => z.health < 48).length
    }
    expect(left('huntingRifle')).toBe(3)
    expect(left('pistol')).toBe(1)
  })
  test('does not shoot through a wall', () => {
    const { w, p, zombie, run, news } = make('huntingRifle')
    const z = zombie(X, Z + 5)
    for (let x = 44; x < 52; x++) for (let y = Math.floor(p.y); y < p.y + 4; y++) w.grid.set(x, y, 50, 1)
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.1)
    expect(z.health).toBe(48)
    const shot = news.find((n) => n.t === 'shoots') as Extract<News, { t: 'shoots' }>
    expect(shot.ends[0][2]).toBeLessThan(50.6)
  })
  test('is heard far off, and brings them', () => {
    const { w, zombie, run } = make('shotgun')
    const [near, far] = [zombie(X + 20, Z), zombie(X + 20, Z)]
    far.x = X - 60
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.1)
    expect([near.prey, far.prey]).toEqual(['a', null])
  })
  test('a shotgun does more close by than far off', () => {
    const harm = (far: number) => {
      const { w, zombie, run } = make('shotgun')
      const z = zombie(X, Z + far)
      z.health = 1000
      w.hear('a', { t: 'shoot', facing: 0 })
      run(0.1)
      return 1000 - z.health
    }
    expect(harm(1.5)).toBeGreaterThan(harm(11) * 1.5)
  })
})

describe('filling it', () => {
  test('takes its time and the rounds in the pack, no more than it holds', () => {
    const { w, p, run } = make('pistol', 3, 20)
    w.hear('a', { t: 'reload' })
    run(1.5)
    expect(p.pack[0]!.loaded).toBe(3)
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.4)
    expect([p.pack[0]!.loaded, p.pack[5]!.n]).toEqual([10, 13])
  })
  test('an empty one is filled as it is fired, or says what is wanting', () => {
    const { w, p, run, no, shots } = make('revolver', 0, 4)
    w.hear('a', { t: 'shoot', facing: 0 })
    run(3.2)
    expect([p.pack[0]!.loaded, p.pack[5], shots()]).toEqual([4, null, 0])
    p.pack[0]!.loaded = 0
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.1)
    expect(no).toEqual(['.357 子弹不足'])
  })
  test('is given up for another thing in hand', () => {
    const { w, p, run } = make('shotgun', 0, 10)
    w.hear('a', { t: 'reload' })
    run(1)
    w.hear('a', { t: 'hand', slot: 1 })
    run(4)
    expect([p.pack[0]!.loaded, p.pack[5]!.n]).toEqual([0, 10])
  })
  test('put away, there is nothing in hand, and nothing is fired', () => {
    const { w, p, run } = make('revolver', 4, 9)
    w.hear('a', { t: 'hand', slot: -1 })
    expect(w.infoOf(p).holds).toBeNull()
    w.hear('a', { t: 'shoot', facing: 0 })
    w.hear('a', { t: 'swing', facing: 0 })
    run(1)
    expect([p.pack[0]!.loaded, p.pack[0]!.kind]).toEqual([4, 'revolver'])
    for (const slot of [-2, 9, 0.5]) w.hear('a', { t: 'hand', slot })
    expect(p.hand).toBe(-1)
    w.hear('a', { t: 'hand', slot: 0 })
    expect(w.infoOf(p).holds).toBe('revolver')
  })
  test('left where one falls, it is as full as it was, after a restart too', () => {
    const { w, p, run } = make('revolver', 4, 9)
    Object.assign(p, { health: 0.5, effects: { bleeding: 60 } })
    run(3)
    expect(p.isDown).toBe(true)
    const again = new World(sandbox, VILLAGE, structuredClone(w.save()) as Kept, seeded(), () => NOON, undefined, { isBuildable: false, hasZombies: false })
    const q = again.join('b', '乙')
    for (const d of [...again.drops.values()]) {
      Object.assign(q, { x: d.x, y: d.y, z: d.z })
      again.tick(0.1)
    }
    expect(q.pack.find((s) => s?.kind === 'revolver')?.loaded).toBe(4)
    expect(countOf(q.pack, 'magnumRounds')).toBe(9)
  })
  test('with endless rounds, the dev panel’s, takes none and no time, for whoever has them and no one else', () => {
    const { w, p, run, shots } = make('pistol', 0, 20)
    const q = w.join('b', '乙')
    Object.assign(q, { x: X - 9, z: Z, y: p.y, sparedUntil: 0, hand: 0 })
    q.pack[0] = { ...newStack('pistol', NOON), loaded: 3 }
    w.dev('a', { do: 'be', isSafe: false, hasEndlessRounds: true, speed: 1 })
    for (let i = 0; i < 30; i++) {
      for (const id of ['a', 'b']) w.hear(id, { t: 'shoot', facing: id === 'a' ? Math.PI / 2 : -Math.PI / 2 })
      run(0.4)
    }
    expect(shots()).toBe(33)
    expect([p.pack[0]!.loaded, p.pack[5]!.n]).toEqual([GUNS.pistol.holds, 20])
    expect(q.pack[0]!.loaded).toBe(0)
    p.pack[0]!.loaded = 2
    w.hear('a', { t: 'reload' })
    expect([p.pack[0]!.loaded, p.reload, p.pack[5]!.n]).toEqual([GUNS.pistol.holds, null, 20])
    w.dev('a', { do: 'be', isSafe: false, speed: 1 })
    w.hear('a', { t: 'shoot', facing: 0 })
    expect(p.pack[0]!.loaded).toBe(GUNS.pistol.holds - 1)
  })
  test('comes from all the stacks there are', () => {
    const pack = newPack(NOON)
    pack[1] = newStack('shotgun', NOON)
    pack[2] = newStack('shells', NOON, 2)
    pack[9] = newStack('shells', NOON, 2)
    load(pack, 1)
    expect([pack[1]!.loaded, countOf(pack, 'shells')]).toEqual([4, 0])
  })
})

test("a pistol's slide is heard to go home just before it can be fired, and its magazine never before it is dropped", () => {
  const { reloadS } = GUNS.pistol
  expect(slideIn(reloadS)).toBeCloseTo(0.82)
  // (As quick as an affix and the attribute make it, too.)
  expect(slideIn(reloadS * 0.7)).toBeCloseTo(0.31)
  expect(slideIn(0.5)).toBe(0)
})
