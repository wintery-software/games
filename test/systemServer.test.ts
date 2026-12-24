// What `system` may do and what is written down (worker/system.ts, worker/adminLog.ts, worker/weatGifts.ts), over a D1
// made of Node's own SQLite; and how things given find room (src/weat/gifts.ts).

import { beforeEach, expect, test, vi } from 'vitest'

import { d1, migrated } from './d1'

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }))

import { handleAdmin } from '../worker/admin'
import { handleAuth, type User } from '../worker/auth'
import { handleReports } from '../worker/reports'
import { SYSTEM_ID } from '../worker/system'
import { handleWeatGifts } from '../worker/weatGifts'
import { handleWeatTips } from '../worker/weatTips'
import type { LogEntry } from '@/shared/adminLog'
import { gearOf, kgOf, newStack, PACK_SLOTS, type GearKind, type Pack } from '@/weat/gear'
import { type Gift, giftsOf, giveTo } from '@/weat/gifts'
import { newStore } from '@/weat/home'
import { loadMost } from '@/weat/stats'
import { TIPS } from '@/weat/tips'

type Env = Parameters<typeof handleWeatGifts>[1] & { SUPER_ADMIN_ID?: string }
const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
const KEY = 'k'.repeat(40)
let env: Env
let db: ReturnType<typeof migrated>
/** What the world was asked, by area, and what it answers. */
let given: unknown[]
let answer: () => Promise<string>

beforeEach(() => {
  db = migrated()
  for (const u of [winter, player]) db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 0)').run(u.id, u.username, u.name)
  given = []
  answer = async () => 'ok'
  env = { DB: d1(db), DEV_ORIGINS: 'http://x', SYSTEM_KEY: KEY, WEAT_AREAS: { getByName: (area: string) => ({ change: (...a: unknown[]) => (given.push([area, ...a]), answer()) }) } } as unknown as Env
})
const status = async (r: Promise<Response | null>) => (await r)!.status
const log = async (user = winter) => ((await (await handleAdmin(new Request('http://x/api/admin/log'), env, user))!.json()) as { entries: LogEntry[] }).entries
const told = async () => (await log()).map(({ user, task, detail, result }) => [user.username, task, detail, result])
const give = (body: object, key: string | null = KEY) =>
  handleWeatGifts(new Request('http://x/api/weat/gifts', { method: 'POST', headers: key ? { Authorization: `Bearer ${key}` } : {}, body: JSON.stringify({ run: 'r1', to: 'player', things: [{ kind: 'bandage', n: 3 }], ...body }) }), env)

test('system has no way in, and is made no admin', async () => {
  const dev = handleAuth(new Request('http://x/api/auth/dev', { method: 'POST', body: JSON.stringify({ username: 'system' }) }), env)
  expect(await status(dev)).toBe(400)
  expect(db.prepare('SELECT COUNT(*) AS n FROM sessions').get()!.n).toBe(0)
  const site = { ...env, DEV_ORIGINS: undefined, SUPER_ADMIN_ID: winter.id } as unknown as Env
  const name = (id: string) => status(handleAdmin(new Request('http://x/api/admin/admins', { method: 'POST', body: JSON.stringify({ id }) }), site, winter))
  expect(await name(SYSTEM_ID)).toBe(404)
  const found = await (await handleAdmin(new Request('http://x/api/admin/users?q=system'), site, winter))!.json()
  expect(found).toEqual({ users: [] })
})

test('what admins do is written down with it, once, and nothing that was not done', async () => {
  const site = { ...env, DEV_ORIGINS: undefined, SUPER_ADMIN_ID: winter.id } as unknown as Env
  const admins = (method: string, path = '', body?: object) => status(handleAdmin(new Request(`http://x/api/admin/admins${path}`, { method, body: body && JSON.stringify(body) }), site, winter))
  expect(await admins('POST', '', { id: player.id })).toBe(200)
  expect(await admins('POST', '', { id: player.id })).toBe(200)
  expect(await admins('DELETE', `/${player.id}`)).toBe(200)
  expect(await admins('DELETE', `/${player.id}`)).toBe(200)
  expect(await admins('POST', '', { id: 'none' })).toBe(404)
  const tips = (texts: string[], version: number) => status(handleWeatTips(new Request('http://x/api/weat/tips', { method: 'PUT', body: JSON.stringify({ tips: { source: texts.map((text) => ({ text, isSynced: text !== '五' && text !== '四' })), own: {} }, version }) }), env, winter))
  expect(await tips(['一', '二'], 0)).toBe(200)
  expect(await tips(['二', '三', '四'], 1)).toBe(200)
  expect(await tips(['五'], 1)).toBe(409)
  db.prepare("INSERT INTO reports (id, user_id, screen, kinds, text, facts, network, created_at) VALUES (7, 'u2', '/', '[]', '', '{}', '{}', 0)").run()
  const done = (isDone: boolean, id = 7) => status(handleReports(new Request(`http://x/api/reports/${id}`, { method: 'POST', body: JSON.stringify({ isDone }) }), env, winter))
  expect([await done(true), await done(true), await done(true, 8)]).toEqual([200, 200, 404])
  expect(await told()).toEqual([
    ['winter', 'reportDone', '反馈 7', 'ok'],
    ['winter', 'tips', '简体中文：新增 2 条，删除 1 条', 'ok'],
    ['winter', 'tips', `简体中文：新增 2 条，删除 ${TIPS['zh-CN'].length} 条`, 'ok'],
    ['winter', 'adminRemoved', '乙（player）', 'ok'],
    ['winter', 'adminAdded', '乙（player）', 'ok'],
  ])
  expect((await handleAdmin(new Request('http://x/api/admin/log'), env, player))!.status).toBe(403)
})

