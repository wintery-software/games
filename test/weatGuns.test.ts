import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { textOf } from '@/i18n'
import { type Kept, World } from '@/weat/game'
import { countOf, GEAR, kgOf, load, newPack, newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { AMMO, type Gun, GUNS, type GunKind, SHOT } from '@/weat/guns'
import { ACTS, fillingOf, firedOf, GUN_SOUNDS, type GunAct, passOf, struckOf } from '@/weat/gunSounds'
import type { Sound } from '@/weat/hear'
import { cellOf } from '@/weat/kinds'
import type { FromWorld, News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { boxOf, goodsOf, LACKS, priceAt, shopOf } from '@/weat/shops'
import { loadOf, overload, pace, stepEffort } from '@/weat/stats'
import './weatEconomy'

const REEDS = shopOf('reeds')!
import { WAYS } from '@/weat/sound'
import LIST from '../public/assets/sounds/sounds.json'
import { VILLAGE } from './weatVillage'

/** How long what is there of each is heard (s). */
const longOf = (sound: Sound) => (LIST.sounds as Record<string, { seconds: number }>)[WAYS[sound].file].seconds
const actLong = (act: GunAct) => longOf(`act-${act}`)

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
/** Open, level ground of the village. */
const [X, Z] = [47.5, 47.5]
function make(kind: GunKind, loaded = GUNS[kind].holds, rounds = 0) {
  const w = new World(sandbox, VILLAGE, undefined, seeded(), () => NOON, undefined, { isBuildable: false, hasRobots: false })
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
  return { w, p, news, no, run, robot: (x: number, z: number, k: 'humanoid' | 'riot' = 'humanoid') => w.horde.add(k, x, w.grid.floorUnder(x, z, HEIGHT), z), shots: () => news.filter((n) => n.t === 'shoots').length }
}

test('a gun does far more than any blow; to a player no more than they can take of the smaller ones', () => {
  const blows = Object.values(GEAR).flatMap((g) => (g.is === 'weapon' ? [g] : []))
  const [hardest, blade] = [Math.max(...blows.map((g) => g.damage)), GEAR.katana.damage]
  for (const [kind, g] of Object.entries(GUNS) as [GunKind, Gun][]) {
    expect(g.damage * g.pellets, kind).toBeGreaterThan(kind === 'rimfireRifle' ? blade : hardest)
    expect((g.damage * g.pellets) / g.everyS, kind).toBeGreaterThan(Math.max(...blows.map((b) => b.damage / b.everyS)) * (g.isManual ? 1.5 : 1.8))
  }
  expect(GUNS.pistol.damage * SHOT.onPlayers * 3).toBeLessThan(100)
})

test('each gun is sold, and what it fires, and has a sound of its own; what is heard as it is filled, is there', () => {
  const sold = goodsOf(REEDS)
  for (const [kind, g] of Object.entries(GUNS) as [GunKind, Gun][]) {
    expect(sold, kind).toEqual(expect.arrayContaining([kind, g.ammo]))
    expect(boxOf(g.ammo), kind).toBeGreaterThan(1)
    expect(priceAt(REEDS, kind), kind).toBeGreaterThan(priceAt(REEDS, g.ammo) * 10)
    const { cycle, hand, out, each, in: last, racks } = GUN_SOUNDS[kind]
    expect(!!hand, kind).toBe(!!g.isManual)
    expect(longOf(`gun-${kind}`), kind).toBeGreaterThan(0)
    for (const act of [cycle, hand?.open, hand?.shut, ...out, each, ...last, ...(racks ?? [])]) if (act) expect(actLong(act), act).toBeGreaterThan(0)
  }
  const used = new Set(Object.values(GUN_SOUNDS).flatMap((g) => [g.cycle, g.hand?.open, g.hand?.shut, ...g.out, g.each, ...g.in, ...(g.racks ?? [])]))
  for (const act of Object.keys(ACTS)) expect(used, act).toContain(act)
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
    for (const kind of ['mp5', 'ddm4', 'ar15', 'ak47', 'mcx', 'm14', 'svd', 'vector', 'glock18'] as const) {
      const everyMs = GUNS[kind].everyS * 1000 + 7
      expect(fired(kind, everyMs, Math.ceil(everyMs * 0.09) * 100), kind).toBeGreaterThanOrEqual(9)
    }
    expect(fired('ar15', 20, 1500)).toBeLessThanOrEqual(1 + Math.ceil(1.65 / (GUNS.ar15.everyS * 0.85)))
    expect(fired('huntingRifle', 20, 5000)).toBe(3)
  })
  test('fires on while its trigger is held only if it is automatic', () => {
    const fired = (kind: GunKind) => {
      const { w, run, shots } = make(kind)
      for (let i = 0; i < 4; i++) w.hear('a', { t: 'shoot', facing: 0, ...(i && { isHeld: true }) }), run(GUNS[kind].everyS + 0.1)
      return shots()
    }
    for (const kind of ['ar15', 'mp5', 'glock18', 'm14'] as const) expect(fired(kind), kind).toBe(4)
    for (const kind of ['pistol', 'revolver', 'shotgun', 'huntingRifle', 'garand', 'm82'] as const) expect(fired(kind), kind).toBe(1)
  })
  test('that is filled by a clip flings it out, empty, with its last round, and no other gun does', () => {
    const last = (kind: GunKind, rounds: number) => {
      const { w, run, news } = make(kind, rounds)
      for (let i = 0; i < rounds; i++) w.hear('a', { t: 'shoot', facing: 0 }), run(GUNS[kind].everyS + 0.1)
      return news.flatMap((n) => (n.t === 'shoots' ? [!!n.isClipOut] : []))
    }
    expect(last('garand', 3)).toEqual([false, false, true])
    for (const kind of ['huntingRifle', 'svd', 'staccato'] as const) expect(last(kind, 2), kind).toEqual([false, false])
  })
  test('strikes whoever is that way, a round at a time, and no sooner than it can', () => {
    const { w, p, robot, run, shots } = make('huntingRifle')
    const [ahead, behind] = [robot(X, Z + 5), robot(X, Z - 5)]
    w.hear('a', { t: 'shoot', facing: 0 })
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.1)
    expect(shots()).toBe(1)
    expect(p.pack[0]).toMatchObject({ loaded: 4, left: GUNS.huntingRifle.hits - 1 })
    expect([w.horde.all.has(ahead.id), w.horde.all.has(behind.id)]).toEqual([false, true])
  })
  test('one shot of a rifle goes through as many as it can, a pistol’s stops at the first', () => {
    const left = (kind: GunKind) => {
      const { w, robot, run } = make(kind)
      const all = [3, 4.2, 5.4, 6.6].map((far) => robot(X, Z + far))
      w.hear('a', { t: 'shoot', facing: 0 })
      run(0.1)
      return all.filter((z) => z.health < 48).length
    }
    expect(left('huntingRifle')).toBe(3)
    expect(left('pistol')).toBe(1)
  })
  test('does not shoot through a wall', () => {
    const { w, p, robot, run, news } = make('huntingRifle')
    const z = robot(X, Z + 5)
    for (let x = 44; x < 52; x++) for (let y = Math.floor(p.y); y < p.y + 4; y++) w.grid.set(x, y, 50, 1)
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.1)
    expect(z.health).toBe(48)
    const shot = news.find((n) => n.t === 'shoots') as Extract<News, { t: 'shoots' }>
    expect(shot.ends[0][2]).toBeLessThan(50.6)
  })
  test('is heard far off, and brings them', () => {
    const { w, robot, run } = make('shotgun')
    const [near, far] = [robot(X + 20, Z), robot(X + 20, Z)]
    far.x = X - 60
    w.hear('a', { t: 'shoot', facing: 0 })
    run(0.1)
    expect([near.prey, far.prey]).toEqual(['a', null])
  })
  test('a shotgun does more close by than far off', () => {
    const harm = (far: number) => {
      const { w, robot, run } = make('shotgun')
      const z = robot(X, Z + far)
      z.health = 1000
      w.hear('a', { t: 'shoot', facing: 0 })
      run(0.1)
      return 1000 - z.health
    }
    expect(harm(1.5)).toBeGreaterThan(harm(11) * 1.5)
  })
})

