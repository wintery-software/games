import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { withAidStation } from '@/weat/aidStation'
import { HEALTH_MAX } from '@/weat/day'
import { doorsOf, outOf } from '@/weat/doors'
import { effectOf, type Effects } from '@/weat/effectKinds'
import type { Player } from '@/weat/game'
import { GEAR, gearOf, isGear, newPack, newStack, PACK_SLOTS } from '@/weat/gear'
import { Grid } from '@/weat/grid'
import { bareLand, LAND_URL, readLand } from '@/weat/land'
import { BOXES, boxOf, lootOf, refillMs, type BoxKind } from '@/weat/loot'
import { beginSurgery, billsOf, endSurgery, treat } from '@/weat/medical'
import type { ActHost } from '@/weat/roomActs'
import { ROOM_ACTS } from '@/weat/roomActs'
import { entryOf, FLOOR_Y, fixtureNear, originOf, partsOf, ROOM_MAX, roomChunk, type RoomPlan } from '@/weat/rooms'
import { planOf } from '@/weat/rooms/all'
import { LANDMARKS } from '@/weat/landmarks'
import { SITE_ROOMS, SITES } from '@/weat/rooms/sites'
import type { SearchShown } from '@/weat/siteActs'
import './weatEconomy'

const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const NOW = Date.UTC(2026, 11, 23)

describe('the places left behind', () => {
  const land = withAidStation(bareLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))))))
  const grid = new Grid((c) => land.chunk(c))
  test.each(SITES.filter((s) => !s.isShut).map((s) => [s.id, s] as const))('%s has a way in from the street', (_, site) => {
    expect(planOf(site.id)).toBeDefined()
    const doors = doorsOf(land, [site])
    expect(doors.length).toBeGreaterThan(0)
    expect(doors.some((d) => outOf(grid, d))).toBe(true)
  })
  test('one that is no more has no name, no mark on the map and no way in', () => {
    const shut = SITES.filter((s) => s.isShut)
    expect(shut.map((s) => s.id)).toEqual(['german-auto', 'collision', 'lexus', 'masco', 'joseph-george', 'att', 'city-lights', 'dental', 'si-bone', 'airfield'])
    expect(doorsOf(land, shut)).toEqual([])
    for (const { id, name } of shut) expect([name, LANDMARKS.some((l) => l.id === id)]).toEqual([undefined, false])
  })
  test('the aid station is near where one comes into the world, and there is one of it', () => {
    const [door, ...more] = doorsOf(land, [SITES[0]])
    expect(more).toEqual([])
    expect(Math.hypot(door.x - land.birthplace.x, door.z - land.birthplace.z)).toBeLessThan(30)
  })
})

describe('their rooms', () => {
  /** The cells of a room one gets to from its door. */
  function reached(plan: RoomPlan) {
    const grid = new Grid((c) => roomChunk(plan, 0, c))
    const o = originOf(0)
    const from = entryOf(plan, 0)
    const met = new Set<string>()
    const next = [[Math.floor(from.x), Math.floor(from.z)]]
    while (next.length) {
      const [x, z] = next.pop()!
      const key = `${x},${z}`
      if (met.has(key) || x < o.x || z < o.z || x >= o.x + plan.w || z >= o.z + plan.d || grid.isBlocked(x + 0.2, FLOOR_Y, z + 0.2, x + 0.8, FLOOR_Y + 1.7, z + 0.8)) continue
      met.add(key)
      next.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1])
    }
    return [...met].map((k) => k.split(',').map(Number))
  }
  test.each(Object.entries(SITE_ROOMS))('%s: all there is to use is got to, and nothing stands in anything else', (_, plan) => {
    expect(Math.max(plan.w, plan.d)).toBeLessThanOrEqual(ROOM_MAX)
    const cells = reached(plan)
    const used = new Set(cells.map(([x, z]) => fixtureNear(plan, 0, { x: x + 0.5, z: z + 0.5 })?.id))
    for (const f of plan.fixtures) if (f.does) expect(used, f.id).toContain(f.id)
    expect(new Set(plan.fixtures.map((f) => f.id)).size).toBe(plan.fixtures.length)
    const taken = new Set<string>()
    for (const a of [...plan.walls, ...plan.fixtures.filter((f) => !f.isFlat).flatMap(partsOf)])
      for (let x = a.x; x < a.x + a.w; x++)
        for (let z = a.z; z < a.z + a.d; z++) {
          expect(x >= 0 && z >= 0 && x < plan.w && z < plan.d && !taken.has(`${x},${z}`), `${'id' in a ? a.id : 'wall'} at ${x},${z}`).toBe(true)
          taken.add(`${x},${z}`)
        }
  })
})

