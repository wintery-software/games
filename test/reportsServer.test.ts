// The reports of problems (worker/reports.ts) and the admins who read them (worker/admin.ts) on the migrations, over
// a D1 made of Node's own SQLite.

import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

import { beforeEach, describe, expect, test } from 'vitest'

import { handleAdmin } from '../worker/admin'
import type { AuthEnv, User } from '../worker/auth'
import { handleReports } from '../worker/reports'
import { REPORTS_A_DAY_MAX, REPORT_TEXT_MAX, type ReportFacts, type ReportRead } from '@/shared/report'

function d1(db: DatabaseSync) {
  const statement = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => statement(sql, a),
    first: async <T>() => (db.prepare(sql).get(...(args as never[])) ?? null) as T | null,
    all: async <T>() => ({ results: db.prepare(sql).all(...(args as never[])) as T[] }),
    run: async () => (db.prepare(sql).run(...(args as never[])), { success: true }),
  })
  return { prepare: (sql: string) => statement(sql) }
}

const player: User = { id: 'u1', name: '甲', chips: 0, claims: 0 }
const reader: User = { id: 'u2', name: '乙', chips: 0, claims: 0 }
const other: User = { id: 'u3', name: '丙乙', chips: 0, claims: 0 }
let env: AuthEnv

beforeEach(() => {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'))
  for (const u of [player, reader, other]) db.prepare('INSERT INTO users (id, name, created) VALUES (?, ?, 0)').run(u.id, u.name)
  db.prepare('INSERT INTO admins (user_id, added_at) VALUES (?, 0)').run(reader.id)
  env = { DB: d1(db) } as unknown as AuthEnv
})

const facts: ReportFacts = { game: { screen: '/flash/orbox-b/', level: 3 }, device: { platform: 'iOS' }, settings: {}, frames: null, errors: [] }

const call = async (user: User | null, method: string, path = '', body?: unknown, ip = '1.2.3.4') => {
  const r = await handleReports(
    new Request(`http://x/api/reports${path}`, { method, headers: { 'CF-Connecting-IP': ip }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }),
    env,
    user,
  )
  return { status: r!.status, json: (await r!.json().catch(() => null)) as Record<string, unknown> }
}

describe('reports', () => {
  test('sent by anyone, signed in or not, read back by a reader alone, newest first', async () => {
    expect((await call(player, 'POST', '', { screen: '/flash/orbox-b/', kinds: ['lag', 'nonsense', 'lag'], text: '  卡\u0007住了 ', facts })).status).toBe(200)
    expect((await call(null, 'POST', '', { screen: '/cards/doudizhu/', kinds: [], text: '出牌没反应', facts })).status).toBe(200)
    expect((await call(player, 'GET')).status).toBe(403)
    expect((await call(null, 'GET')).status).toBe(401)
    const { json } = await call(reader, 'GET')
    const reports = json.reports as ReportRead[]
    expect(reports.map((r) => r.screen)).toEqual(['/cards/doudizhu/', '/flash/orbox-b/'])
    expect(reports[0].user).toBeNull()
    expect(reports[1]).toMatchObject({ kinds: ['lag'], text: '卡住了', user: { id: player.id, name: '甲' }, isDone: false, facts })
  })

  test('one that says nothing, or is too big, is refused', async () => {
    expect((await call(player, 'POST', '', { screen: '/x/', kinds: [], text: '  ', facts })).status).toBe(400)
    expect((await call(player, 'POST', '', { screen: '/x/', kinds: ['lag'] })).status).toBe(400)
    expect((await call(player, 'POST', '', 'not json')).status).toBe(400)
    expect((await call(player, 'POST', '', { screen: '/x/', kinds: ['lag'], text: '', facts: { ...facts, big: 'x'.repeat(40_000) } })).status).toBe(400)
    await call(player, 'POST', '', { screen: '/x/', kinds: [], text: '字'.repeat(REPORT_TEXT_MAX + 50), facts })
    const [r] = (await call(reader, 'GET')).json.reports as ReportRead[]
    expect([...r.text].length).toBe(REPORT_TEXT_MAX)
  })

  test('marked dealt with, and left out of those still open', async () => {
    await call(player, 'POST', '', { screen: '/a/', kinds: ['sound'], text: '', facts })
    await call(player, 'POST', '', { screen: '/b/', kinds: ['sound'], text: '', facts })
    const [b, a] = (await call(reader, 'GET')).json.reports as ReportRead[]
    expect((await call(player, 'POST', `/${a.id}`, { isDone: true })).status).toBe(403)
    expect((await call(reader, 'POST', `/${a.id}`, { isDone: true })).status).toBe(200)
    expect(((await call(reader, 'GET', '?open=1')).json.reports as ReportRead[]).map((r) => r.id)).toEqual([b.id])
    expect(((await call(reader, 'GET', `?before=${b.id}`)).json.reports as ReportRead[]).map((r) => [r.id, r.isDone])).toEqual([[a.id, true]])
  })

  test('at most REPORTS_A_DAY_MAX a day from one account, or one address signed out', async () => {
    for (let i = 0; i < REPORTS_A_DAY_MAX; i++) await call(null, 'POST', '', { screen: '/x/', kinds: ['lag'], text: '', facts })
    expect((await call(null, 'POST', '', { screen: '/x/', kinds: ['lag'], text: '', facts })).status).toBe(429)
    expect((await call(null, 'POST', '', { screen: '/x/', kinds: ['lag'], text: '', facts }, '5.6.7.8')).status).toBe(200)
    expect((await call(player, 'POST', '', { screen: '/x/', kinds: ['lag'], text: '', facts })).status).toBe(200)
  })

  test('on a local server the rank is the name: root, admin…, or a player; the admins table is not asked', async () => {
    env = { ...env, DEV_ORIGINS: 'http://localhost:4321' }
    const as = (name: string): User => ({ id: `dev-${name}`, name, chips: 0, claims: 0 })
    expect((await call(as('root'), 'GET')).status).toBe(200)
    expect((await call(as('admin2'), 'GET')).status).toBe(200)
    expect((await call(as('Admin'), 'GET')).status).toBe(200)
    expect((await call(as('tester'), 'GET')).status).toBe(403)
    expect((await call(reader, 'GET')).status).toBe(403)
  })
})

