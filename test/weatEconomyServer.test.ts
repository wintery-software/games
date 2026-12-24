// What all costs in Weat as it is changed on the server (worker/weatEconomy.ts), over a D1 made of Node's own SQLite.

import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'

import { HOURS, TERMS } from '@/weat/economy'
import { economyTextOf, economyValueFrom, isEconomyValue } from '@/weat/economyFields'
import { SHOPS } from '@/weat/shops'
import { NAMED } from '@/weat/shopNames'
import { systemAct } from '../worker/audit'
import type { User } from '../worker/auth'
import { SYSTEM_ID } from '../worker/system'
import { changeEconomy, economyKept, handleWeatEconomy } from '../worker/weatEconomy'
import { auditOf, d1, migrated, WHY } from './d1'
import { ECONOMY } from './weatEconomy'

type Env = Parameters<typeof handleWeatEconomy>[1]
const user = (id: string, username: string): User => ({ id, username, name: username, chips: 0, totalChips: 0, claims: 0 })
const [winter, keeper, player] = [user('u1', 'winter'), user('u2', 'keeper'), user('u3', 'player')]
let sqlite: DatabaseSync
let env: Env
let heard: string[]
beforeEach(() => {
  heard = []
  sqlite = migrated()
  for (const u of [winter, keeper, player]) sqlite.prepare('INSERT INTO users (id, username, name, chips, created_at) VALUES (?, ?, ?, 0, 0)').run(u.id, u.username, u.name)
  sqlite.prepare('UPDATE weat_shops SET owner_id = ? WHERE id = ?').run(keeper.id, 'reeds')
  env = { DB: d1(sqlite), DEV_ORIGINS: 'http://localhost:4321', WEAT_AREAS: { getByName: (name: string) => ({ economyChanged: async () => void heard.push(name) }) } } as unknown as Env
})
const call = async (by: User | typeof SYSTEM_ID, changes?: unknown) => {
  const r = (await handleWeatEconomy(new Request('http://x/api/weat/economy', changes === undefined ? {} : { method: 'POST', headers: WHY, body: JSON.stringify({ changes }) }), env, by))!
  return { status: r.status, json: (await r.json()) as { rows: { place: string; item: string; value: number; isHeld: boolean }[]; canEdit: boolean } }
}
const log = () => auditOf(sqlite)
/** What of it is of the numbers themselves, and not of who has set them. */
const values = () => log().flatMap(([, , place, item, was, now]) => (`${item}`.startsWith('held/') ? [] : [[place, item, was, now]]))
const water = { place: '', item: 'water', value: 9, was: 6 }

const rows = () => sqlite.prepare('SELECT place, item, value, is_held FROM weat_economy').all().map((r) => ({ ...r }))

describe('what is there from the start', () => {
  it('is all as by default, and none of it in the database: a new number goes into economy.json, not into a migration', async () => {
    expect(rows()).toEqual([])
    expect(await economyKept(env.DB)).toEqual(ECONOMY)
  })
  it('may all be so, with every term of every shop', () => {
    for (const [place, items] of Object.entries(ECONOMY)) for (const [item, value] of Object.entries(items)) {
      expect(isEconomyValue(place, item, value), `${place} ${item}`).toBe(true)
      expect(economyValueFrom(place, item as 'water', economyTextOf(item as 'water', value)), `${place} ${item}`).toBe(value)
    }
    for (const s of SHOPS) for (const t of [...TERMS, ...HOURS]) expect(ECONOMY[s.id][t], `${s.id} ${t}`).toBeDefined()
    for (const [place, items] of Object.entries(ECONOMY)) for (const item of Object.keys(items)) if (item.startsWith('sells/')) expect(ECONOMY[''][item.slice(6)], `${place} ${item}`).toBeGreaterThan(0)
    expect(sqlite.prepare('SELECT id FROM weat_shops').all().map((s) => s.id).sort()).toEqual([...SHOPS.map((s) => s.id), ...NAMED].sort())
  })
})

