// Weat's shops as an admin manages them (worker/weatShops.ts), over a D1 made of Node's own SQLite.

import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'

import { noTrade } from '@/weat/shopBooks'
import { NAMED } from '@/weat/shopNames'
import type { User } from '../worker/auth'
import { handleWeatShops, shopNamesKept, type ShopsNow } from '../worker/weatShops'
import { d1, migrated } from './d1'

type Env = Parameters<typeof handleWeatShops>[1]
const user = (id: string, username: string): User => ({ id, username, name: username, chips: 0, totalChips: 0, claims: 0 })
const [winter, player] = [user('u1', 'winter'), user('u2', 'player')]
let sqlite: DatabaseSync
let env: Env
let did: unknown[]
beforeEach(() => {
  did = []
  sqlite = migrated()
  const shops = [{ id: 'aid', stock: { truck: 1, goods: {}, cash: 90 }, books: { '2026-12-24': noTrade() }, within: 2 }]
  const area = { shops: async () => ({ shops, online: 3, rises: { martin: 1 } }), setStock: async (shop: { id: string }, kind: string, n: number) => (did.push([shop.id, kind, n]), 4), economyChanged: async () => void did.push('told') }
  env = { DB: d1(sqlite), DEV_ORIGINS: 'http://localhost:4321', WEAT_AREAS: { getByName: () => area } } as unknown as Env
})
const call = async (by: User, method = 'GET', path = '', body?: unknown) => {
  const r = (await handleWeatShops(new Request(`http://x/api/weat/shops${path}`, { method, ...(body !== undefined && { body: JSON.stringify(body) }) }), env, by))!
  return { status: r.status, json: (await r.json().catch(() => null)) as ShopsNow }
}
const log = () => sqlite.prepare('SELECT task, detail, result FROM admin_log').all().map((r) => ({ ...r }))
const none = { zh: null, other: null }

describe('the shops', () => {
  it('are told to an admin, and to no one else', async () => {
    expect((await call(winter)).json).toMatchObject({ canEdit: true, online: 3, rises: { martin: 1 }, shops: [{ id: 'aid', within: 2, zh: null, other: null }] })
    expect((await call(player)).json).toEqual({ canEdit: false, online: 0, rises: {}, shops: [], places: [] })
    expect((await call(player, 'PUT', '/aid', { name: { zh: '甲', other: null }, was: none })).status).toBe(403)
    expect((await call(player, 'POST', '/aid/stock', { kind: 'water', n: 1 })).status).toBe(403)
    expect([log(), did]).toEqual([[], []])
  })
  it('are given a name, and the game’s own again; the world hears of it', async () => {
    const name = { zh: '东区救护站', other: 'East Aid Station' }
    expect((await call(winter, 'PUT', '/aid', { name, was: none })).status).toBe(200)
    expect([await shopNamesKept(env.DB), did]).toEqual([{ aid: name }, ['told']])
    expect((await call(winter)).json.shops[0]).toMatchObject(name)
    expect((await call(winter, 'PUT', '/aid', { name: none, was: none })).status).toBe(409)
    expect((await call(winter, 'PUT', '/aid', { name: none, was: name })).status).toBe(200)
    expect(await shopNamesKept(env.DB)).toEqual({})
    expect(log().map((l) => l.detail)).toEqual(['名称：联盟救护站（默认） → 东区救护站 / East Aid Station', '名称：东区救护站 / East Aid Station → 联盟救护站（默认）'])
  })
  it('are not all that may be given one: the large store, the flats', async () => {
    const name = { zh: 'Gostgo', other: 'Gostgo' }
    expect((await call(winter, 'PUT', '/costco', { name, was: none })).status).toBe(200)
    expect((await call(winter, 'PUT', '/police', { name, was: none })).status).toBe(404)
    expect((await call(winter)).json.places).toEqual(NAMED.map((id) => ({ id, ...(id === 'costco' ? name : none) })))
  })
  it('take no name that is none, and no stock that may not be', async () => {
    for (const zh of ['', ' 甲', '甲'.repeat(41), 3]) expect((await call(winter, 'PUT', '/aid', { name: { zh, other: null }, was: none })).status, `${zh}`).toBe(400)
    for (const what of [{ kind: 'water', n: -1 }, { kind: 'water', n: 1.5 }, { kind: 'water', n: 1000 }, { kind: 'nothing', n: 1 }, null]) expect((await call(winter, 'POST', '/aid/stock', what)).status, JSON.stringify(what)).toBe(400)
    expect((await call(winter, 'POST', '/costco/stock', { kind: 'water', n: 1 })).status).toBe(404)
    expect([log(), did]).toEqual([[], []])
  })
  it('have so many of a thing', async () => {
    expect((await call(winter, 'POST', '/aid/stock', { kind: 'water', n: 12 })).status).toBe(200)
    expect([did, log()]).toEqual([[['aid', 'water', 12]], [{ task: 'shop', detail: '联盟救护站：瓶装水 库存设为 12', result: 'ok' }]])
  })
})
