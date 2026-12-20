// The reports of problems (worker/reports.ts) on the migrations, over a D1 made of Node's own SQLite.

import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

import { beforeEach, describe, expect, test } from 'vitest'

import type { User } from '../worker/auth'
import { handleReports, type ReportsEnv } from '../worker/reports'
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
let env: ReportsEnv

beforeEach(() => {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'))
  for (const u of [player, reader]) db.prepare('INSERT INTO users (id, name, created) VALUES (?, ?, 0)').run(u.id, u.name)
  env = { DB: d1(db), REPORT_READERS: ` ${reader.id} ,other` } as unknown as ReportsEnv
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

  test('on a local server anyone signed in reads them', async () => {
    env = { ...env, REPORT_READERS: undefined, DEV_ORIGINS: 'http://localhost:4321' }
    expect((await call(player, 'GET')).status).toBe(200)
  })
})
