import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { afterEach, beforeAll, describe, expect, test } from 'vitest'

import type { Door } from '@/weat/doors'
import { type Economy, setEconomy } from '@/weat/economy'
import { World } from '@/weat/game'
import { ALL_DAY, hoursFrom, hoursNumber, isHoursNumber, isOpenAt, nextOpenAt, openHoursAt, piecesOf } from '@/weat/hours'
import { originOf } from '@/weat/rooms'
import { planOf } from '@/weat/rooms/all'
import { Sandbox } from '@/weat/sandbox'
import { booked, BOOKS_KEPT_DAYS } from '@/weat/shopBooks'
import { hoursAtDoor, placeName } from '@/weat/say'
import { setShopNames } from '@/weat/shopNames'
import { ECONOMY } from './weatEconomy'
import { through, VILLAGE } from './weatVillage'

// When the shops are open (src/weat/hours.ts). All of it by the clocks in Santa Clara: UTC-8 in December.

const [NINE, NINE_PM] = [9 * 60, 21 * 60]
const DAILY = hoursNumber({ from: NINE, to: NINE_PM })
/** 2026-12-24 is a Thursday. */
const at = (time: string, date = '2026-12-24') => Date.parse(`${date}T${time}:00-08:00`)
const withHours = (day: (d: number) => number, isOpen = 1): Economy => ({ ...ECONOMY, aid: { ...ECONOMY.aid, 'shop/isOpen': isOpen, ...Object.fromEntries(Array.from({ length: 7 }, (_, d) => [`hours/${d}`, day(d)])) } })
afterEach(() => (setEconomy(ECONOMY), setShopNames({})))

describe('a shop’s hours', () => {
  test('are one number that can be read, and nothing else is one', () => {
    expect([DAILY, hoursNumber(ALL_DAY), hoursNumber(null)]).toEqual([9002100, 2400, 0])
    for (const v of [DAILY, 2400, 0, 22000200, 24]) expect(hoursNumber(hoursFrom(v)), `${v}`).toBe(v)
    for (const v of [DAILY, 2400, 0, 22000200, 24]) expect(isHoursNumber(v), `${v}`).toBe(true)
    for (const v of [9002500, 9602100, 24002400, 9000900, 9000000, -1, 9002100.5, 109002100, 9002460]) expect(isHoursNumber(v), `${v}`).toBe(false)
  })
  test('are the whole day from the start', () => {
    for (const time of ['00:00', '03:00', '23:59']) expect(isOpenAt('aid', at(time))).toBe(true)
    expect(hoursAtDoor('aid', at('12:00'))).toBe('24 小时营业')
    expect(hoursAtDoor('orlo', at('12:00'))).toBeNull()
  })
  test('hold by the clocks there, to the minute', () => {
    setEconomy(withHours(() => DAILY))
    expect(['08:59', '09:00', '20:59', '21:00'].map((time) => isOpenAt('aid', at(time)))).toEqual([false, true, true, false])
    expect(['08:59', '09:00', '21:00'].map((time) => hoursAtDoor('aid', at(time)))).toEqual(['09:00 开门', '09:00–21:00', '明日 09:00 开门'])
  })
  test('may go past midnight, into the next day', () => {
    // (Thursday alone, from 22:00 to 02:00.)
    setEconomy(withHours((d) => (d === 4 ? 22000200 : 0)))
    expect(isOpenAt('aid', at('01:00'))).toBe(false)
    expect(isOpenAt('aid', at('22:00'))).toBe(true)
    expect(openHoursAt('aid', at('01:59', '2026-12-25'))).toEqual({ from: 22 * 60, to: 120 })
    expect(isOpenAt('aid', at('02:00', '2026-12-25'))).toBe(false)
    expect(nextOpenAt('aid', at('02:00', '2026-12-25'))).toEqual({ inDays: 6, day: 4, time: '22:00' })
    expect(hoursAtDoor('aid', at('02:00', '2026-12-25'))).toBe('周四 22:00 开门')
    expect([piecesOf(hoursFrom(22000200), null), piecesOf(null, hoursFrom(22000200)), piecesOf(ALL_DAY, ALL_DAY)]).toEqual([[{ from: 1320, to: 1440 }], [{ from: 0, to: 120 }], [ALL_DAY]])
  })
  test('none at all, or trading stopped for now: it is shut', () => {
    setEconomy(withHours(() => 0))
    expect([isOpenAt('aid', at('12:00')), nextOpenAt('aid', at('12:00')), hoursAtDoor('aid', at('12:00'))]).toEqual([false, null, '已打烊'])
    setEconomy(withHours(() => 2400, 0))
    expect([isOpenAt('aid', at('12:00')), hoursAtDoor('aid', at('12:00'))]).toEqual([false, '暂停营业'])
  })
})