describe('searching', () => {
  const plan = SITE_ROOMS.police
  const make = (kind: BoxKind) => {
    const p = { pack: newPack(NOW), coins: 0, health: HEALTH_MAX, effects: {}, life: { coins: 0 }, x: 5, z: 5 } as unknown as Player
    const told: SearchShown[] = []
    const state: Record<string, unknown> = {}
    const host = { time: 100, now: NOW, rnd: seeded(), place: SITES[1], fixture: plan.fixtures.find((f) => f.kind === kind)!, state, packNew() {}, ownNew() {}, tellStamina() {}, no() {}, stateNew() {}, show: (what: SearchShown) => told.push(what) } as unknown as ActHost
    const act = (ask = {}) => (ROOM_ACTS.search(p, ask, host), told.at(-1)!)
    return { p, host, state, act }
  }
  test('it takes its time, and is empty after, until it fills again', () => {
    const { p, host, act } = make('equipment')
    expect(act()).toMatchObject({ is: 'begun', s: boxOf('equipment').s })
    expect(act({ isDone: true }).is).toBe('stopped')
    act()
    host.time += boxOf('equipment').s
    const found = act({ isDone: true })
    expect(found.is === 'found' && found.got.length).toBeTruthy()
    expect(p.pack.filter(Boolean).length).toBeGreaterThan(1)
    const { until } = act() as Extract<SearchShown, { is: 'empty' }>
    expect(found).toMatchObject({ isLeft: false, until })
    expect(until).toBeGreaterThanOrEqual(host.now + refillMs(() => 0))
    expect(act().is).toBe('empty')
    host.now += refillMs(() => 1)
    expect(act().is).toBe('begun')
  })
  test('a blow or a step away stops it', () => {
    for (const change of [{ health: 80 }, { x: 7 }]) {
      const { p, host, act } = make('locker')
      act()
      host.time += 20
      Object.assign(p, change)
      expect(act({ isDone: true }).is).toBe('stopped')
    }
  })
  test('what there is no room for stays in it', () => {
    const { p, host, act } = make('equipment')
    p.pack = Array.from({ length: PACK_SLOTS }, () => newStack('knife', NOW))
    act()
    host.time += 20
    expect(act({ isDone: true })).toMatchObject({ is: 'found', got: [], isLeft: true })
    p.pack = newPack(NOW)
    act()
    host.time += 20
    const again = act({ isDone: true })
    expect(again.is === 'found' && again.got.length).toBeTruthy()
  })
  test('each box holds only what there is, used but not broken', () => {
    const rnd = seeded(9)
    for (const kind of Object.keys(BOXES) as BoxKind[])
      for (let i = 0; i < 200; i++)
        for (const s of lootOf(kind, NOW, rnd)) {
          expect(isGear(s.kind) && s.n).toBeGreaterThan(0)
          if (s.left !== undefined) expect(s.left).toBeGreaterThan(0)
          if (s.until !== undefined) expect(s.until).toBeGreaterThan(NOW)
        }
  })
  test('an old gun is in some cars, never in a till or on a shelf, and always well worn', () => {
    const rnd = seeded(4)
    const guns = (kind: BoxKind) => Array.from({ length: 6000 }, () => lootOf(kind, NOW, rnd)).flat().filter((s) => (gearOf(s.kind) as { isOld?: boolean }).isOld)
    const found = guns('carTrunk')
    expect(new Set(found.map((s) => s.kind))).toEqual(new Set(['garand']))
    for (const s of found) expect(s.left! / newStack(s.kind, NOW, 1, s.q).left!, s.kind).toBeLessThan(0.66)
    // (A rare find.)
    expect(found.length / 6000).toBeLessThan(1 / 50)
    for (const kind of ['till', 'shelf', 'desk'] as const) expect(guns(kind)).toEqual([])
  })
})

describe('the aid station', () => {
  test('it ends what nothing else does, for coins', () => {
    const p = { effects: { nerveDamage: null, bleeding: 12, fed: 30 } as Effects, health: 60, coins: billsOf({ effects: { nerveDamage: null }, health: HEALTH_MAX })[0].coins + 10 }
    expect(Object.values(GEAR).some((g) => 'cures' in g && (g.cures as readonly string[])?.includes('nerveDamage'))).toBe(false)
    expect(effectOf('nerveDamage').isLasting).toBe(true)
    expect(billsOf(p).map((b) => b.what)).toEqual(['nerveDamage', 'bleeding', 'wounds'])
    // (That is surgery: paid for as it begins, and they are well once it is over.)
    expect(treat(p, 'nerveDamage')).toBe(false)
    expect(beginSurgery(p, 'nerveDamage', NOW)).toBeGreaterThan(0)
    expect(p.effects).toHaveProperty('nerveDamage')
    endSurgery(p)
    expect(p.effects).toEqual({ bleeding: 12, fed: 30 })
    expect(p.coins).toBe(10)
    expect(treat(p, 'wounds')).toBe(false)
    expect(treat(p, 'fed')).toBe(false)
    expect(treat(p, 'toString')).toBe(false)
    expect(p.health).toBe(60)
  })
})