describe('an admin', () => {
  it('sees all of it and changes any; the world hears of it, and the log tells it', async () => {
    const { json } = await call(winter)
    expect(json).toEqual({ rows: [], canEdit: true })
    expect((await call(winter, [water, { place: 'aid', item: 'shop/buyRate', value: 0.25, was: 0.2 }, { place: 'aid', item: 'soda', value: 3, was: null }])).status).toBe(200)
    const now = await economyKept(env.DB)
    expect([now[''].water, now.aid['shop/buyRate'], now.aid.soda, heard]).toEqual([9, 0.25, 3, ['city']])
    expect((await call(winter)).json.rows).toContainEqual({ place: '', item: 'water', value: 9, isHeld: true })
    expect(log()).toEqual([
      ['u1', 'economy', '', 'water', 6, 9],
      ['u1', 'economy', '', 'held/water', 0, 1],
      ['u1', 'shop', 'aid', 'shop/buyRate', 0.2, 0.25],
      ['u1', 'shop', 'aid', 'held/shop/buyRate', 0, 1],
      ['u1', 'shop', 'aid', 'soda', null, 3],
      ['u1', 'shop', 'aid', 'held/soda', 0, 1],
    ])
  })
  it('puts one back as it is by default, and nothing is kept of it', async () => {
    expect((await call(winter, [water, { place: 'aid', item: 'soda', value: 3, was: null }])).status).toBe(200)
    expect((await call(winter, [{ ...water, value: 6, was: 9 }])).status).toBe(200)
    expect(rows()).toEqual([{ place: 'aid', item: 'soda', value: 3, is_held: 1 }])
    expect((await call(winter, [{ place: 'aid', item: 'soda', value: null, was: 3 }])).status).toBe(200)
    expect([rows(), await economyKept(env.DB)]).toEqual([[], ECONOMY])
    // (What is unset that is set by default is kept as that.)
    expect((await call(winter, [{ ...water, value: null }])).status).toBe(200)
    expect(rows()).toEqual([{ place: '', item: 'water', value: null, is_held: 1 }])
  })
  it('makes all of the changes or none, if one is no longer what it was seen to be', async () => {
    expect((await call(winter, [{ place: '', item: 'soda', value: 8, was: 7 }, { ...water, was: 5 }])).status).toBe(409)
    expect([(await economyKept(env.DB))[''], log(), heard]).toEqual([ECONOMY[''], [], []])
  })
  it('sets what a shop sells, and whether it takes all', async () => {
    const was = await economyKept(env.DB)
    expect([was.aid['sells/water'], was.aid['sells/pistol'], was.reeds['shop/takesAll']]).toEqual([1, undefined, 0])
    expect((await call(winter, [{ place: 'aid', item: 'sells/pistol', value: 1, was: 0 }, { place: 'aid', item: 'sells/water', value: 0, was: 1 }, { place: 'reeds', item: 'shop/takesAll', value: 1, was: 0 }])).status).toBe(200)
    expect(values()).toEqual([['aid', 'sells/pistol', 0, 1], ['aid', 'sells/water', 1, 0], ['reeds', 'shop/takesAll', 0, 1]])
    for (const c of [{ place: '', item: 'sells/water', value: 1, was: null }, { place: 'aid', item: 'sells/water', value: 2, was: 0 }, { place: 'aid', item: 'sells/water', value: null, was: 0 }, { place: 'aid', item: 'sells/nothing', value: 1, was: null }]) expect((await call(winter, [c])).status, JSON.stringify(c)).toBe(400)
  })
  it('sets when a shop is open', async () => {
    expect((await call(winter, [{ place: 'aid', item: 'hours/1', value: 9002100, was: 2400 }, { place: 'aid', item: 'hours/0', value: 0, was: 2400 }, { place: 'reeds', item: 'shop/isOpen', value: 0, was: 1 }])).status).toBe(200)
    expect(values()).toEqual([['aid', 'hours/1', 2400, 9002100], ['aid', 'hours/0', 2400, 0], ['reeds', 'shop/isOpen', 1, 0]])
    for (const c of [{ value: 9002500 }, { value: 9000900 }, { value: null }]) expect((await call(winter, [{ place: 'aid', item: 'hours/2', was: 2400, ...c }])).status).toBe(400)
    expect((await call(winter, [{ place: '', item: 'hours/2', value: 0, was: null }])).status).toBe(400)
  })
  it('changes what is paid and what is charged too', async () => {
    expect((await call(winter, [{ place: '', item: 'pay/gather', value: 0.6, was: 0.7 }, { place: '', item: 'fee/surgery', value: 50_000, was: 60_000 }])).status).toBe(200)
    expect(values()).toEqual([['', 'pay/gather', 0.7, 0.6], ['', 'fee/surgery', 60_000, 50_000]])
  })
  it('sets how dear the crisis has made things, which no shop’s owner may', async () => {
    const drugs = { place: '', item: 'rate/drugs', value: 25, was: 20 }
    expect((await call(keeper, [drugs])).status).toBe(403)
    expect((await call(winter, [drugs, { place: '', item: 'rate/all', value: 1.5, was: 1 }])).status).toBe(200)
    expect(values()).toEqual([['', 'rate/drugs', 20, 25], ['', 'rate/all', 1, 1.5]])
    for (const c of [{ value: 0 }, { value: null }, { value: 1001 }, { place: 'aid' }]) expect((await call(winter, [{ ...drugs, was: 25, ...c }])).status, JSON.stringify(c)).toBe(400)
  })
  it('takes a price away again', async () => {
    expect((await call(winter, [{ ...water, value: null }])).status).toBe(200)
    expect((await economyKept(env.DB))[''].water).toBeUndefined()
    expect((await call(winter, [{ ...water, was: null }])).status).toBe(200)
  })
  it('sets nothing that may not be', async () => {
    for (const c of [{ ...water, value: -1 }, { ...water, value: '9' }, { ...water, value: 1e9 }, { ...water, item: 'nothing' }, { ...water, item: 'shop/cash' }, { ...water, place: 'moon' }, { place: 'aid', item: 'shop/cash', value: null, was: 90 }, { place: '', item: 'fee/surgery', value: null, was: 60000 }, { place: 'aid', item: 'pay/crate', value: 1, was: null }, { place: '', item: 'pay/crate', value: 1.5, was: 2 }, { place: 'aid', item: 'shop/cash', value: 1.5, was: 90 }, null]) expect((await call(winter, [c])).status, JSON.stringify(c)).toBe(400)
    expect((await call(winter, [water, water])).status).toBe(400)
    expect((await call(winter, [])).status).toBe(400)
  })
})

