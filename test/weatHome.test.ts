import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { textOf } from '@/i18n'
import { HEALTH_MAX } from '@/weat/day'
import { DISHES } from '@/weat/dishes'
import { type Kept, type Player, World } from '@/weat/game'
import { DAY_MS, GEAR, gearOf, isSpoiled, newStack, stackOf, swingCost, type Food, type GearKind, type Stack } from '@/weat/gear'
import { gearModel } from '@/weat/gearModel'
import { chilled, freshness, STORES, warmed, type CookShows, type StoreShows } from '@/weat/home'
import { RECIPES } from '@/weat/recipes'
import { entryOf, FLOOR_Y, originOf, wayToThing } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { Sandbox } from '@/weat/sandbox'
import { spotsOf } from '@/weat/spots'
import { xpMost } from '@/weat/attributes'
import { addStamina, canRun, growTo, mostMinOf, SLEEP, STAMINA, rested, resumed, spend, STAMINA_MAX, strain, type Gait } from '@/weat/stamina'
import { healthMost, staminaMost, stepEffort } from '@/weat/stats'
import './weatEconomy'
import { through, VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOW = Date.UTC(2026, 11, 22, 20)
const HOUR_MS = DAY_MS / 24
const [X, Z] = [47.5, 47.5]
const HOME = PLACES.find((p) => planOf(p.id).isPrivate)!.id
const FITTING = PLACES.find((p) => !planOf(p.id)?.isPrivate && planOf(p.id)?.fixtures.some((f) => f.does === 'dress'))!.id

/** Someone in a room (their home, unless told), with nothing in their pack; and what they are shown and refused as they ask. */
function make(place = HOME, kept?: Player) {
  let now = NOW
  const w = new World(sandbox, VILLAGE, undefined, () => 0.5, () => now, undefined, { isBuildable: false, hasRobots: false })
  w.indoors.doors = [{ place, x: X, z: Z - 2, y: -1, nx: 0, nz: 1, w: 2, kind: 'pull' }]
  const p = w.join('a', 'a', kept)
  if (!kept) {
    Object.assign(p, { x: X, z: Z - 2, y: w.grid.floorUnder(X, Z - 2, 40) })
    p.pack.fill(null)
    w.hear('a', { t: place === HOME ? 'claim' : 'enter' })
    through(w, p)
  }
  w.drain()
  /** At the thing that does `what`, asking `ask` of it. */
  const ask = (what: string, asked?: Record<string, unknown>) => {
    const f = planOf(place).fixtures.find((g) => g.does === what)!
    const { x, z } = originOf(p.inside!.slot)
    Object.assign(p, { x: x + f.x + f.w / 2, z: z + f.z + f.d / 2, y: FLOOR_Y })
    w.hear('a', { t: 'act', fixture: f.id, ask: asked })
    const told = w.drain().each.map((e) => e.msg)
    return { no: told.flatMap((m) => (m.t === 'no' ? [textOf(m.said)] : [])), shows: told.flatMap((m) => (m.t === 'shows' ? [structuredClone(m.what)] : [])).at(-1), stamina: told.find((m) => m.t === 'stamina'), told }
  }
  return { w, p, ask, slots: (what: string, asked?: Record<string, unknown>) => (ask(what, asked).shows as StoreShows).slots, pass: (ms: number) => (now += ms) }
}
/** How many of each kind there are in all that is theirs. */
const count = (p: Player) => {
  const n: Partial<Record<GearKind, number>> = {}
  for (const s of [p.pack, ...Object.values(p.store!)].flat()) if (s) n[s.kind] = (n[s.kind] ?? 0) + s.n
  return n
}

describe('all of it put away at once', () => {
  test('what a store keeps goes in, and the rest stays in the pack', () => {
    const { p, ask } = make()
    p.pack[0] = newStack('knife', NOW)
    p.pack[1] = newStack('eggs', NOW, 6)
    p.pack[4] = newStack('water', NOW, 2)
    const { shows, no } = ask('fridge', { putAll: true })
    expect((shows as StoreShows).slots.flatMap((s) => (s ? [[s.kind, s.n]] : []))).toEqual([['eggs', 6], ['water', 2]])
    expect(p.pack.flatMap((s) => (s ? [s.kind] : []))).toEqual(['knife'])
    expect(no).toEqual([])
    expect(ask('fridge', { putAll: true }).no).toEqual(['背包内无食物'])
  })
  test('of what does not fit nothing is lost', () => {
    const { p, ask } = make()
    ask('cupboard')
    p.store!.cupboard.fill(newStack('knife', NOW))
    p.store!.cupboard[3] = null
    p.pack[0] = newStack('eggs', NOW, 6)
    p.pack[1] = newStack('bread', NOW, 2)
    expect(ask('cupboard', { putAll: true }).no).toEqual(['橱柜已满'])
    expect(count(p)).toMatchObject({ eggs: 6, bread: 2 })
    expect(p.pack.filter(Boolean)).toHaveLength(1)
  })
})

describe('the cold', () => {
  const eggs = newStack('eggs', NOW)
  const { roomDays, fridgeDays } = gearOf('eggs') as Food
  test('keeps what share of its life a food has left, there and back', () => {
    const later = NOW + (roomDays * DAY_MS) / 2
    const cold = chilled(eggs, later)
    expect(cold.until! - later).toBeCloseTo((fridgeDays * DAY_MS) / 2, -1)
    expect(warmed(cold, later).until).toBeCloseTo(eggs.until!, -1)
    // Half of what was left gone there, half of it is left out of it.
    const after = later + (fridgeDays * DAY_MS) / 4
    expect(warmed(cold, after).until! - after).toBeCloseTo((roomDays * DAY_MS) / 4, -1)
  })
  test('does not save what is spoiled', () => {
    const later = eggs.until! + 1
    expect(chilled(eggs, later)).toEqual(eggs)
    const cold = chilled(eggs, NOW)
    expect(isSpoiled(warmed(cold, cold.until! + 1), cold.until! + 1)).toBe(true)
  })
  test('does no food harm, in and out many times over', () => {
    for (const kind of Object.keys(GEAR) as GearKind[]) {
      if (gearOf(kind).is !== 'food') continue
      let s: Stack = newStack(kind, NOW)
      const { until } = s
      for (let i = 1; i <= 50; i++) s = warmed(chilled(s, NOW + i * 1000), NOW + i * 1000)
      expect(s.until!, kind).toBeGreaterThan(until! - 1)
      expect(s.until!, kind).toBeLessThan(until! + 1)
    }
    const potato = newStack('potato', NOW)
    expect(chilled(potato, NOW)).toEqual(potato)
  })
  test('is told of by the time left, there and out of it', () => {
    const later = NOW + (roomDays * DAY_MS) / 2
    const [out, cold] = [freshness(eggs, later, false)!, freshness(chilled(eggs, later), later, true)!]
    expect(out.isCold).toBe(false)
    expect(cold.isCold).toBe(true)
    expect(out.share).toBeCloseTo(0.5)
    expect(cold.share).toBeCloseTo(0.5)
    expect(cold.leftMs / out.leftMs).toBeCloseTo(fridgeDays / roomDays, 3)
    expect(freshness(newStack('potato', NOW), NOW, true)).toMatchObject({ share: 1, isCold: false })
    expect(freshness(eggs, eggs.until! + 1, false)).toMatchObject({ leftMs: 0, share: 0 })
    expect(freshness(newStack('knife', NOW), NOW, false)).toBeNull()
  })
})

describe('the stores', () => {
  test('take a whole stack and give it back, kept with their owner', () => {
    const { w, p, ask, slots } = make()
    expect(slots('cupboard')).toEqual(Array(STORES.cupboard).fill(null))
    p.pack[3] = newStack('water', NOW, 4)
    expect(slots('cupboard', { put: 3 })[0]).toMatchObject({ kind: 'water', n: 4 })
    expect(p.pack[3]).toBeNull()
    const again = make(HOME, structuredClone(w.playerKept(p)))
    expect(again.p.inside?.place).toBe(HOME)
    expect(again.slots('cupboard', { take: 0 })[0]).toBeNull()
    expect(again.p.pack[0]).toMatchObject({ kind: 'water', n: 4 })
    expect(ask('fridge').shows).toEqual({ slots: Array(STORES.fridge).fill(null) })
  })
  test('one from before all this has empty ones, and all their stamina', () => {
    const { store: _s, ...old } = structuredClone(make().w.leave('a')!)
    const { p, slots } = make(HOME, { ...old, stamina: { left: 40, isTired: false } as never })
    expect(slots('fridge')).toHaveLength(STORES.fridge)
    expect(p.stamina).toEqual(rested())
  })
  test('hold food alone, the wardrobe clothes alone', () => {
    const { p, ask } = make()
    p.pack[0] = newStack('knife', NOW)
    p.pack[1] = newStack('apple', NOW)
    p.pack[2] = newStack('cap', NOW)
    expect(ask('cupboard', { put: 0 }).no).toEqual(['橱柜仅可存放食物'])
    expect(ask('fridge', { put: 2 }).no).toEqual(['冰箱仅可存放食物'])
    expect(ask('dress', { put: 1 }).no).toEqual(['衣柜仅可存放衣物'])
    expect(p.pack.slice(0, 3).map((s) => s?.kind)).toEqual(['knife', 'apple', 'cap'])
    ask('dress', { put: 2 })
    expect(p.store!.dress[0]).toMatchObject({ kind: 'cap', n: 1 })
  })
  test('take as much as fits, and nothing is lost or doubled', () => {
    const { p, ask } = make()
    const most = stackOf('water')
    p.store!.cupboard = p.store!.cupboard.map((_, i) => newStack('water', NOW, i ? most : most - 2))
    p.pack[0] = newStack('water', NOW, most)
    const all = count(p)
    expect(ask('cupboard', { put: 0 }).no).toEqual([])
    expect(p.pack[0]?.n).toBe(most - 2)
    expect(ask('cupboard', { put: 0 }).no).toEqual(['橱柜已满'])
    p.pack.fill(newStack('bat', NOW), 1)
    expect(ask('cupboard', { take: 5 }).no).toEqual([])
    expect(ask('cupboard', { take: 5 }).no).toEqual(['背包已满'])
    expect(count(p).water).toBe(all.water)
  })
  test('take and give into the empty place asked for, and move their own', () => {
    const { p, ask, slots } = make()
    p.pack.fill(null)
    p.pack[3] = newStack('water', NOW, 4)
    expect(slots('cupboard', { put: 3, to: 5 })[5]).toMatchObject({ kind: 'water', n: 4 })
    expect(slots('cupboard', { move: 5, to: 2 })[2]).toMatchObject({ kind: 'water', n: 4 })
    ask('cupboard', { take: 2, to: 11 })
    expect(p.pack[11]).toMatchObject({ kind: 'water', n: 4 })
    // Among other things, to the first empty place; nowhere, never lost.
    p.pack[4] = newStack('bat', NOW)
    ask('cupboard', { put: 11, to: 99 })
    ask('cupboard', { move: 0, to: 99 })
    ask('cupboard', { take: 0, to: 4 })
    expect(p.pack[4]?.kind).toBe('bat')
    expect(p.pack[0]).toMatchObject({ kind: 'water', n: 4 })
  })
  test('hear nothing that is not a place with something in it', () => {
    const { p, ask } = make()
    p.pack[0] = newStack('apple', NOW, 2)
    const was = structuredClone([p.pack, p.store])
    for (const bad of [-1, 99, 0.5, '0', null, 3, [0], {}, 'length', NaN]) for (const what of ['cupboard', 'fridge']) for (const way of ['put', 'take']) expect(ask(what, { [way]: bad }).no).toEqual([])
    ask('fridge', { take: 0 })
    expect([p.pack, p.store]).toEqual(was)
  })
  test('the fridge keeps milk for days, and good milk is not put on spoiled', () => {
    const { p, ask, pass } = make()
    p.pack[0] = newStack('milk', NOW, 2)
    ask('fridge', { put: 0 })
    pass(3 * DAY_MS)
    const [cold] = p.store!.fridge
    expect(isSpoiled(cold!, NOW + 3 * DAY_MS)).toBe(false)
    p.pack[0] = newStack('milk', NOW, 1)
    ask('fridge', { take: 0 })
    expect(p.pack.slice(0, 2).map((s) => [s?.n, isSpoiled(s!, NOW + 3 * DAY_MS)])).toEqual([[1, true], [2, false]])
    expect(p.pack[1]!.until! - NOW - 3 * DAY_MS).toBeCloseTo((4 / 7) * 2 * HOUR_MS, -1)
  })
  test('a changing room keeps nothing', () => {
    const { p, ask } = make(FITTING)
    p.pack[0] = newStack('cap', NOW)
    expect(ask('dress', { put: 0 })).toMatchObject({ no: [], shows: { slots: [] } })
    expect(p.pack[0]?.kind).toBe('cap')
    expect(p.store!.dress.some(Boolean)).toBe(false)
  })
})

describe('the stove', () => {
  test('makes of each recipe more than its parts eaten one by one, and keeps for hours', () => {
    expect(new Set(RECIPES.map((r) => r.makes))).toEqual(new Set(Object.keys(DISHES)))
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length)
    for (const { makes, n, needs } of RECIPES) {
      const dish = gearOf(makes) as Food
      const parts = Object.entries(needs).map(([k, m]) => [gearOf(k as GearKind) as Food, m] as const)
      for (const what of ['health', 'stamina'] as const) expect(dish[what] * n, `${makes} ${what}`).toBeGreaterThan(parts.reduce((v, [f, m]) => v + f[what] * m, 0) * 1.25)
      for (const [f] of parts) expect(dish.gives!.fed!, makes).toBeGreaterThan(f.gives?.fed ?? 0)
      expect(dish.gives).not.toHaveProperty('poison')
      expect(dish.kg * n, makes).toBeLessThanOrEqual(parts.reduce((v, [f, m]) => v + f.kg * m, 0) + 0.05)
      expect(dish.roomDays * 24).toBeCloseTo(2)
      expect(n).toBeLessThanOrEqual(stackOf(makes))
    }
  })
  test('takes from the pack and both stores, soonest to spoil first, nothing spoiled', () => {
    const { p, ask } = make()
    p.pack[0] = newStack('rice', NOW, 2)
    p.pack[1] = { ...newStack('onion', NOW), until: NOW - 1 }
    p.store!.cupboard[4] = newStack('onion', NOW, 1)
    p.store!.fridge[2] = { ...newStack('eggs', NOW, 5), until: NOW + 9 * DAY_MS }
    p.pack[2] = { ...newStack('eggs', NOW, 1), until: NOW + HOUR_MS }
    expect((ask('cook').shows as CookShows).has).toEqual({ rice: 2, onion: 1, eggs: 6 })
    const { shows, no, stamina } = ask('cook', { make: 'friedRice' })
    expect(no).toEqual([])
    expect(shows).toMatchObject({ has: { rice: 1, eggs: 4 }, made: 'friedRice', q: p.pack[2]?.q ?? 0 })
    expect(stamina).toMatchObject({ left: p.stamina.left })
    expect(p.stamina.left).toBeLessThan(STAMINA_MAX)
    expect(count(p)).toEqual({ rice: 1, onion: 1, eggs: 4, friedRice: 2 })
    expect([p.pack[2]?.kind, p.store!.cupboard[4], p.store!.fridge[2]?.n]).toEqual(['friedRice', null, 4])
    expect(p.pack[2]?.until).toBe(NOW + 2 * HOUR_MS)
  })
  test('takes nothing where something is wanting, or there is no room', () => {
    const { p, ask } = make()
    p.store!.fridge[0] = newStack('eggs', NOW, 2)
    const was = structuredClone([p.pack, p.store, p.stamina])
    for (const made of ['steak', 'nothing', 7, null, { id: 'pizza' }]) expect(ask('cook', { make: made })).toMatchObject({ no: [], shows: { has: { eggs: 2 } } })
    expect(ask('cook', { make: 'scrambledEggs' }).no).toEqual(['食材不足'])
    expect([p.pack, p.store, p.stamina]).toEqual(was)
    p.store!.fridge[0]!.n = 3
    p.pack.fill(newStack('bat', NOW))
    expect(ask('cook', { make: 'scrambledEggs' }).no).toEqual(['背包已满'])
    expect(p.store!.fridge[0]!.n).toBe(3)
    // (The place of what goes in the pan is room enough.)
    p.pack[5] = newStack('eggs', NOW - HOUR_MS, 3)
    expect(ask('cook', { make: 'scrambledEggs' }).no).toEqual([])
    expect(p.pack[5]?.kind).toBe('scrambledEggs')
  })
  test('each dish has a model, no larger than what else is carried', () => {
    for (const kind of Object.keys(DISHES) as GearKind[]) {
      const g = gearModel(kind)
      g.computeBoundingBox()
      const { min, max } = g.boundingBox!
      expect(min.y, kind).toBeGreaterThan(-0.01)
      expect(Math.max(max.x - min.x, max.y - min.y, max.z - min.z), kind).toBeLessThan(0.6)
    }
  })
})