test('a script gives things by its key alone, on a local server alone', async () => {
  expect(await status(give({}, null))).toBe(403)
  expect(await status(give({}, 'wrong'))).toBe(403)
  expect(await status(give({ to: 'nobody' }))).toBe(404)
  expect(await status(give({ things: [{ kind: 'bandage', n: 0 }] }))).toBe(400)
  const all = env
  env = { ...all, SYSTEM_KEY: undefined } as unknown as Env
  expect(await status(give({}, 'undefined'))).toBe(403)
  env = { ...all, DEV_ORIGINS: undefined } as unknown as Env
  expect(await status(give({}))).toBe(404)
  env = all
  expect(given).toEqual([])
  expect(await told()).toEqual([])
  expect(await status(give({}))).toBe(200)
  expect(given).toEqual([['city', 'r1', player.id, { do: 'give', gifts: [{ kind: 'bandage', n: 3 }] }]])
  expect(await told()).toEqual([['system', 'gift', '乙（player）：绷带 × 3', 'ok']])
})

test('one giving is one row, however often it is asked for, and tells how it went', async () => {
  answer = () => Promise.reject(new Error('gone'))
  await expect(give({})).rejects.toThrow()
  expect((await told())[0][3]).toBeNull()
  answer = async () => 'room'
  expect(await status(give({}))).toBe(409)
  expect((await told())[0][3]).toBe('room')
  answer = async () => 'ok'
  expect(await status(give({}))).toBe(200)
  // (The same name for something else.)
  expect(await status(give({ things: [{ kind: 'bandage', n: 4 }] }))).toBe(409)
  expect(await told()).toEqual([['system', 'gift', '乙（player）：绷带 × 3', 'ok']])
  expect(given.length).toBe(3)
})

const NOW = Date.UTC(2026, 11, 24)
const someone = () => ({ pack: Array(PACK_SLOTS).fill(null) as Pack, store: newStore(), worn: {}, effects: {} })
const has = (pack: Pack, kind: GearKind) => pack.reduce((n, s) => n + (s?.kind === kind ? s.n : 0), 0)

test('a list of gifts is of things there are', () => {
  expect(giftsOf([{ kind: 'pistol', n: 1, q: 4 }, { kind: 'water', n: 2, q: 0 }])).toEqual([{ kind: 'pistol', n: 1, q: 4 }, { kind: 'water', n: 2 }])
  for (const no of [null, [], [{ kind: 'nothing', n: 1 }], [{ kind: 'pistol', n: 1.5 }], [{ kind: 'pistol', n: 1, q: 5 }], [{ kind: 'bandage', n: 1, q: 2 }]]) expect(giftsOf(no)).toBeNull()
})

test('things go into the pack while it is light, then into the cupboard at home, and a gun is full', () => {
  const p = someone()
  expect(giveTo(p, [{ kind: 'pistol', n: 1, q: 3 }, { kind: 'sledgehammer', n: 4 }], NOW)).toBe(true)
  const gun = p.pack.find((s) => s?.kind === 'pistol')!
  const g = gearOf('pistol')
  expect([gun.q, gun.loaded]).toEqual([3, g.is === 'gun' && g.holds])
  expect(has(p.pack, 'sledgehammer') + has(p.store.cupboard, 'sledgehammer')).toBe(4)
  expect(has(p.store.cupboard, 'sledgehammer')).toBeGreaterThan(0)
  expect(kgOf(p.pack)).toBeLessThanOrEqual(loadMost(p).value)
})

test('all of it is given or none', () => {
  const p = someone()
  p.pack.fill(newStack('knife', NOW))
  p.store.cupboard.fill(newStack('knife', NOW))
  p.store.cupboard[0] = null
  const was = structuredClone(p)
  const gifts: Gift[] = [{ kind: 'bandage', n: 1 }, { kind: 'splint', n: 1 }]
  expect(giveTo(p, gifts, NOW)).toBe(false)
  expect(p).toEqual(was)
  expect(giveTo(p, gifts.slice(1), NOW)).toBe(true)
  expect(has(p.store.cupboard, 'splint')).toBe(1)
})