describe('at a shop that is shut', () => {
  let sandbox: Sandbox
  beforeAll(async () => {
    sandbox = await Sandbox.make(variant)
  })
  const [X, Z] = [47.5, 47.5]
  const door: Door = { place: 'aid', x: X, z: Z - 2, y: -1, nx: 0, nz: 1, w: 2, kind: 'pull' }
  function make(time: string) {
    let now = at(time)
    const w = new World(sandbox, VILLAGE, undefined, () => 0.5, () => now, undefined, { isBuildable: false, hasRobots: true })
    w.indoors.doors = [door]
    w.join('a', 'a')
    const p = w.players.get('a')!
    Object.assign(p, { x: X, z: Z - 1.5, y: w.grid.floorUnder(X, Z - 1.5, 40), coins: 1000 })
    const told = () => JSON.stringify(w.drain().each)
    return { w, p, told, turn: (t: string) => void (now = at(t)) }
  }
  /** Before one of the room's things that does this. */
  function before(p: ReturnType<typeof make>['p'], does: string) {
    const f = planOf('aid').fixtures.find((f) => f.does === does)!
    const { x, z } = originOf(p.inside!.slot)
    const out = { south: [0, 1], north: [0, -1], east: [1, 0], west: [-1, 0] }[f.faces]
    Object.assign(p, { x: x + f.x + f.w / 2 + out[0] * (f.w / 2 + 0.5), z: z + f.z + f.d / 2 + out[1] * (f.d / 2 + 0.5) })
    return f.id
  }
  test('no one goes in, and they are told', () => {
    const { w, p, told, turn } = make('08:00')
    w.setEconomy(withHours(() => DAILY))
    w.hear('a', { t: 'enter' })
    expect([p.passing, told().includes('weat.no.closed')]).toEqual([null, true])
    turn('09:00')
    w.hear('a', { t: 'enter' })
    expect(p.passing?.way).toBe('in')
  })
  test('whoever is still in is served no more, and goes out as ever', () => {
    const { w, p, told, turn } = make('20:50')
    w.setEconomy(withHours(() => DAILY))
    w.hear('a', { t: 'enter' })
    through(w, p)
    const shop = before(p, 'shop')
    told()
    w.hear('a', { t: 'act', fixture: shop })
    const open = told()
    expect([open.includes('"stock"'), open.includes('weat.no.closed')]).toEqual([true, false])
    turn('21:00')
    w.hear('a', { t: 'act', fixture: shop })
    const shut = told()
    expect([shut.includes('"stock"'), shut.includes('weat.no.closed')]).toEqual([false, true])
  })
})

test('what a shop trades is written down by the day, for so many days', () => {
  let books = booked(undefined, at('10:00'), 'water', 3, 18)
  books = booked(books, at('11:00'), 'water', 1, 6)
  books = booked(books, at('12:00'), 'bat', 1, -20)
  expect(books).toEqual({ '2026-12-24': { earned: 24, paid: 20, sold: { water: 4 }, bought: { bat: 1 } } })
  for (let i = 1; i <= BOOKS_KEPT_DAYS; i++) books = booked(books, at('10:00') + i * 86_400_000, 'water', 1, 6)
  expect([Object.keys(books).length, books['2026-12-24']]).toEqual([BOOKS_KEPT_DAYS, undefined])
})

test('a shop is called what an admin named it', () => {
  setShopNames({ aid: { zh: '救护站', other: 'Aid' } })
  expect([placeName('aid'), placeName('aid-downtown')]).toEqual(['救护站', 'Saint James Park WEAT 救护站'])
})
