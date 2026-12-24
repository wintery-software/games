import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, test } from 'vitest'
import { DISHES } from '@/weat/dishes'
import { doorsOf, outOf } from '@/weat/doors'
import { type Said, textOf } from '@/i18n'
import type { Say } from '@/i18n/keys'
import type { Player } from '@/weat/game'
import { DAY_MS, GEAR_KINDS, gearOf, HAND_SLOTS, isGear, isSupply, newStack, PACK_SLOTS, stackOf } from '@/weat/gear'
import { priceRateOf } from '@/weat/priceRates'
import { QUALITIES } from '@/weat/quality'
import { Grid } from '@/weat/grid'
import { bareLand, LAND_URL, readLand } from '@/weat/land'
import type { ActHost } from '@/weat/roomActs'
import { fixtureNear, originOf, partsOf, USE_R } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { SHOP_PLACES, SHOP_ROOMS, shelfIn } from '@/weat/rooms/shops'
import { shopAct } from '@/weat/shopActs'
import { boxOf, broughtTo, BUY_MAX, goodsOf, leftAt, nextTruckAt, offerFor, priceAt, qualityOf, type SaleAsk, shelfOf, SHOPS, stockNow, TRUCK_EVERY_MS, truckOf, type ShopAsk, type ShopShows } from '@/weat/shops'
import { setEconomy } from '@/weat/economy'
import { ECONOMY } from './weatEconomy'

const NOW = Date.UTC(2026, 11, 22, 20)
const [AID, STATION, REEDS] = SHOPS
/** Someone at a shelf of a shop, and all that is told them. */
function at(shop = AID, now = NOW, state: Record<string, unknown> = {}) {
  const p = { coins: 0, pack: Array.from({ length: PACK_SLOTS }, () => null) } as unknown as Player
  const no: string[] = []
  const shown: ShopShows[] = []
  let kept = 0
  const host = { now, place: PLACES.find((q) => q.id === shop.id)!, state, no: (...of: Parameters<Say>) => no.push(textOf(of as Said)), show: (what: ShopShows) => shown.push(structuredClone(what)), stateNew: () => kept++, packNew: () => {}, ownNew: () => {}, earn: (n: number) => void (p.coins += n), spent: () => {} } as unknown as ActHost
  return { p, no, shown, state, buy: (kind: unknown, n: unknown) => shopAct(p, { kind, n, ...(isGear(kind) && { q: qualityOf(shop, kind, truckOf(now)), price: priceAt(shop, kind, qualityOf(shop, kind, truckOf(now))) }) }, host), ask: (what: ShopAsk | SaleAsk) => shopAct(p, what, host), look: () => shopAct(p, {}, host), kept: () => kept }
}
afterEach(() => setEconomy(ECONOMY))
/** Something there is enough of, that stacks. */
const good = goodsOf(AID).find((k) => broughtTo(AID, k, truckOf(NOW)) >= 5 && !qualityOf(AID, k, truckOf(NOW)) && stackOf(k) >= 5)!

/** The police's own, only found; what comes of a weapon taken apart; and what the alliance's engineers ask for. */
const UNSOLD = ['stunBaton', 'ram', 'parts', 'ballisticHelmet', 'plateCarrier', ...GEAR_KINDS.filter((k) => isSupply(gearOf(k)))]

describe('what is on the shelves', () => {
  test('the army gives out all one lives on but what is cooked at home and nothing to fight with, each shop sells only its own', () => {
    expect(goodsOf(AID)).toEqual(GEAR_KINDS.filter((k) => !(k in DISHES) && ![...UNSOLD, 'stabVest'].includes(k) && !['gun', 'ammo', 'weapon'].includes(shelfOf(k))))
    expect(goodsOf(REEDS)).toEqual(expect.arrayContaining(GEAR_KINDS.filter((k) => ['gun', 'ammo'].includes(shelfOf(k)))))
    for (const shop of SHOPS) for (const k of goodsOf(shop)) expect(priceAt(shop, k), k).toBeGreaterThan(0)
    expect(goodsOf(REEDS)).toContain('stabVest')
    expect(goodsOf(STATION)).not.toContain('steak')
    expect(priceAt(STATION, 'water')).toBeGreaterThan(priceAt(AID, 'water'))
  })
  test('a truck brings the same to all who look, and another lot the next time', () => {
    const lots = [0, 1, 2, 3].map((i) => goodsOf(AID).map((k) => broughtTo(AID, k, truckOf(NOW) + i)).join())
    expect(new Set(lots).size).toBe(4)
    expect(goodsOf(AID).map((k) => broughtTo(AID, k, truckOf(NOW))).join()).toBe(lots[0])
  })
  test('some goods are lacking each time, never most', () => {
    for (let i = 0; i < 20; i++) {
      const none = goodsOf(AID).filter((k) => !broughtTo(AID, k, truckOf(NOW) + i)).length / goodsOf(AID).length
      expect(none).toBeGreaterThan(0)
      expect(none).toBeLessThan(0.5)
    }
  })
  test('what is sold is gone until the next truck', () => {
    const stock = stockNow(AID, undefined, NOW)
    expect(leftAt(stock, good)).toBe(broughtTo(AID, good, truckOf(NOW)))
    stock.goods[good]!.n -= 3
    expect(leftAt(stockNow(AID, stock, NOW), good)).toBe(broughtTo(AID, good, truckOf(NOW)) - 3)
    expect(nextTruckAt(NOW) - NOW).toBeLessThanOrEqual(TRUCK_EVERY_MS)
    expect(leftAt(stockNow(AID, stock, nextTruckAt(NOW)), good)).toBe(broughtTo(AID, good, truckOf(NOW) + 1))
  })
  test('another price changes nothing of what is there already', () => {
    const { look, state, shown } = at()
    look()
    setEconomy({ ...ECONOMY, '': { ...ECONOMY[''], [good]: 9000 } })
    at(AID, NOW, state).look()
    expect(leftAt(state.stock as ShopShows['stock'], good)).toBe(leftAt(shown[0].stock, good))
  })
})