describe('the bed', () => {
  /** Someone tired who has just lain down, and `s` seconds of the world gone by. */
  function lie(left: number, most: number) {
    const made = make()
    Object.assign(made.p, { stamina: { ...rested(), left, most, isTired: left < 10 }, health: 50 })
    const { told, no } = made.ask('sleep')
    expect([told.filter((m) => m.t === 'rests').length, no]).toEqual([1, []])
    const on = (s: number) => {
      const seen = []
      for (let i = 0; i < s * 10; i++) made.w.tick(0.1), seen.push(...made.w.drain().each.map((e) => e.msg))
      return seen.filter((m) => m.t === 'gotUp')
    }
    return { ...made, on }
  }
  test('gives back stamina and all there can be of it little by little, the longer the more is worn, and cures nothing', () => {
    const { p, on, ask } = lie(0, STAMINA.mostMin)
    p.effects = { infection: null }
    expect(p.stamina).toMatchObject({ left: 0, most: STAMINA.mostMin })
    expect(on(SLEEP.dozeS - 0.2)).toEqual([])
    expect(p.stamina).toMatchObject({ left: 0, most: STAMINA.mostMin })
    expect(on((SLEEP.sleepS - SLEEP.dozeS) / 2)).toEqual([])
    expect(p.stamina.most).toBeGreaterThan(50)
    expect(p.stamina.most).toBeLessThan(65)
    expect(on((SLEEP.sleepS - SLEEP.dozeS) / 2 + 0.5)).toEqual([{ t: 'gotUp', isRested: true }])
    expect(p.stamina).toMatchObject({ left: STAMINA_MAX, most: STAMINA_MAX, isTired: false })
    expect(p.effects).toEqual({ infection: null })
    // (Rested as they lie down, they sleep on till they get up.)
    expect(ask('sleep').told.filter((m) => m.t === 'rests').length).toBe(1)
    expect(on(SLEEP.sleepS)).toEqual([])
    // (Little worn, it is soon over.)
    expect(lie(85, 90).on(SLEEP.dozeS + 3)).toEqual([{ t: 'gotUp', isRested: true }])
  })
  test('gives back none of the health a wound keeps from them', () => {
    const { w, p, on } = lie(0, STAMINA.mostMin)
    // (A light fall breaks nothing; a hard one may.)
    const falls = (damage: number) => (w as unknown as { hurt: (p: Player, damage: number, cause: { what: string; by: null }) => void }).hurt(p, damage, { what: 'fall', by: null })
    falls(10)
    expect(p.effects).toEqual({})
    p.health = HEALTH_MAX
    falls(60)
    expect(p.effects).toEqual({ fracture: null })
    p.health = HEALTH_MAX
    on(SLEEP.sleepS + 5)
    expect(p.effects).toEqual({ fracture: null })
    expect(p.health).toBe(healthMost(p).value)
    expect(p.health).toBeLessThan(HEALTH_MAX)
  })
  test('is over with whatever they do, or a blow, and what came back stays', () => {
    for (const stir of [{ t: 'getUp' }, { t: 'swing', facing: 0 }, { t: 'hand', slot: 3 }] as const) {
      const { w, p, on } = lie(0, 20)
      on(10)
      const { most } = p.stamina
      expect(most).toBeGreaterThan(40)
      w.hear('a', stir)
      expect(w.drain().each.filter((e) => e.msg.t === 'gotUp').map((e) => e.msg)).toEqual([{ t: 'gotUp', isRested: false }])
      on(5)
      expect(Math.abs(p.stamina.most - most)).toBeLessThan(1)
    }
    const { w, p, on } = lie(0, 20)
    const me = { t: 'me', x: p.x, y: p.y, z: p.z, facing: 1 } as const
    w.hear('a', { ...me, isMoving: false })
    expect(w.drain().each.filter((e) => e.msg.t === 'gotUp')).toEqual([])
    w.hear('a', { ...me, isMoving: true })
    expect(w.drain().each.filter((e) => e.msg.t === 'gotUp').length).toBe(1)
    expect(on(3)).toEqual([])
    // (Bleeding, one sleeps on.)
    const struck = lie(0, 20)
    const hurt = (what: 'effect' | 'bomb') => (struck.w as unknown as { hurt: (p: Player, damage: number, cause: { what: string; by: null }) => void }).hurt(struck.p, 5, { what, by: null })
    hurt('effect')
    expect(struck.on(1)).toEqual([])
    hurt('bomb')
    expect(struck.on(1)).toEqual([{ t: 'gotUp', isRested: false }])
  })
  test('a seat gives back far less than sleep, heals faster than standing, and keeps them while they eat', () => {
    const { w, p, ask } = make()
    const sit = () => Object.assign(p, { stamina: { ...rested(), left: 20, most: 20 }, health: 40 }) && ask('sit')
    const on = (s: number) => {
      for (let i = 0; i < s * 10; i++) w.tick(0.1)
      return w.drain().each.filter((e) => e.msg.t === 'gotUp').length
    }
    expect(sit().told.filter((m) => m.t === 'rests')).toEqual([{ t: 'rests', fixture: planOf(HOME).fixtures.find((f) => f.does === 'sit')!.id, how: 'sit' }])
    expect(on(10)).toBe(0)
    const seated = { most: p.stamina.most, health: p.health }
    expect(seated.most).toBeCloseTo(30, 0)
    p.pack[0] = newStack('apple', NOW)
    p.stamina.left = 0
    w.hear('a', { t: 'use', slot: 0 })
    expect(on(6)).toBe(0)
    expect(p.pack[0]).toBeNull()
    w.hear('a', { t: 'getUp' })
    expect(w.drain().each.filter((e) => e.msg.t === 'gotUp').map((e) => e.msg)).toEqual([{ t: 'gotUp', isRested: false }])
    Object.assign(p, { stamina: { ...rested(), left: 20, most: 20 }, health: 40, effects: {}, spans: {} })
    on(10)
    expect(p.stamina.most).toBeCloseTo(20)
    expect(p.health - 40).toBeLessThan((seated.health - 40) * 0.7)
    // (Rested, one may sit there all the same.)
    p.stamina = rested()
    expect(ask('sit').told.filter((m) => m.t === 'rests').length).toBe(1)
  })
  test('there is a place to sit or lie in each thing one may, and a way to it', () => {
    const plan = planOf(HOME)
    for (const f of plan.fixtures.filter((g) => g.does === 'sit' || g.does === 'sleep')) {
      expect(spotsOf(f, { x: 0, z: 0 }).length, f.id).toBeGreaterThan(0)
      for (const s of spotsOf(f, { x: 0, z: 0 })) expect(s.x > f.x && s.x < f.x + f.w && s.z > f.z && s.z < f.z + f.d, f.id).toBe(true)
      const o = originOf(0)
      expect(wayToThing(plan, 0, { x: o.x + 3.5, z: o.z + 7.5 }, f), f.id).not.toBeNull()
    }
  })
  test('no one sleeps while they are away', () => {
    const { w, p, on } = lie(0, 20)
    on(8)
    const { most } = p.stamina
    const kept = w.leave('a')!
    expect(kept.stamina.most).toBe(most)
    for (let i = 0; i < 300; i++) w.tick(0.1)
    const again = w.join('a', 'a', kept)
    for (let i = 0; i < 100; i++) w.tick(0.1)
    expect(again.stamina.most).toBeLessThanOrEqual(most)
  })
})

