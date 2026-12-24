import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { DISHES } from '@/weat/dishes'
import { doorsOf, outOf } from '@/weat/doors'
import { type Said, textOf } from '@/i18n'
import type { Say } from '@/i18n/keys'
import type { Player } from '@/weat/game'
import { DAY_MS, GEAR_KINDS, gearOf, HAND_SLOTS, isGear, newStack, PACK_SLOTS, stackOf } from '@/weat/gear'
import { QUALITIES } from '@/weat/quality'
import { Grid } from '@/weat/grid'
import { bareLand, LAND_URL, readLand } from '@/weat/land'
import type { ActHost } from '@/weat/roomActs'
import { fixtureNear, originOf, partsOf, USE_R } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { SHOP_PLACES, SHOP_ROOMS, shelfIn } from '@/weat/rooms/shops'
import { shopAct } from '@/weat/shopActs'
import { boxOf, broughtTo, BUY_MAX, cashLeft, goodsOf, leftAt, nextTruckAt, offerFor, priceAt, qualityOf, type SaleAsk, shelfOf, SHOPS, soldNow, TRUCK_EVERY_MS, truckOf, type ShopAsk, type ShopShows } from '@/weat/shops'

const NOW = Date.UTC(2026, 11, 22, 20)
const AID = SHOPS[0]
/** Someone at a shelf of a shop, and all that is told them. */
function at(shop = AID, now = NOW, state: Record<string, unknown> = {}) {
  const p = { coins: 0, pack: Array.from({ length: PACK_SLOTS }, () => null) } as unknown as Player
  const no: string[] = []
  const shown: ShopShows[] = []
  let kept = 0
  const host = { now, place: PLACES.find((q) => q.id === shop.id)!, state, no: (...of: Parameters<Say>) => no.push(textOf(of as Said)), show: (what: ShopShows) => shown.push(structuredClone(what)), stateNew: () => kept++, packNew: () => {}, ownNew: () => {}, earn: (n: number) => void (p.coins += n) } as unknown as ActHost
  return { p, no, shown, state, buy: (kind: unknown, n: unknown) => shopAct(p, { kind, n, q: isGear(kind) ? qualityOf(shop, kind, truckOf(now)) : 0 }, host), ask: (what: ShopAsk | SaleAsk) => shopAct(p, what, host), look: () => shopAct(p, {}, host), kept: () => kept }
}
/** Something there is enough of, that stacks. */
const good = goodsOf('relief').find((k) => broughtTo(AID, k, truckOf(NOW)) >= 5 && !qualityOf(AID, k, truckOf(NOW)) && stackOf(k) >= 5)!

/** The police's own, only found; and what comes of a weapon taken apart. */
const UNSOLD = ['stunBaton', 'ram', 'parts']

describe('what is on the shelves', () => {
  test('the army gives out all one lives on but what is cooked at home and nothing to fight with, each shop sells only its own', () => {
    expect(goodsOf('relief')).toEqual(GEAR_KINDS.filter((k) => !(k in DISHES) && ![...UNSOLD, 'stabVest'].includes(k) && !['gun', 'ammo', 'weapon'].includes(shelfOf(k))))
    expect(goodsOf('guns')).toEqual(expect.arrayContaining(GEAR_KINDS.filter((k) => ['gun', 'ammo'].includes(shelfOf(k)))))
    for (const { kind } of SHOPS) for (const k of goodsOf(kind)) expect(priceAt(kind, k), k).toBeGreaterThan(0)
    expect(goodsOf('guns')).toContain('stabVest')
    expect(goodsOf('station')).not.toContain('steak')
    expect(priceAt('station', 'water')).toBeGreaterThan(priceAt('relief', 'water'))
  })
  test('a truck brings the same to all who look, and another lot the next time', () => {
    const lots = [0, 1, 2, 3].map((i) => goodsOf('relief').map((k) => broughtTo(AID, k, truckOf(NOW) + i)).join())
    expect(new Set(lots).size).toBe(4)
    expect(goodsOf('relief').map((k) => broughtTo(AID, k, truckOf(NOW))).join()).toBe(lots[0])
  })
  test('some goods are lacking each time, never most', () => {
    for (let i = 0; i < 20; i++) {
      const none = goodsOf('relief').filter((k) => !broughtTo(AID, k, truckOf(NOW) + i)).length / goodsOf('relief').length
      expect(none).toBeGreaterThan(0)
      expect(none).toBeLessThan(0.5)
    }
  })
  test('what is sold is gone until the next truck', () => {
    const sold = { truck: truckOf(NOW), n: { [good]: 3 } }
    expect(leftAt(AID, good, soldNow(sold, NOW))).toBe(broughtTo(AID, good, sold.truck) - 3)
    expect(nextTruckAt(NOW) - NOW).toBeLessThanOrEqual(TRUCK_EVERY_MS)
    expect(soldNow(sold, nextTruckAt(NOW)).n).toEqual({})
  })
})