test('a gun weighs what the real one does with its magazine empty, and the rounds in it besides', () => {
  const { w, p, run } = make('pistol', 0, 100)
  expect(GUNS.pistol.kg).toBe(0.67)
  const empty = kgOf(p.pack)
  // (The rounds only go from the pack into the gun.)
  load(p.pack, 0)
  expect(p.pack[0]!.loaded).toBe(15)
  expect(kgOf(p.pack)).toBeCloseTo(empty)
  expect(kgOf([p.pack[0]])).toBeCloseTo(0.67 + 15 * AMMO.pistolRounds.kg)
  w.hear('a', { t: 'shoot', facing: 0 })
  run(0.1)
  expect(kgOf(p.pack)).toBeCloseTo(empty - AMMO.pistolRounds.kg)
})
test('what fires by itself does so as fast as the real one (rounds a minute)', () => {
  const perMinute = (k: GunKind) => Math.round(60 / GUNS[k].everyS)
  expect([perMinute('mp5'), perMinute('vector'), perMinute('glock18')]).toEqual([800, 1200, 1200])
  expect([perMinute('ar15'), perMinute('ddm4')]).toEqual([800, 800])
  for (const [kind, g] of Object.entries(GUNS) as [GunKind, Gun][]) expect(g.isAutomatic ? g.everyS < 0.1 : g.everyS >= 0.12, kind).toBe(true)
  // (A bolt worked by hand, by one practised at it: every 2 to 3 s.)
  for (const kind of ['huntingRifle', 't3x', 'axmc'] as const) expect(perMinute(kind) >= 20 && perMinute(kind) <= 30, kind).toBe(true)
  for (const [kind, least, most] of [['ak47', 600, 650], ['mcx', 800, 900], ['m14', 700, 750]] as const) expect(perMinute(kind) >= least && perMinute(kind) <= most, kind).toBe(true)
})