describe('stamina worn down', () => {
  /** Minutes of a player out for loot: in each, so long running, walking, and standing to pick up; and so many swings at the end of the run. */
  function live(minutes: number, runS: number, walkS: number, swings: number, weapon: 'knife' | 'bat', seen: (s: ReturnType<typeof rested>, minute: number) => void, kg = 5, full = STAMINA_MAX) {
    const { value } = stepEffort({ pack: [], kg, effects: {} })
    const s = rested(full)
    for (let i = 0; i < minutes * 600; i++) {
      const at = (i % 600) / 10
      let gait: Gait = at < runS ? 'run' : at < runS + walkS ? 'walk' : 'stand'
      if (gait === 'run' && !canRun(s)) gait = 'walk'
      spend(s, gait, 0.1, 1, value)
      if (i % 600 >= runS * 10 - swings * 8 && i % 600 < runS * 10 && i % 8 === 0) strain(s, swingCost(GEAR[weapon]))
      seen(s, i / 600)
    }
  }
  /** When one is worn out (minutes). */
  const wornOut = (...[runS, walkS, swings, weapon, kg, full = STAMINA_MAX]: [number, number, number, 'knife' | 'bat', number?, number?]) => {
    const least = mostMinOf({ full })
    let at = 0
    live(90, runS, walkS, swings, weapon, (s, minute) => {
      if (!at && s.most < least * 1.05) at = minute
      expect(s.left).toBeLessThanOrEqual(s.most)
      expect(s.most).toBeGreaterThanOrEqual(least)
    }, kg, full)
    return at
  }
  test.each(['knife', 'bat'] as const)('running, fighting with a %s and picking up, one is worn out in about half an hour', (weapon) => {
    expect(wornOut(45, 5, 10, weapon)).toBeGreaterThan(25)
    expect(wornOut(45, 5, 10, weapon)).toBeLessThan(35)
  })
  test('with nothing on one it lasts a little longer, and with a heavy load not much less', () => {
    const [light, laden] = [0, 20].map((kg) => wornOut(45, 5, 10, 'knife', kg))
    expect(light).toBeGreaterThan(laden)
    expect(light).toBeLessThan(35)
    expect(laden).toBeGreaterThan(25)
  })
  test('one of the last level, who has more of it, is worn out no later than one of the first', () => {
    const { value } = staminaMost({ xp: xpMost() })
    expect(value).toBeGreaterThan(STAMINA_MAX * 1.2)
    const [first, last] = [STAMINA_MAX, value].map((full) => wornOut(45, 5, 10, 'knife', 5, full))
    expect(Math.abs(last - first)).toBeLessThan(2)
  })
  test('there is more of it to a new level, worn as far as it was', () => {
    const s = { left: 30, most: 60, full: 100, isTired: false }
    expect(growTo(s, 150)).toBe(true)
    expect(s).toEqual({ left: 45, most: 90, full: 150, isTired: false })
    expect(growTo(s, 150)).toBe(false)
  })
  test('a minute of it, never standing still, takes only a little', () => {
    let last = rested()
    live(1, 60, 0, 12, 'knife', (s) => (last = s))
    expect(last.most).toBeGreaterThan(97.5)
    expect(last.left).toBeGreaterThan(79)
  })
  test('worn under the numbers there were before, one begins rested; under these, as one was', () => {
    expect(resumed({ left: 30, most: 40, isTired: false })).toEqual(rested())
    expect(resumed()).toEqual(rested())
    expect(resumed({ ...rested(), left: 30, most: 40 })).toMatchObject({ left: 30, most: 40 })
  })
  test('worn all the way, one still has a few steps’ run after a rest', () => {
    const s = { left: 0, most: STAMINA.mostMin, full: STAMINA_MAX, isTired: true }
    for (let i = 0; i < 80; i++) spend(s, 'stand', 0.1)
    expect(canRun(s)).toBe(true)
    expect(s.left).toBeGreaterThan(10)
  })
  test('food may be had with nothing lacking, and gives back no more than there can be', () => {
    const s = { left: 10, most: 40, full: STAMINA_MAX, isTired: true }
    addStamina(s, 90)
    expect(s).toEqual({ left: 40, most: 40, full: STAMINA_MAX, isTired: false })
    const { w, p } = make()
    p.stamina = { left: 40, most: 40, full: STAMINA_MAX, isTired: false }
    p.pack[0] = newStack('chips', NOW)
    w.time += 5
    w.hear('a', { t: 'use', slot: 0 })
    expect(w.drain().each.some((e) => e.msg.t === 'no')).toBe(false)
    for (let i = 0; i < 60; i++) w.tick(0.1)
    expect(p.pack[0]).toBeNull()
    expect(p.stamina.left).toBeLessThanOrEqual(p.stamina.most)
    expect(p.stamina.most).toBeCloseTo(40)
  })
  test('at home it comes back faster, and walking costs a little', () => {
    const { w, p } = make()
    const from = (o: Partial<typeof p>) => {
      Object.assign(p, { stamina: { left: 20, most: 80, full: STAMINA_MAX, isTired: false }, ...o })
      for (let i = 0; i < 20; i++) (p.heardAt = w.time), w.tick(0.1)
      return p.stamina.left - 20
    }
    const home = from({ isMoving: false })
    expect(from({ isMoving: true })).toBeLessThan(0)
    expect(from({ isMoving: true })).toBeGreaterThan(-0.5)
    p.inside = null
    expect(home).toBeCloseTo(from({ isMoving: false }) * planOf(HOME).rests!)
  })
  test('one who falls is up again with all of it, and what they kept is still there', () => {
    const { w, p } = make()
    p.store!.cupboard[0] = newStack('water', NOW)
    Object.assign(p, { stamina: { left: 1, most: 20, isTired: true }, effects: { bleeding: 60 }, health: 0.01 })
    w.tick(0.1)
    w.hear('a', { t: 'rise' })
    expect(p.stamina).toEqual(rested())
    expect((w.save() as Kept)['player:a']).toMatchObject({ store: { cupboard: { 0: { kind: 'water' } } } })
  })
})

