// The super admin's ways with Weat's players (worker/weatUsers.ts), over a D1 made of Node's own SQLite and a world that only
// says what it was asked; and what the world writes down of them (worker/weatHistory.ts).

import { DatabaseSync } from 'node:sqlite'
import { beforeEach, expect, test, vi } from 'vitest'

import { d1, migrated } from './d1'

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }))

import type { User } from '../worker/auth'
import { handleAdmin } from '../worker/admin'
import { deviceOf, History, type Sql } from '../worker/weatHistory'
import { sanctionsOf } from '../worker/weatSanctions'
import { handleWeatUsers } from '../worker/weatUsers'
import type { LogEntry } from '@/shared/adminLog'
import { HISTORY_PAGE, REASON_MOST, USERS_PAGE } from '@/weat/users'

type Env = Parameters<typeof handleWeatUsers>[1]
const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
let env: Env
let db: ReturnType<typeof migrated>
let asked: unknown[][]
let result: string
let isOnline: boolean
beforeEach(() => {
  db = migrated()
  for (const u of [winter, player]) db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 0)').run(u.id, u.username, u.name)
  asked = []
  result = 'ok'
  isOnline = true
  const hear = (what: string, answer: () => unknown) => async (...a: unknown[]) => (asked.push([what, ...a]), answer())
  const world = {
    players: async () => ({ players: [{ id: 'u2', level: 3, coins: 5, at: { x: 0, z: 0 }, place: null, isOnline, visit: null }], active: { 7: 1 } }),
    player: async () => ({ player: null, isOnline, isDown: false, visits: [], coins: { earned: 0, spent: 0 } }),
    change: hear('change', () => result),
    putOut: hear('putOut', () => true),
    sanctioned: hear('sanctioned', () => undefined),
  }
  env = { DB: d1(db), DEV_ORIGINS: 'http://x', WEAT_AREAS: { getByName: () => world } } as unknown as Env
})
const ask = async (method: string, path = '', body?: unknown, by = winter) => {
  const res = (await handleWeatUsers(new Request(`http://x/api/weat/users${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), env, by))!
  return [res.status, await res.json()] as [number, Record<string, unknown>]
}
const logged = async (about: string) => ((await (await handleAdmin(new Request(`http://x/api/admin/log?about=${about}`), env, winter))!.json()) as { rows: LogEntry[] }).rows.map(({ user, task, detail, result }) => [user.username, task, detail, result])

test('only the super admin is told of the players, and may do anything to them', async () => {
  for (const [method, path] of [['GET', ''], ['GET', '/u2'], ['POST', '/u2/kick'], ['PUT', '/u2/ban']] as const) expect((await ask(method, path, method === 'GET' ? undefined : {}, player))[0]).toBe(403)
  const [, all] = await ask('GET', '?from=1&ahead=0')
  expect(all).toEqual({ rows: [{ id: 'u2', username: 'player', name: '乙', createdAt: 0, now: expect.objectContaining({ level: 3 }) }, { id: 'u1', username: 'winter', name: '甲', createdAt: 0, now: null }], total: 2, counts: { all: 2, online: 1, ban: 0 }, active: { 7: 1 }, joined: {} })
  expect((await ask('GET', '/none'))[0]).toBe(404)
  expect(asked).toEqual([])
})

test('they come a page at a time, by what is asked of them', async () => {
  for (let i = 0; i < USERS_PAGE; i++) db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, ?)').run(`n${i}`, `new${i}`, `新${i}`, DAY * (i + 1))
  const ids = async (query: string) => {
    const [, { rows, total }] = await ask('GET', query)
    return [(rows as { id: string }[]).map((u) => u.id), total]
  }
  expect(await ids('?sort=joined&page=2')).toEqual([['u1', 'u2'], USERS_PAGE + 2])
  expect(await ids('?q=PLAY')).toEqual([['u2'], 1])
  expect(await ids('?show=online&sort=constructor')).toEqual([['u2'], 1])
  expect(await ids('?show=ban')).toEqual([[], 0])
  expect((await ask('GET', '?from=20&ahead=0'))[1].joined).toEqual({ 20: 1 })
})

test('nobody bans, mutes or puts out themself', async () => {
  for (const [method, what] of [['POST', 'kick'], ['PUT', 'ban'], ['PUT', 'mute'], ['DELETE', 'ban']]) expect(await ask(method, `/u1/${what}`, { reason: '测试', hours: 1 })).toEqual([400, { error: 'self' }])
  expect(asked).toEqual([])
  expect(await logged('u1')).toEqual([])
})

test('a ban is laid with its reason and its time, told to the world, and lifted, each written down once', async () => {
  for (const wrong of [{ hours: 1 }, { reason: ' ', hours: 1 }, { reason: 'x'.repeat(REASON_MOST + 1), hours: 1 }, { reason: '作弊', hours: 0 }, { reason: '作弊' }]) expect((await ask('PUT', '/u2/ban', wrong))[0]).toBe(400)
  expect(asked).toEqual([])
  expect((await ask('PUT', '/u2/ban', { reason: ' 作弊 ', hours: 48 }))[0]).toBe(200)
  const { ban } = await sanctionsOf(env.DB, 'u2')
  expect(ban!.reason).toBe('作弊')
  expect(ban!.until! - Date.now()).toBeGreaterThan(47 * 3600_000)
  expect((await ask('PUT', '/u2/ban', { reason: '再次作弊', hours: null }))[0]).toBe(200)
  expect(await sanctionsOf(env.DB, 'u2')).toEqual({ ban: { reason: '再次作弊', until: null } })
  for (let i = 0; i < 2; i++) expect((await ask('DELETE', '/u2/ban'))[0]).toBe(200)
  expect(await sanctionsOf(env.DB, 'u2')).toEqual({})
  expect(asked).toEqual(Array(4).fill(['sanctioned', 'u2']))
  expect(await logged('u2')).toEqual([
    ['winter', 'unban', '乙（player）', 'ok'],
    ['winter', 'ban', '乙（player）：永久，再次作弊', 'ok'],
    ['winter', 'ban', '乙（player）：2 天，作弊', 'ok'],
  ])
})
test('what is over holds no more', async () => {
  await ask('PUT', '/u2/mute', { reason: '刷屏', hours: 1 })
  expect(Object.keys(await sanctionsOf(env.DB, 'u2'))).toEqual(['mute'])
  db.exec('UPDATE weat_sanctions SET until = 1')
  expect(await sanctionsOf(env.DB, 'u2')).toEqual({})
})

test('things and coins are changed by the world, with one line of the log for each run', async () => {
  const change = { do: 'coins', n: -5 }
  expect(await ask('POST', '/u2/changes', { run: 'r1', change })).toEqual([200, { result: 'ok' }])
  await ask('POST', '/u2/changes', { run: 'r1', change })
  expect(asked[0]).toEqual(['change', 'r1', 'u2', change])
  result = 'coins'
  expect(await ask('POST', '/u2/changes', { run: 'r2', change })).toEqual([409, { result: 'coins' }])
  for (const wrong of [{ change }, { run: 'r3', change: { do: 'coins', n: 0 } }, { run: 'r3', change: { do: 'move', to: 'nowhere' } }]) expect((await ask('POST', '/u2/changes', wrong))[0]).toBe(400)
  expect(await logged('u2')).toEqual([
    ['winter', 'coins', '乙（player）：−5', 'coins'],
    ['winter', 'coins', '乙（player）：−5', 'ok'],
  ])
})

test('one who is not there is not put out, and nothing is written down', async () => {
  isOnline = false
  expect(await ask('POST', '/u2/kick')).toEqual([409, { result: 'away' }])
  expect(asked).toEqual([])
  isOnline = true
  expect((await ask('POST', '/u2/kick'))[0]).toBe(200)
  expect(asked).toEqual([['putOut', 'u2', { code: 'kicked' }]])
  expect(await logged('u2')).toEqual([['winter', 'kick', '乙（player）', 'ok']])
})

// ── What the world writes down ──

const DAY = 86_400_000
const sqlOf = (db: DatabaseSync): Sql => ({ exec: (query, ...args) => ({ toArray: () => db.prepare(query).all(...args) as Record<string, unknown>[] }) })
/** (`exec` runs as it is called in the Durable Object, whether or not what comes of it is read.) */
const eager = (db: DatabaseSync): Sql => ({ exec: (query, ...args) => { const all = sqlOf(db).exec(query, ...args).toArray(); return { toArray: () => all } } })

const ALL = { from: 0, to: Number.MAX_SAFE_INTEGER }
test('what comes in and goes out is kept with what it was for, page by page, and no longer than it should be', () => {
  const kept = new DatabaseSync(':memory:')
  const now = 200 * DAY
  const history = new History(eager(kept), now)
  history.write([{ id: 'a', at: now - 100 * DAY, is: 'coins', coins: 9, by: { why: 'found' } }, { id: 'a', at: now, is: 'coins', coins: 7, by: { why: 'errand' } }, { id: 'a', at: now, is: 'coins', coins: -4, by: { why: 'surgery' } }])
  history.write([{ id: 'a', at: now, is: 'felled', who: { id: 'b', name: 'b' } }, { id: 'b', at: now, is: 'coins', coins: 1, by: { why: 'found' } }])
  expect(history.coinsOf('a', { from: now - DAY, to: now + 1 })).toEqual({ earned: 7, spent: 4 })
  expect(history.notesOf('a', 'lives', ALL)).toEqual({ rows: [{ no: 4, at: now, is: 'felled', who: { id: 'b', name: 'b' } }], total: 1 })
  history.write(Array.from({ length: HISTORY_PAGE }, () => ({ id: 'a', at: now, is: 'coins', coins: 1, by: { why: 'work' } }) as const))
  const first = history.notesOf('a', 'coins', ALL)
  expect(history.notesOf('a', 'coins', { from: now - DAY, to: now })).toEqual({ rows: [], total: 0 })
  expect([first.rows.length, first.total]).toEqual([HISTORY_PAGE, HISTORY_PAGE + 3])
  expect(history.notesOf('a', 'coins', ALL, 2).rows.map((n) => n.is === 'coins' && n.coins)).toEqual([-4, 7, 9])
  expect(new History(eager(kept), now).notesOf('a', 'coins', ALL, 2).rows).toHaveLength(2)
})
test('a visit goes on over a short break on the same device, and is counted on each day it was', () => {
  const kept = new DatabaseSync(':memory:')
  const at = 100 * DAY + DAY - 60_000
  const history = new History(eager(kept), at)
  history.came('a', 'Windows · Chrome', at)
  history.went('a', at + 30_000)
  history.came('a', 'Windows · Chrome', at + 60_000)
  history.seen(at + 120_000)
  expect(history.visitsOf('a')).toEqual([{ device: 'Windows · Chrome', cameAt: at, seenAt: at + 120_000 }])
  history.came('a', 'iPhone · Safari', at + 180_000)
  history.went('a', at + 180_000)
  expect(history.visitsOf('a').map((v) => v.device)).toEqual(['iPhone · Safari', 'Windows · Chrome'])
  expect(history.lastVisits().get('a')!.device).toBe('iPhone · Safari')
  expect(history.activeOn(100, 0)).toEqual({ 100: 1, 101: 1 })
  expect(history.activeOn(100, -60)).toEqual({ 100: 1 })
  // (A player's last visit is kept however long ago it was.)
  expect(new History(eager(kept), at + 300 * DAY).visitsOf('a').map((v) => v.device)).toEqual(['iPhone · Safari'])
})
test('of a browser only what it is and runs on is kept', () => {
  expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36')).toBe('Windows · Chrome')
  expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1')).toBe('iPhone · Safari')
  expect(deviceOf('')).toBe('未知设备')
})