describe('whose shop it is', () => {
  const own = { place: 'reeds', item: 'pistol', value: 500, was: null }
  it('sets its prices, and what it asks and gives, and no more', async () => {
    expect((await call(keeper, [own, { place: 'reeds', item: 'shop/priceRate', value: 1, was: 0.85 }])).status).toBe(200)
    expect((await economyKept(env.DB)).reeds.pistol).toBe(500)
    for (const c of [water, { place: 'aid', item: 'water', value: 1, was: null }, { place: 'reeds', item: 'shop/cash', value: 1e6, was: 160 }, { place: 'reeds', item: 'shop/stockRate', value: 9, was: 1.5 }]) expect((await call(keeper, [c])).status, JSON.stringify(c)).toBe(403)
    expect(values()).toHaveLength(2)
  })
  it('no longer does once it is not theirs, even between the asking and the making', async () => {
    sqlite.exec('UPDATE weat_shops SET owner_id = NULL')
    expect(await changeEconomy(env.DB, await systemAct({}, 'system', '测试').then((a) => ({ ...a, actor: keeper.id })), false, [own])).toBe(false)
    expect((await call(keeper, [own])).status).toBe(403)
  })
  it('is no player’s', async () => {
    expect((await call(player, [own])).status).toBe(403)
    expect((await call(player)).json).toEqual({ rows: [], canEdit: false })
  })
})

it('system changes what no person has set, and leaves what one has', async () => {
  expect((await call(SYSTEM_ID, [water])).status).toBe(200)
  expect((await call(SYSTEM_ID, [{ ...water, value: 10, was: 9 }])).status).toBe(200)
  expect((await call(winter, [{ ...water, value: 11, was: 10 }])).status).toBe(200)
  expect((await call(SYSTEM_ID, [{ ...water, value: 12, was: 11 }])).status).toBe(409)
  expect((await economyKept(env.DB))[''].water).toBe(11)
})