describe('buying', () => {
  test('takes the coins and the goods at once', () => {
    const { p, buy, shown, kept, state } = at()
    p.coins = priceAt('relief', good) * 3 + 1
    buy(good, 3)
    expect(p.coins).toBe(1)
    expect(p.pack[0]).toMatchObject({ kind: good, n: 3 })
    expect(shown.at(-1)).toMatchObject({ bought: { kind: good, n: 3 }, sold: { n: { [good]: 3 } } })
    expect(kept()).toBe(1)
    // The next one there finds so many fewer.
    const next = at(AID, NOW, structuredClone(state))
    next.look()
    expect(next.shown[0].sold.n[good]).toBe(3)
  })
  test('takes nothing where a coin, a place or a piece is wanting', () => {
    const { p, buy, no, state, kept } = at()
    const left = broughtTo(AID, good, truckOf(NOW))
    p.coins = priceAt('relief', good) * 2 - 1
    buy(good, 2)
    p.coins = 1e6
    buy(good, left + 1)
    p.pack = p.pack.map(() => newStack('bat', NOW))
    buy(good, 1)
    expect(no).toEqual(['金币不足', '库存不足', '背包空间不足'])
    expect([p.coins, state.sold, kept()]).toEqual([1e6, undefined, 0])
  })
  test('sells it as good as it was seen to be, and nothing else in its stead', () => {
    const fine = goodsOf('relief').find((k) => qualityOf(AID, k, truckOf(NOW)) && broughtTo(AID, k, truckOf(NOW)))!
    const q = qualityOf(AID, fine, truckOf(NOW))
    const { p, ask, no } = at()
    p.coins = priceAt('relief', fine, q)
    ask({ kind: fine, n: 1 })
    expect([no, p.coins]).toEqual([['商品已更新'], priceAt('relief', fine, q)])
    ask({ kind: fine, n: 1, q })
    expect([p.coins, p.pack[0]]).toEqual([0, newStack(fine, NOW, 1, q)])
  })
  test('rounds come by the box', () => {
    const guns = SHOPS.find((s) => s.kind === 'guns')!
    let now = NOW
    while (!broughtTo(guns, 'pistolRounds', truckOf(now))) now += TRUCK_EVERY_MS
    const { p, buy } = at(guns, now)
    p.coins = priceAt('guns', 'pistolRounds')
    buy('pistolRounds', 1)
    expect([p.coins, p.pack[HAND_SLOTS]?.n]).toEqual([0, boxOf('pistolRounds')])
  })
  test('hears nothing that is not a purchase', () => {
    const { p, buy, state } = at(SHOPS[1])
    p.coins = 1e6
    for (const [kind, n] of [['steak', 1], ['nothing', 1], [good, 0], [good, -4], [good, 1.5], [good, BUY_MAX + 1], [good, '2'], ['toString', 1]]) buy(kind, n)
    expect([p.coins, state.sold]).toEqual([1e6, undefined])
  })
})