const admin = async (user: User, method: string, path = '', body?: unknown) => {
  const r = await handleAdmin(new Request(`http://x/api/admin${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), env, user)
  return { status: r!.status, json: (await r!.json().catch(() => null)) as Record<string, unknown> }
}

describe('admins', () => {
  test('the super admin is always one, in no table, and only it names and removes the admins', async () => {
    env = { ...env, SUPER_ADMIN_ID: ` ${player.id} ` } as unknown as AuthEnv
    expect((await admin(player, 'GET')).json).toMatchObject({ isAdmin: true, isSuper: true, superAdmin: { id: player.id, name: '甲' }, admins: [{ id: reader.id }] })
    expect((await admin(reader, 'GET')).json).toMatchObject({ isAdmin: true, isSuper: false, superAdmin: { id: player.id } })
    expect((await admin(other, 'GET')).json).toMatchObject({ isAdmin: false, admins: [] })
    expect((await call(player, 'GET')).status).toBe(200)
    // An admin may not name, remove or find.
    expect((await admin(reader, 'GET', '/users?q=丙')).status).toBe(403)
    expect((await admin(reader, 'POST', '/admins', { id: other.id })).status).toBe(403)
    expect((await admin(reader, 'DELETE', `/admins/${player.id}`)).status).toBe(403)
    const { json } = await admin(player, 'GET', '/users?q=乙')
    expect((json.users as { id: string; isAdmin: boolean }[]).map((u) => [u.id, u.isAdmin])).toEqual([[reader.id, true], [other.id, false]])
    expect(((await admin(player, 'GET', `/users?q=${player.id}`)).json.users as { isSuper: boolean }[])[0].isSuper).toBe(true)
    expect(((await admin(player, 'GET', '/users?q=%25')).json.users as unknown[]).length).toBe(0)
    expect((await admin(player, 'POST', '/admins', { id: 'nobody' })).status).toBe(404)
    expect((await admin(player, 'POST', '/admins', { id: other.id })).status).toBe(200)
    expect((await call(other, 'GET')).status).toBe(200)
    expect((await admin(player, 'DELETE', `/admins/${reader.id}`)).status).toBe(200)
    expect((await call(reader, 'GET')).status).toBe(403)
    // Removing the super admin from the table changes nothing: it is in none.
    expect((await admin(player, 'DELETE', `/admins/${player.id}`)).status).toBe(200)
    expect((await admin(player, 'GET')).json).toMatchObject({ isSuper: true })
  })

  test('on a local server the ranks are the names, listed, and none is named or removed', async () => {
    env = { ...env, DEV_ORIGINS: 'http://localhost:4321' }
    const db = (env as unknown as { DB: ReturnType<typeof d1> }).DB
    for (const [id, name] of [['r', 'root'], ['a', 'admin1']]) await db.prepare('INSERT INTO users (id, name, created) VALUES (?, ?, 1)').bind(id, name).run()
    const root: User = { id: 'r', name: 'root', chips: 0, claims: 0 }
    expect((await admin(root, 'GET')).json).toMatchObject({ isAdmin: true, isSuper: true, isDev: true, superAdmin: { id: 'r' }, admins: [{ id: 'a', name: 'admin1' }] })
    expect((await admin({ ...root, id: 'a', name: 'admin1' }, 'GET')).json).toMatchObject({ isAdmin: true, isSuper: false })
    expect((await admin(player, 'GET')).json).toMatchObject({ isAdmin: false })
    expect((await admin(root, 'POST', '/admins', { id: player.id })).status).toBe(409)
    expect(((await admin(root, 'GET', '/users?q=admin')).json.users as { isAdmin: boolean }[]).map((u) => u.isAdmin)).toEqual([true])
  })

  test('without SUPER_ADMIN_ID there is no super admin, and the admins still read', async () => {
    expect((await admin(player, 'GET')).json).toMatchObject({ isAdmin: false })
    expect((await admin(reader, 'GET')).json).toMatchObject({ isAdmin: true, isSuper: false, superAdmin: null })
    expect((await admin(reader, 'POST', '/admins', { id: other.id })).status).toBe(403)
  })
})
