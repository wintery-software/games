import { existsSync } from 'node:fs'
import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { textOf } from '@/i18n'
import { type Kept, World } from '@/weat/game'
import { countOf, GEAR, load, newPack, newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { BURST, type Gun, GUNS, type GunKind, ON_PLAYERS } from '@/weat/guns'
import { CHANGES, fillingOf, slideIn } from '@/weat/hear'
import type { FromWorld, News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { boxOf, goodsOf, LACKS, priceAt } from '@/weat/shops'
import { WAYS } from '@/weat/sound'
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
      no.push(...d.each.flatMap(({ msg }) => (msg.t === 'no' ? [textOf((msg as Extract<FromWorld, { t: 'no' }>).said)] : [])))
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

test('each gun is sold, and what it fires, and has a sound of its own; what is heard as it is filled, is there', () => {
  const sold = goodsOf('guns')
  for (const [kind, g] of Object.entries(GUNS) as [GunKind, Gun][]) {
    expect(sold, kind).toEqual(expect.arrayContaining([kind, g.ammo]))
    expect(boxOf(g.ammo), kind).toBeGreaterThan(1)
    expect(priceAt('guns', kind), kind).toBeGreaterThan(priceAt('guns', g.ammo) * 10)
    const { in: put, out, each } = CHANGES[kind]
    for (const sound of [`gun-${kind}` as const, put, ...(out ? [out] : []), ...(each?.of ?? [])]) expect(existsSync(`public/sounds/${WAYS[sound].file}`), sound).toBe(true)
  }
  for (const [kind, c] of Object.entries(CHANGES)) expect(slideIn(GUNS[kind as GunKind].reloadS, c), kind).toBeGreaterThan(0.4)
})

describe('a gun', () => {
  test('fires as fast as it can, though the world goes by in steps; and no faster for being asked more often', () => {
    const fired = (kind: GunKind, everyMs: number, forMs: number) => {
      const { w, run, shots } = make(kind)
      let at = 0
      for (let now = 100; now <= forMs; now += 100) {
        for (; at < now; at += everyMs) w.hear('a', { t: 'shoot', facing: 0 })
        run(0.1)
      }
      return shots()
    }
    for (const kind of ['mp5', 'ddm4', 'ar15', 'vector', 'glock18'] as const) {
      const everyMs = GUNS[kind].everyS * 1000 + 7
      expect(fired(kind, everyMs, everyMs * 9), kind).toBeGreaterThanOrEqual(9)
    }
    expect(fired('ar15', 20, 1500)).toBeLessThanOrEqual(1 + Math.ceil(1.65 / (0.25 * 0.85)))
    expect(fired('huntingRifle', 20, 3000)).toBe(3)
  })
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

describe('a gun that bursts now and then', () => {
  /** Fired till it bursts. */
  const burst = (o: { health?: number; isFull?: boolean } = {}) => {
    const { w, p, run, news, no, zombie } = make('p320', 17, 30)
    if (o.isFull) for (let i = 1; i < p.pack.length; i++) p.pack[i] = newStack('katana', NOON)
    const near = zombie(X + 1, Z)
    near.health = 1000
    const isBurst = () => news.some((n) => n.t === 'shoots' && n.isBurst)
    for (let i = 0; i < 3000 && !isBurst(); i++) {
      Object.assign(p.pack[0]!, { loaded: 17, left: GUNS.p320.hits })
      if (!o.isFull) p.pack[5] = newStack('pistolRounds', NOON, 30)
      Object.assign(near, { x: X + 1, z: Z, health: 1000 })
      Object.assign(p, { x: X, z: Z, health: o.health ?? 50, sparedUntil: 0 })
      w.hear('a', { t: 'shoot', facing: Math.PI })
      run(0.1)
    }
    expect(isBurst()).toBe(true)
    return { p, no, near }
  }
  test('is only the one, about one shot in a hundred', () => {
    expect(Object.entries(GUNS).flatMap(([k, g]: [string, Gun]) => (g.bursts ? [[k, g.bursts]] : []))).toEqual([['p320', 0.01]])
  })
  test('hurts a little, wears the gun, gives back the rounds, and hurts what is close by', () => {
    const { p, no, near } = burst()
    expect(p.health).toBeGreaterThan(50 - BURST.harm - 1)
    expect(p.health).toBeLessThan(50 - BURST.harm + 1)
    expect(p.pack[0]).toMatchObject({ kind: 'p320', loaded: 0, left: GUNS.p320.hits - Math.ceil(GUNS.p320.hits * BURST.wears) })
    expect(countOf(p.pack, 'pistolRounds')).toBe(46)
    expect(near.health).toBeLessThan(1000)
    expect(no).toEqual(['Zig P320 手枪炸膛'])
  })
  test('never kills who fires it, and loses no round', () => {
    const { p } = burst({ health: 3, isFull: true })
    expect([p.isDown, p.pack[0]!.loaded]).toEqual([false, 16])
    expect(p.health).toBeGreaterThan(0)
  })
})

test('the pistol that fires by itself is the rarest thing in the shop', () => {
  expect(LACKS.glock18).toBeGreaterThan(0.98)
  expect(priceAt('guns', 'glock18')).toBe(Math.max(...goodsOf('guns').map((k) => priceAt('guns', k))))
})

describe('filling it', () => {
  test('takes its time and the rounds in the pack, no more than it holds', () => {
    const { w, p, run } = make('pistol', 3, 20)
    w.hear('a', { t: 'reload' })
    run(1.5)
    expect(p.pack[0]!.loaded).toBe(3)
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.4)
    expect([p.pack[0]!.loaded, p.pack[5]!.n]).toEqual([15, 8])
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
  test('is given up too for the same one in hand again, or for another gun put in its place', () => {
    const { w, p, run } = make('shotgun', 0, 10)
    w.hear('a', { t: 'reload' })
    w.hear('a', { t: 'hand', slot: 1 })
    w.hear('a', { t: 'hand', slot: 0 })
    run(4)
    expect(p.pack[0]!.loaded).toBe(0)
    p.pack[1] = { ...p.pack[0]! }
    w.hear('a', { t: 'reload' })
    w.hear('a', { t: 'move', from: 1, to: 0 })
    run(4)
    expect([p.pack[0]!.loaded, p.pack[1]!.loaded]).toEqual([0, 0])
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

test('a gun filled round by round is heard to be: one after another, all before it is shut, fewer where there is less time', () => {
  const heard = (kind: GunKind, k = 1) => fillingOf(CHANGES[kind], GUNS[kind].reloadS * k)
  expect(heard('revolver').map((f) => f.sound)).toEqual(['reload-cylinder-out', ...[1, 2, 3, 2, 1, 3].map((n) => `reload-cylinder-${n}`), 'reload-cylinder'])
  expect(heard('shotgun')).toHaveLength(GUNS.shotgun.holds + 1)
  expect(heard('huntingRifle')).toHaveLength(GUNS.huntingRifle.holds + 2)
  for (const kind of Object.keys(CHANGES) as GunKind[])
    for (const k of [1, 0.7, 0.56]) {
      const all = heard(kind, k)
      const rounds = all.filter((f) => CHANGES[kind].each?.of.includes(f.sound))
      expect(all.map((f) => f.at), kind).toEqual(all.map((f) => f.at).sort((a, b) => a - b))
      for (const [i, f] of rounds.entries()) if (i) expect(f.at - rounds[i - 1].at, kind).toBeGreaterThan(0.24)
      expect(all.at(-1)!.sound).toBe(CHANGES[kind].in)
    }
  expect(heard('revolver', 0.56).length).toBeLessThan(heard('revolver').length)
})
