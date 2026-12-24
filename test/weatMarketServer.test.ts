// The prices of Weat's food following the real ones (worker/weatMarket.ts), over a D1 made of Node's own SQLite and
// indexes made up here.

import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FOLLOWED, type MarketRow, SERIES } from '@/weat/market'
import { systemAct } from '../worker/audit'
import type { User } from '../worker/auth'
import { SYSTEM_ID } from '../worker/system'
import { changeEconomy, economyKept } from '../worker/weatEconomy'
import { handleWeatMarket } from '../worker/weatMarket'
import { auditOf, d1, migrated, WHY } from './d1'
import { ECONOMY } from './weatEconomy'

type Env = Parameters<typeof handleWeatMarket>[1]
const user = (id: string, username: string): User => ({ id, username, name: username, chips: 0, totalChips: 0, claims: 0 })
const [winter, player] = [user('u1', 'winter'), user('u2', 'player')]
let sqlite: DatabaseSync
let env: Env
let heard: number
/** What each index is, but for those named, and in which month. */
let month: string
let levels: Record<string, number>
let asked: string[][]
beforeEach(() => {
  ;[heard, month, levels, asked] = [0, '2026M11', {}, []]
  sqlite = migrated()
  for (const u of [winter, player]) sqlite.prepare('INSERT INTO users (id, username, name, chips, created_at) VALUES (?, ?, ?, 0, 0)').run(u.id, u.username, u.name)
  env = { DB: d1(sqlite), DEV_ORIGINS: 'http://localhost:4321', WEAT_AREAS: { getByName: () => ({ economyChanged: async () => void heard++ }) } } as unknown as Env
  vi.stubGlobal('fetch', async (_: string, { body }: { body: string }) => {
    const { seriesid } = JSON.parse(body) as { seriesid: string[] }
    asked.push(seriesid)
    const data = (id: string) => [
      { year: '2027', period: 'M03', value: '-' },
      { year: month.slice(0, 4), period: month.slice(4), value: `${levels[id.slice(8)] ?? 200}` },
      { year: '2025', period: 'M13', value: '1' },
    ]
    return Response.json({ status: 'REQUEST_SUCCEEDED', message: [], Results: { series: seriesid.map((id) => ({ seriesID: id, data: data(id) })) } })
  })
})
afterEach(() => void vi.unstubAllGlobals())
const call = async (by: User | typeof SYSTEM_ID, act?: unknown) => {
  const r = (await handleWeatMarket(new Request('http://x/api/weat/market', act ? { method: 'POST', headers: WHY, body: JSON.stringify(act) } : {}), env, by))!
  return { status: r.status, json: (await r.json()) as { rows: MarketRow[]; changed: number; waiting: number } }
}
const read = async () => (await call(SYSTEM_ID, { act: 'read' })).json
const row = async (item: string) => (await call(winter)).json.rows.find((r) => r.item === item)!
const price = async (item: string) => (await economyKept(env.DB))[''][item]
const prices = () => sqlite.prepare("SELECT actor, source, reason, attribute, before, after FROM audit_log WHERE type = 'economy' AND source <> 'direct' ORDER BY id").all().map((r) => Object.values(r))

it('follows with every food that is sold, each by an index there is', () => {
  for (const [item, series] of Object.entries(FOLLOWED)) expect([ECONOMY[''][item] > 0, series in SERIES], item).toEqual([true, true])
})

describe('system', () => {
  it('goes by the first month it reads, and changes each price as its index moves from then on, once', async () => {
    expect(await read()).toEqual({ changed: 0, waiting: 0 })
    expect(asked.map((a) => a.length <= 25)).toEqual([true, true])
    ;[month, levels] = ['2026M12', { SEFN01: 210, SEFB01: 190 }]
    expect(await read()).toEqual({ changed: 2, waiting: 0 })
    expect([await price('soda'), await price('bread'), await price('water'), heard]).toEqual([7.35, 11.4, 6, 1])
    expect(prices()).toEqual([[SYSTEM_ID, 'schedule', '依据 2026 年 12 月物价', 'soda', 7, 7.35], [SYSTEM_ID, 'schedule', '依据 2026 年 12 月物价', 'bread', 12, 11.4]])
    expect(auditOf(sqlite)).toContainEqual([SYSTEM_ID, 'market', 'soda', 'level', '2026M11 200.0', '2026M12 210.0'])
    expect(await read()).toEqual({ changed: 0, waiting: 0 })
    ;[month, levels] = ['2027M01', { SEFN01: 200, SEFB01: 190 }]
    expect(await read()).toEqual({ changed: 1, waiting: 0 })
    expect(await price('soda')).toBe(7)
  })
  it('leaves what a person has set, which goes on from there once it follows again', async () => {
    await read()
    await changeEconomy(env.DB, { ...(await systemAct({}, 'system', '测试')), actor: winter.id }, true, [{ place: '', item: 'soda', value: 10, was: 7 }])
    ;[month, levels] = ['2026M12', { SEFN01: 220 }]
    expect(await read()).toEqual({ changed: 0, waiting: 0 })
    expect([await price('soda'), (await row('soda')).isHeld]).toEqual([10, true])
    expect((await call(winter, { act: 'follow', item: 'soda' })).status).toBe(200)
    expect((await call(winter, { act: 'follow', item: 'soda' })).status).toBe(409)
    expect(await read()).toEqual({ changed: 0, waiting: 0 })
    ;[month, levels] = ['2027M01', { SEFN01: 242 }]
    expect(await read()).toEqual({ changed: 1, waiting: 0 })
    expect(await price('soda')).toBe(11)
    expect((await call(winter, { act: 'hold', item: 'soda' })).status).toBe(200)
    expect(prices().slice(1)).toEqual([['u1', 'system', '测试', 'held/soda', 0, 1], ['u1', 'page', '测试', 'held/soda', 1, 0], [SYSTEM_ID, 'schedule', '依据 2027 年 1 月物价', 'soda', 10, 11], ['u1', 'page', '测试', 'held/soda', 0, 1]])
  })
  it('changes nothing if nothing can be read', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ status: 'REQUEST_NOT_PROCESSED', message: ['daily threshold'] }))
    expect((await call(SYSTEM_ID, { act: 'read' })).status).toBe(502)
    expect((await call(winter)).json.rows).toEqual([])
  })
  it('goes by another index from now on, if that is another', async () => {
    await read()
    sqlite.exec("UPDATE weat_market SET series = 'SEFP01', level = 50, month = '2026M05' WHERE item = 'soda'")
    ;[month, levels] = ['2026M12', { SEFN01: 210 }]
    expect(await read()).toEqual({ changed: 0, waiting: 0 })
    expect(await row('soda')).toMatchObject({ series: 'SEFN01', month: '2026M12', level: 210, nextMonth: null })
  })
})