describe('buying', () => {
  test('takes the coins and the goods at once', () => {
    const { p, buy, shown, kept, state } = at()
    p.coins = priceAt(AID, good) * 3 + 1
    buy(good, 3)
    expect(p.coins).toBe(1)
    expect(p.pack[0]).toMatchObject({ kind: good, n: 3 })
    const left = broughtTo(AID, good, truckOf(NOW)) - 3
    expect(shown.at(-1)).toMatchObject({ bought: { kind: good, n: 3 }, stock: { goods: { [good]: { n: left } } } })
    expect(kept()).toBe(2)
    // The next one there finds so many fewer.
    const next = at(AID, NOW, structuredClone(state))
    next.look()
    expect(leftAt(next.shown[0].stock, good)).toBe(left)
  })
  test('takes nothing where a coin, a place or a piece is wanting', () => {
    const { p, buy, no, state, kept } = at()
    const stock = stockNow(AID, undefined, NOW)
    const left = broughtTo(AID, good, truckOf(NOW))
    p.coins = priceAt(AID, good) * 2 - 1
    buy(good, 2)
    p.coins = 1e6
    buy(good, left + 1)
    p.pack = p.pack.map(() => newStack('bat', NOW))
    buy(good, 1)
    expect(no).toEqual(['金币不足', '库存不足', '背包空间不足'])
    expect([p.coins, state.stock, kept()]).toEqual([1e6, stock, 1])
  })
  test('sells it as good as it was seen to be, and nothing else in its stead', () => {
    const fine = goodsOf(AID).find((k) => qualityOf(AID, k, truckOf(NOW)) && broughtTo(AID, k, truckOf(NOW)))!
    const q = qualityOf(AID, fine, truckOf(NOW))
    const { p, ask, no } = at()
    p.coins = priceAt(AID, fine, q)
    ask({ kind: fine, n: 1, price: p.coins })
    expect([no, p.coins]).toEqual([['商品已更新'], priceAt(AID, fine, q)])
    ask({ kind: fine, n: 1, q, price: p.coins })
    expect([p.coins, p.pack[0]]).toEqual([0, newStack(fine, NOW, 1, q)])
  })
  test('sells it at the price it was seen at, and at no other', () => {
    const { p, ask, no } = at()
    p.coins = 1e6
    const price = priceAt(AID, good)
    setEconomy({ ...ECONOMY, '': { ...ECONOMY[''], [good]: ECONOMY[''][good] * 2 } })
    ask({ kind: good, n: 1, price })
    expect([no, p.coins]).toEqual([['价格已更新'], 1e6])
    ask({ kind: good, n: 1, price: price * 2 })
    expect(p.coins).toBe(1e6 - price * 2)
  })
  test('what has no price is not sold; a shop’s own goes before the one everywhere', () => {
    const { [good]: price, ...others } = ECONOMY['']
    setEconomy({ ...ECONOMY, '': others })
    expect(goodsOf(AID)).not.toContain(good)
    const { p, ask } = at()
    p.coins = 1e6
    ask({ kind: good, n: 1, price: 0 })
    expect(p.coins).toBe(1e6)
    setEconomy({ ...ECONOMY, 'costco-gas': { ...ECONOMY['costco-gas'], water: 99 } })
    expect([priceAt(STATION, 'water'), priceAt(AID, 'water'), price > 0]).toEqual([99 * priceRateOf('water'), ECONOMY[''].water * priceRateOf('water'), true])
  })
  test('rounds come by the box', () => {
    let now = NOW
    while (!broughtTo(REEDS, 'pistolRounds', truckOf(now))) now += TRUCK_EVERY_MS
    const { p, buy } = at(REEDS, now)
    p.coins = priceAt(REEDS, 'pistolRounds')
    buy('pistolRounds', 1)
    expect([p.coins, p.pack[HAND_SLOTS]?.n]).toEqual([0, boxOf('pistolRounds')])
  })
  test('hears nothing that is not a purchase', () => {
    const { p, buy, state } = at(STATION)
    const stock = stockNow(STATION, undefined, NOW)
    p.coins = 1e6
    for (const [kind, n] of [['steak', 1], ['nothing', 1], [good, 0], [good, -4], [good, 1.5], [good, BUY_MAX + 1], [good, '2'], ['toString', 1]]) buy(kind, n)
    expect([p.coins, state.stock ?? stock]).toEqual([1e6, stock])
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
    plan.fixtures.filter((f) => !f.isAround).flatMap(partsOf).forEach((f) => fill(f.id, f))
    // (What is shut round others is the rest of its own cells, too.)
    for (const f of plan.fixtures.filter((g) => g.isAround)) for (let x = f.x; x < f.x + f.w; x++) for (let z = f.z; z < f.z + f.d; z++) taken.set(`${x},${z}`, taken.get(`${x},${z}`) ?? f.id)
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
    for (const shop of SHOPS) {
      const { id } = shop
      const plan = planOf(id)
      for (const f of plan.fixtures.flatMap(partsOf).filter((g) => g.does === 'shop' && shelfIn(g.id))) expect(goodsOf(shop).some((k) => shelfOf(k) === shelfIn(f.id)), `${id} ${f.id}`).toBe(true)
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
    const least = (k: (typeof GEAR_KINDS)[number], q: (typeof QUALITIES)[number]) => Math.min(...SHOPS.filter((s) => goodsOf(s).includes(k)).map((s) => priceAt(s, k, q) / boxOf(k)))
    for (const shop of SHOPS)
      for (const k of GEAR_KINDS)
        for (const q of QUALITIES) expect(offerFor(shop, newStack(k, NOW, 10, q), 10, NOW), `${k} at ${shop.id}`).toBeLessThan(least(k, q) * 10)
    // (Nor with prices that would have it so.)
    setEconomy({ ...ECONOMY, aid: { ...ECONOMY.aid, water: 1, 'shop/buyRate': 1, 'shop/cash': 1000 } })
    expect(offerFor(AID, newStack('water', NOW, 10), 10, NOW)).toBe(10 * priceRateOf('water'))
  })
  test('each shop takes what it sells, the army all that is worth anything; no one what everyone begins with', () => {
    const gives = (shop: (typeof SHOPS)[number], k: (typeof GEAR_KINDS)[number]) => offerFor(shop, newStack(k, NOW, 5), 5, NOW)
    expect(gives(AID, 'bat')).toBeGreaterThan(0)
    expect(gives(AID, 'pistol')).toBeGreaterThan(0)
    expect(gives(REEDS, 'pistol')).toBeGreaterThan(gives(AID, 'pistol'))
    expect(gives(REEDS, 'water')).toBe(0)
    expect(gives(STATION, 'bat')).toBe(0)
    for (const shop of SHOPS) for (const k of ['knife', 'parts', ...Object.keys(DISHES)] as (typeof GEAR_KINDS)[number][]) expect(gives(shop, k), k).toBe(0)
  })
  test('what is worn, or old, brings in less, and what is spoiled nothing', () => {
    const bat = newStack('bat', NOW)
    expect(offerFor(REEDS, { ...bat, left: bat.left! / 2 }, 1, NOW)).toBeLessThan(offerFor(REEDS, bat, 1, NOW))
    const bread = newStack('bread', NOW, 10)
    const gear = gearOf('bread')
    const late = NOW + (gear.is === 'food' ? gear.roomDays : 0) * DAY_MS
    expect(offerFor(AID, bread, 10, late - 1000)).toBeLessThan(offerFor(AID, bread, 10, NOW))
    expect(offerFor(AID, bread, 10, late + 1000)).toBe(0)
  })
  test('is paid out of the coins the shop has till the next truck, for everyone', () => {
    const state = {}
    const a = at(AID, NOW, state)
    a.p.pack[3] = newStack('water', NOW, 10)
    const coins = offerFor(AID, a.p.pack[3]!, 4, NOW)
    a.ask({ sells: 3, kind: 'water', n: 4 })
    expect([a.p.coins, a.p.pack[3]!.n, a.shown.at(-1)!.isSale]).toEqual([coins, 6, true])
    const all = stockNow(AID, undefined, NOW).cash
    expect(a.shown.at(-1)!.stock.cash).toBe(all - coins)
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
    const { p, ask } = at(REEDS)
    p.pack = p.pack.map(() => newStack('knife', NOW))
    p.pack[4] = { ...newStack('pistol', NOW), loaded: 9 }
    ask({ sells: 4, kind: 'pistol', n: 1 })
    expect(p.coins).toBeGreaterThan(0)
    expect(p.pack[4]).toMatchObject({ kind: 'pistolRounds', n: 9 })
  })
})