describe('the lift down from a home', () => {
  /** Someone (a), gone out of their home by its door, and another who stands by it. */
  const down = () => {
    const { w, p } = make()
    const b = Object.assign(w.join('b', 'b'), { x: X + 1, z: Z })
    b.y = w.grid.floorUnder(b.x, b.z, 40)
    const entry = entryOf(planOf(HOME), p.inside!.slot)
    Object.assign(p, { x: entry.x, y: entry.y, z: entry.z })
    w.drain()
    w.hear('a', { t: 'leave' })
    through(w, p)
    expect(p.inside).toBe(null)
    return { w, p, b }
  }
  const seen = (w: World) => w.drain().all.players.map(([id]) => id)
  test('while they ride it no one sees or hurts them, nor do they do anything', () => {
    const { w, p } = down()
    const { health, x } = p
    expect(seen(w)).not.toContain('a')
    w.blast(p.x, p.y, p.z + 1, 3, null, { what: 'bomb', by: null })
    w.hear('a', { t: 'swing', facing: 0 })
    for (let i = 0; i < 60; i++) w.tick(0.05)
    expect(p).toMatchObject({ health, x, swungAt: -99 })
    expect(seen(w)).not.toContain('a')
  })
  test('out of it they are seen, and let be a while', () => {
    const { w, p } = down()
    w.drain()
    w.hear('a', { t: 'here' })
    expect(seen(w)).toContain('a')
    expect(p.sparedUntil).toBeGreaterThan(w.time)
    expect(p.rideUntil).toBe(0)
  })
  test('one whose page never says so is out of it by itself', () => {
    const { w } = down()
    for (let i = 0; i < 20 * 13; i++) w.tick(0.05)
    expect(seen(w)).toContain('a')
  })
})