it('keeps nothing of a price that is as by default, unless a person holds it there', async () => {
  const kept = () => sqlite.prepare("SELECT value, is_held FROM weat_economy WHERE item = 'soda'").all().map((r) => ({ ...r }))
  await read()
  expect((await call(winter, { act: 'hold', item: 'soda' })).status).toBe(200)
  expect(kept()).toEqual([{ value: 7, is_held: 1 }])
  ;[month, levels] = ['2026M12', { SEFN01: 210 }]
  expect(await read()).toEqual({ changed: 0, waiting: 0 })
  expect((await call(winter, { act: 'follow', item: 'soda' })).status).toBe(200)
  expect(kept()).toEqual([])
  const act = { ...(await systemAct({}, 'system', '测试')), actor: winter.id }
  await changeEconomy(env.DB, act, true, [{ place: '', item: 'soda', value: 10, was: 7 }])
  await changeEconomy(env.DB, act, true, [{ place: '', item: 'soda', value: 7, was: 10 }])
  // (Back at it, it follows again.)
  expect([kept(), (await row('soda')).isHeld]).toEqual([[], false])
})

describe('more than a fifth at once', () => {
  beforeEach(async () => {
    await read()
    ;[month, levels] = ['2026M12', { SEFL03: 250, SEFL02: 150, SEFB01: 240 }]
    // (Just a fifth is not more.)
    expect(await read()).toEqual({ changed: 1, waiting: 2 })
  })
  it('waits for an admin, who takes it or leaves it', async () => {
    expect([await price('tomato'), (await row('tomato')).nextLevel]).toEqual([5, 250])
    expect((await call(player, { act: 'take', item: 'tomato', month })).status).toBe(403)
    expect((await call(winter, { act: 'take', item: 'tomato', month: '2026M11' })).status).toBe(409)
    expect((await call(winter, { act: 'take', item: 'tomato', month })).status).toBe(200)
    expect([await price('tomato'), await row('tomato')]).toMatchObject([6.25, { month, level: 250, nextMonth: null, isHeld: false }])
    expect((await call(winter, { act: 'take', item: 'tomato', month })).status).toBe(409)
    expect((await call(winter, { act: 'leave', item: 'lettuce', month })).status).toBe(200)
    expect((await call(winter, { act: 'leave', item: 'lettuce', month })).status).toBe(409)
    expect([await price('lettuce'), await row('lettuce')]).toMatchObject([5, { month, level: 150, nextMonth: null }])
    expect(prices().slice(1)).toEqual([['u1', 'page', '测试', 'tomato', 5, 6.25]])
    expect(auditOf(sqlite).slice(-2)).toEqual([['u1', 'market', 'lettuce', 'level', '2026M11 200.0', '2026M12 150.0'], ['u1', 'market', 'lettuce', 'nextLevel', '2026M12 150.0', null]])
  })
  it('waits no longer once a later month is less far away, or a person sets the price', async () => {
    await changeEconomy(env.DB, { ...(await systemAct({}, 'system', '测试')), actor: winter.id }, true, [{ place: '', item: 'lettuce', value: 4, was: 5 }])
    expect((await call(winter, { act: 'take', item: 'lettuce', month })).status).toBe(409)
    ;[month, levels] = ['2027M01', { SEFL03: 220, SEFL02: 150, SEFB01: 240 }]
    expect(await read()).toEqual({ changed: 1, waiting: 0 })
    expect([await price('tomato'), await price('lettuce')]).toEqual([5.5, 4])
  })
})

it('is told to admins alone, and does nothing else that is asked', async () => {
  await read()
  expect((await call(player)).json).toEqual({ rows: [], readAt: null, canEdit: false })
  for (const act of [{ act: 'follow', item: 'pistol' }, { act: 'follow', item: 'constructor' }, { act: 'take' }]) expect((await call(winter, act)).status).toBe(400)
  expect((await call(SYSTEM_ID, { act: 'follow', item: 'soda' })).status).toBe(400)
})