describe('the shops inside', () => {
  test.each(Object.entries(SHOP_ROOMS))('%s: all stands within its walls, apart, and is come to from the door', (_, plan) => {
    const taken = new Map<string, string>()
    const fill = (id: string, a: { x: number; z: number; w: number; d: number }) => {
      for (let x = a.x; x < a.x + a.w; x++)
        for (let z = a.z; z < a.z + a.d; z++) {
          expect(x >= 0 && z >= 0 && x < plan.w && z < plan.d, `${id} at ${x},${z}`).toBe(true)
          expect(taken.get(`${x},${z}`), `${id} at ${x},${z}`).toBeUndefined()
          taken.set(`${x},${z}`, id)
        }
    }
    plan.walls.forEach((a, i) => fill(`wall${i}`, a))
    plan.fixtures.flatMap(partsOf).forEach((f) => fill(f.id, f))
    expect(new Set(plan.fixtures.map((f) => f.id)).size).toBe(plan.fixtures.length)
    const { side, at: from, w } = plan.door
    const start = { north: [from, 0], south: [from, plan.d - 1], west: [0, from], east: [plan.w - 1, from] }[side]
    for (let i = 0; i < w; i++) expect(taken.has(side === 'north' || side === 'south' ? `${from + i},${start[1]}` : `${start[0]},${from + i}`)).toBe(false)
    const seen = new Set([start.join()])
    for (const c of seen) {
      const [x, z] = c.split(',').map(Number)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + dx >= 0 && z + dz >= 0 && x + dx < plan.w && z + dz < plan.d && !taken.has(`${x + dx},${z + dz}`)) seen.add(`${x + dx},${z + dz}`)
    }
    for (const f of plan.fixtures.filter((g) => g.does).flatMap((g) => partsOf(g)[0])) {
      // (Before its front.)
      const [x, z] = { north: [f.x + f.w / 2, f.z - 0.5], south: [f.x + f.w / 2, f.z + f.d + 0.5], west: [f.x - 0.5, f.z + f.d / 2], east: [f.x + f.w + 0.5, f.z + f.d / 2] }[f.faces]
      expect(seen.has(`${Math.floor(x)},${Math.floor(z)}`), f.id).toBe(true)
      expect(0.5).toBeLessThan(USE_R)
    }
  })
  test('a shelf shows what stands on it, and the shop has some of that', () => {
    for (const { id, kind } of SHOPS) {
      const plan = planOf(id)
      for (const f of plan.fixtures.flatMap(partsOf).filter((g) => g.does === 'shop' && shelfIn(g.id))) expect(goodsOf(kind).some((k) => shelfOf(k) === shelfIn(f.id)), `${id} ${f.id}`).toBe(true)
    }
  })
  test('the gun shop’s counter is one thing, all along it, and opens at no shelf of its own', () => {
    const o = originOf(0)
    const near = Array.from({ length: 14 }, (_, i) => fixtureNear(SHOP_ROOMS.guns, 0, { x: o.x + 3.5 + i, z: o.z + 31.5, facing: Math.PI })?.id)
    expect(new Set(near)).toEqual(new Set(['counter']))
    expect(shelfIn('counter')).toBeNull()
  })
  test('each has a way in from the land, and room to stand before it', () => {
    const land = bareLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`)))))
    const grid = new Grid((c) => land.chunk(c))
    const doors = doorsOf(land, SHOP_PLACES)
    for (const { id, isShut } of SHOP_PLACES) if (!isShut) expect(doors.filter((d) => d.place === id).some((d) => outOf(grid, d)), id).toBe(true)
    for (const { id, isShut } of SHOP_PLACES) if (isShut) expect(doors.filter((d) => d.place === id), id).toEqual([])
    for (const d of doors) if (d.y < 0) expect(outOf(grid, d), d.place).not.toBeNull()
  })
})

describe('selling', () => {
  test('nothing brings in as much as it costs anywhere, however good it is', () => {
    const cheapest = (k: (typeof GEAR_KINDS)[number], q: (typeof QUALITIES)[number]) => Math.min(...SHOPS.filter((s) => goodsOf(s.kind).includes(k)).map((s) => priceAt(s.kind, k, q) / boxOf(k)))
    for (const { kind } of SHOPS)
      for (const k of GEAR_KINDS)
        for (const q of QUALITIES) expect(offerFor(kind, newStack(k, NOW, 10, q), 10, NOW), `${k} at ${kind}`).toBeLessThan(cheapest(k, q) * 10)
  })
  test('each shop takes what it sells, the army all that is worth anything; no one what everyone begins with', () => {
    const gives = (kind: (typeof SHOPS)[number]['kind'], k: (typeof GEAR_KINDS)[number]) => offerFor(kind, newStack(k, NOW, 5), 5, NOW)
    expect(gives('relief', 'bat')).toBeGreaterThan(0)
    expect(gives('relief', 'pistol')).toBeGreaterThan(0)
    expect(gives('guns', 'pistol')).toBeGreaterThan(gives('relief', 'pistol'))
    expect(gives('guns', 'water')).toBe(0)
    expect(gives('station', 'bat')).toBe(0)
    for (const { kind } of SHOPS) for (const k of ['knife', 'parts', ...Object.keys(DISHES)] as (typeof GEAR_KINDS)[number][]) expect(gives(kind, k), k).toBe(0)
  })
  test('what is worn, or old, brings in less, and what is spoiled nothing', () => {
    const bat = newStack('bat', NOW)
    expect(offerFor('guns', { ...bat, left: bat.left! / 2 }, 1, NOW)).toBeLessThan(offerFor('guns', bat, 1, NOW))
    const bread = newStack('bread', NOW, 10)
    const gear = gearOf('bread')
    const late = NOW + (gear.is === 'food' ? gear.roomDays : 0) * DAY_MS
    expect(offerFor('relief', bread, 10, late - 1000)).toBeLessThan(offerFor('relief', bread, 10, NOW))
    expect(offerFor('relief', bread, 10, late + 1000)).toBe(0)
  })
  test('is paid out of the coins the shop has till the next truck, for everyone', () => {
    const state = {}
    const a = at(AID, NOW, state)
    a.p.pack[3] = newStack('water', NOW, 10)
    const coins = offerFor('relief', a.p.pack[3]!, 4, NOW)
    a.ask({ sells: 3, kind: 'water', n: 4 })
    expect([a.p.coins, a.p.pack[3]!.n, a.shown.at(-1)!.isSale]).toEqual([coins, 6, true])
    const all = cashLeft(AID, soldNow(undefined, NOW))
    expect(cashLeft(AID, a.shown.at(-1)!.sold)).toBe(all - coins)
    // (One worth all its coins, to a shop that has paid some of them.)
    const b = at(AID, NOW, state)
    b.p.pack[0] = newStack('mp5', NOW)
    b.ask({ sells: 0, kind: 'mp5', n: 1 })
    expect([b.p.coins, b.no]).toEqual([0, ['商店金币不足']])
    expect(b.p.pack[0]).not.toBeNull()
    const c = at(AID, nextTruckAt(NOW), state)
    c.p.pack[0] = newStack('mp5', NOW)
    c.ask({ sells: 0, kind: 'mp5', n: 1 })
    expect(c.p.coins).toBe(all)
  })
  test('takes no more than there is, nor another thing than was seen', () => {
    const { p, ask } = at()
    p.pack[0] = newStack('water', NOW, 2)
    for (const what of [{ sells: 0, kind: 'water', n: 3 }, { sells: 0, kind: 'water', n: -1 }, { sells: 0, kind: 'water', n: 1.5 }, { sells: 0, kind: 'soda', n: 1 }, { sells: 5, kind: 'water', n: 1 }, { sells: 0.5, kind: 'water', n: 1 }] as SaleAsk[]) ask(what)
    expect([p.coins, p.pack[0]!.n]).toEqual([0, 2])
  })
  test('leaves the rounds of a gun with whoever sold it', () => {
    const { p, ask } = at(SHOPS.find((s) => s.kind === 'guns'))
    p.pack = p.pack.map(() => newStack('knife', NOW))
    p.pack[4] = { ...newStack('pistol', NOW), loaded: 9 }
    ask({ sells: 4, kind: 'pistol', n: 1 })
    expect(p.coins).toBeGreaterThan(0)
    expect(p.pack[4]).toMatchObject({ kind: 'pistolRounds', n: 9 })
  })
})