test('the pistol that fires by itself is the rarest thing in the shop', () => {
  expect(LACKS.glock18).toBeGreaterThan(0.98)
  expect(priceAt(REEDS, 'glock18')).toBe(Math.max(...goodsOf(REEDS).map((k) => priceAt(REEDS, k))))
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
    // (The page shows it at the player; no word is sent.)
    expect(no).toEqual([])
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
    const again = new World(sandbox, VILLAGE, structuredClone(w.save()) as Kept, seeded(), () => NOON, undefined, { isBuildable: false, hasRobots: false })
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
  test('with endless load, the dev panel’s, nothing carried weighs on whoever has it and no one else, till it is off', () => {
    const { w, p } = make('pistol', 0, 20)
    const q = w.join('b', '乙')
    const most = (o: typeof p) => [pace(w.ownOf(o)).value, stepEffort(w.ownOf(o)).value, overload(w.ownOf(o))]
    const light = most({ ...p, pack: [] })
    for (const o of [p, q]) o.pack = [newStack('splint', NOON, 99)]
    const heavy = most(p)
    expect(heavy).not.toEqual(light)
    w.dev('a', { do: 'be', isSafe: false, hasEndlessLoad: true, speed: 1 })
    expect([most(p), most(q)]).toEqual([light, heavy])
    // (What it weighs is told as it is.)
    expect(loadOf(w.ownOf(p))).toBeCloseTo(29.7)
    w.dev('a', { do: 'be', isSafe: false, speed: 1 })
    expect(most(p)).toEqual(heavy)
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

describe('what is heard of a gun', () => {
  const filled = (kind: GunKind, { k = 1, n = GUNS[kind].holds, isEmpty = true } = {}) => fillingOf(GUN_SOUNDS[kind], GUNS[kind].reloadS * k, { n, isEmpty }, actLong)
  const acts = (all: { act: GunAct }[]) => all.map((d) => d.act)

  test('filled, its steps come one after another, the last just before it can be fired, however quick it is', () => {
    for (const kind of Object.keys(GUNS) as GunKind[])
      for (const k of [1, 0.7, 0.5])
        for (const isEmpty of [true, false]) {
          const all = filled(kind, { k, isEmpty })
          const s = GUNS[kind].reloadS * k
          expect(all.map((d) => d.at), kind).toEqual(all.map((d) => d.at).sort((a, b) => a - b))
          expect(all.at(-1)!.at + actLong(all.at(-1)!.act), kind).toBeLessThan(s + 0.12)
          expect(all.at(-1)!.at, kind).toBeGreaterThan(s * 0.5)
          const rounds = all.filter((d) => d.act === GUN_SOUNDS[kind].each)
          for (const [i, d] of rounds.entries()) if (i) expect(d.at - rounds[i - 1].at, kind).toBeGreaterThan(0.24)
        }
  })
  test('racked only when there was nothing in it, and round by round only as many as go in', () => {
    expect(acts(filled('pistol'))).toEqual(['pistol-magazine-out', 'pistol-magazine-in', 'pistol-slide-open', 'pistol-slide-shut'])
    expect(acts(filled('pistol', { isEmpty: false }))).toEqual(['pistol-magazine-out', 'pistol-magazine-in'])
    expect(acts(filled('revolver'))).toEqual(['revolver-cylinder-open', 'revolver-cases-out', ...Array(6).fill('revolver-round-in'), 'revolver-cylinder-shut'])
    expect(acts(filled('shotgun', { n: 2 }))).toEqual([...Array(2).fill('shotgun-shell-in'), 'shotgun-pump-open', 'shotgun-pump-shut'])
    expect(filled('revolver', { k: 0.5 }).length).toBeLessThan(filled('revolver').length)
    // (A revolver drops what was fired as it is opened; no other gun drops any then.)
    expect(filled('revolver', { n: 4 }).filter((d) => d.cases)).toMatchObject([{ act: 'revolver-cases-out', cases: 4 }])
    expect(filled('ar15').some((d) => d.cases)).toBe(false)
  })
  test('one worked by hand is open and shut again before its next shot; its case is out as it opens', () => {
    for (const [kind, g] of Object.entries(GUNS) as [GunKind, Gun][]) {
      const all = firedOf(GUN_SOUNDS[kind], g.everyS, actLong)
      expect(all, kind).toHaveLength(g.isManual ? 2 : kind === 'revolver' ? 0 : 1)
      if (all[0]) expect(all[0].cases, kind).toBe(1)
      if (g.isManual) expect(all[1].at + actLong(all[1].act), kind).toBeLessThan(g.everyS)
      if (g.isManual) expect(all[1].at, kind).toBeGreaterThan(all[0].at)
    }
  })
  test('its bullet is heard to pass whoever it passes near, not who fires it nor who is far', () => {
    const [from, to] = [{ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 40 }]
    expect(passOf(from, to, { x: 1.5, y: 1, z: 20 })).toMatchObject({ x: 0, z: 20 })
    expect(passOf(from, to, { x: 0.5, y: 1, z: 1 })).toBeNull()
    expect(passOf(from, to, { x: 6, y: 1, z: 20 })).toBeNull()
    expect(passOf(from, to, { x: 0, y: 1, z: 45 })).toBeNull()
  })
  test('what it strikes tells what is heard of it; nothing is where it ends in the air', () => {
    const wall = (of: 'stone' | 'wood' | 'sand') => ({ waterY: 0, get: (_x: number, _y: number, z: number) => (z >= 10 ? cellOf(of) : 0) })
    const from = { x: 0.5, y: 1.2, z: 0.5 }
    expect(struckOf(wall('stone'), from, { x: 0.5, y: 1.2, z: 10 })).toEqual({ of: 'stone', isGrazed: false })
    expect(struckOf(wall('wood'), from, { x: 0.5, y: 1.2, z: 10 })).toEqual({ of: 'wood', isGrazed: false })
    expect(struckOf(wall('sand'), from, { x: 60.4, y: 1.2, z: 10 })).toEqual({ of: 'earth', isGrazed: false })
    expect(struckOf(wall('stone'), from, { x: 60.4, y: 1.2, z: 10 })).toEqual({ of: 'stone', isGrazed: true })
    expect(struckOf(wall('stone'), from, { x: 0.5, y: 1.2, z: 8 })).toBeNull()
  })
})
