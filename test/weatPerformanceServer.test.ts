// What the server measures of itself as it runs Weat's world (worker/weatMeter.ts), who may read it (worker/weatPerformance.ts),
// and what Cloudflare tells of the account (worker/cloudflareUsage.ts), over Node's own SQLite and answers made up here.

import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CloudflareUsage, Performance } from '@/weat/performance'
import type { User } from '../worker/auth'
import { Meter, type Watched } from '../worker/weatMeter'
import { handleWeatPerformance } from '../worker/weatPerformance'
import { d1, migrated } from './d1'

const START = Date.parse('2026-12-24T10:00:00Z')
beforeEach(() => void vi.useFakeTimers({ now: START, toFake: ['Date', 'setTimeout', 'clearTimeout', 'performance'] }))
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()))

function made(local = true, db = new DatabaseSync(':memory:')) {
  const site = migrated()
  const counts = { players: 2, robots: 30, cars: 9, lying: 4, squares: 100 }
  const exec = (sql: string, ...args: never[]) => {
    const rows = db.prepare(sql).all(...args)
    return { one: () => rows[0], toArray: () => rows }
  }
  const meter = new Meter({ sql: { exec, databaseSize: 4096 }, counts: () => counts, parts: () => [3], local: local ? { db: d1(site) } : null } as unknown as Watched)
  const rows = (step: number) => db.prepare('SELECT at, sample FROM performance WHERE step = ? ORDER BY at').all(step).map((r) => ({ at: r.at as number, ...JSON.parse(r.sample as string) }))
  /** Ticks for so many seconds, each taking `ms`. */
  const run = async (s: number, ms = 3) => {
    for (let i = 0; i < s * 10; i++) {
      meter.begin()
      vi.advanceTimersByTime(ms)
      meter.did('world')
      meter.end()
      await vi.advanceTimersByTimeAsync(100 - ms)
    }
  }
  return { meter, run, rows, db, site, counts }
}

describe('the meter', () => {
  it('tells of the last minutes by five seconds, and keeps each minute as one row', async () => {
    const { meter, run, rows, site } = made()
    await run(30)
    site.exec("INSERT INTO weat_shops (id) VALUES ('test-a'), ('test-b')")
    meter.heard(10)
    meter.sent(1000)
    await run(35)
    const live = await meter.tell(null)
    expect(live).toMatchObject({ isRunning: true, startedAt: START, counts: { players: 2 }, heap: null, size: 4096 })
    expect(live.points).toHaveLength(12)
    expect(live.points[0]).toMatchObject({ at: START, p50: 3, p95: 3, over: 0, players: 2, robots: 30 })
    expect(live.points[0].s).toBeCloseTo(4.9)
    // (Two shops, and a row of the audit log for each: migrations/0032.)
    expect(live.all).toMatchObject({ heard: 1, heardBytes: 10, sent: 1, sentBytes: 1000, d1Rows: 4, stalls: 0 })
    expect(live.events).toEqual([{ at: START, kind: 'start' }])
    expect(rows(60_000)).toHaveLength(1)
    expect(rows(60_000)[0]).toMatchObject({ at: START, ticks: { 3: 600 }, heard: 1 })
  })
  it('notes a stop, what the tick before it took, and an error, each with the parts of the land played on then', async () => {
    const { meter, run } = made()
    await run(1)
    meter.begin()
    vi.advanceTimersByTime(700)
    meter.did('save')
    meter.end()
    await run(6)
    meter.failed('weather', new Error('no answer'))
    const { all, events } = await meter.tell(null)
    expect(all).toMatchObject({ stalls: 1, gapMs: 700, maxMs: 700 })
    expect(events.slice(1)).toEqual([
      { at: START + 1700, kind: 'stall', ms: 700, took: { world: 0, save: 700, send: 0, hear: 0, land: 0 }, parts: [3] },
      { at: expect.any(Number), kind: 'error', where: 'weather', text: 'Error: no answer', stack: expect.stringMatching(/weatPerformanceServer\.test\.ts:\d+/), parts: [3] },
    ])
  })
  it('notes what took the time between two ticks, and by which code it was begun; and tells all of it for the repair', async () => {
    const { meter, run } = made()
    meter.runs('c1')
    await run(1)
    meter.spent('land', 650)
    meter.spent('hear', 3)
    vi.advanceTimersByTime(660)
    await run(130)
    meter.failed('luck', 'no')
    const events = meter.events(START)
    expect(events.map((e) => e.kind)).toEqual(['start', 'stall', 'error'])
    expect(events[0]).toMatchObject({ commit: 'c1' })
    expect(events[1]).toMatchObject({ ms: 760, took: { land: 650, hear: 3 } })
    expect(meter.events(START + 60_000).map((e) => e.kind)).toEqual(['error'])
  })
  it('stands still with the world: what was not kept yet is, and the time between counts for nothing', async () => {
    const { meter, run, rows } = made()
    await run(8)
    meter.stop()
    await vi.advanceTimersByTimeAsync(3 * 3_600_000)
    expect(await meter.tell(null)).toMatchObject({ isRunning: false, points: [] })
    await run(6)
    meter.stop()
    await vi.advanceTimersByTimeAsync(0)
    expect(rows(60_000).map((r) => [r.at, Math.round(r.s), r.gapMs])).toEqual([[START, 8, 100], [START + 8000 + 3 * 3_600_000, 6, 100]])
    expect((await meter.tell('1d')).all).toMatchObject({ stalls: 0, gapMs: 100 })
  })
  it('keeps each hour as one, once it is over, and forgets the minutes of long ago', async () => {
    const { meter, run, rows, db } = made()
    const old = START - 3 * 86_400_000
    db.prepare('INSERT INTO performance VALUES (60000, ?, ?)').run(old, JSON.stringify({ ...JSON.parse('{}'), at: old, s: 1, ticks: { 5: 10 }, events: [], heap: null, d1Rows: null }))
    await run(130)
    expect(rows(3_600_000).map((r) => r.at)).toEqual([old])
    expect(rows(60_000).map((r) => r.at)).not.toContain(old)
    meter.stop()
    await vi.advanceTimersByTimeAsync(3_600_000)
    await run(65)
    expect(rows(3_600_000).map((r) => [r.at, r.ticks[3]])).toEqual([[old, undefined], [START, 1300]])
    // (The hours that are over, and the minutes since.)
    const { points } = await meter.tell('30d')
    expect(points.map((p) => p.at)).toHaveLength(2)
    // (Of a time that is over, what was in it alone.)
    const then = await meter.tell({ from: START, to: START + 600_000 })
    expect(then).toMatchObject({ from: START, to: START + 600_000, stepMs: 60_000 })
    expect(then.points).toHaveLength(3)
    expect(then.events.map((e) => e.kind)).toEqual(['start'])
    expect((await meter.tell('30d')).all.s).toBeGreaterThan(190)
  })
  it('on Cloudflare knows a tick’s time by a timer after it, and asks for nothing', async () => {
    const { meter, run, site } = made(false)
    site.exec("INSERT INTO weat_shops (id) VALUES ('test-a')")
    await run(6, 0)
    const { all } = await meter.tell(null)
    expect(all).toMatchObject({ d1Rows: null, heap: null })
    expect(all.p50).toBeLessThan(2)
  })
})

const user = (username: string): User => ({ id: username, username, name: username, chips: 0, totalChips: 0, claims: 0 })
const world = { now: START, points: [], events: [] }
const env = (more: object) => ({ DB: d1(migrated()), ACCOUNT_ID: 'a1', WEAT_AREAS: { getByName: (name: string) => ({ performance: async (range: string) => ({ ...world, name, range }) }) }, ...more }) as unknown as Parameters<typeof handleWeatPerformance>[1]
const call = async (by: User, path: string, e: ReturnType<typeof env>, headers = {}) => {
  const r = (await handleWeatPerformance(new Request(`http://x/api/weat/performance${path}`, { headers }), e, by))!
  return { status: r.status, json: (await r.json()) as Performance & CloudflareUsage & { range: string } }
}

describe('the request', () => {
  it('is an admin’s alone', async () => {
    for (const path of ['', '/cloudflare']) expect((await call(user('player'), path, env({ DEV_ORIGINS: 'x' }))).status, path).toBe(403)
    expect((await call(user('winter'), '?time=1y', env({ DEV_ORIGINS: 'x' }))).status).toBe(400)
  })
  it('says where the server runs', async () => {
    expect((await call(user('winter'), '?time=1d', env({ DEV_ORIGINS: 'x' }), { 'CF-Ray': '1' })).json).toMatchObject({ platform: 'local', deployedAt: null, range: '1d' })
    const site = env({ SUPER_ADMIN_ID: 'winter', VERSION: { id: 'v', tag: '', timestamp: '2026-12-24T00:00:00Z' } })
    expect((await call(user('winter'), '', site, { 'CF-Ray': '1' })).json).toMatchObject({ platform: 'cloudflare', deployedAt: '2026-12-24T00:00:00Z' })
    expect((await call(user('winter'), '', site)).json.platform).toBe('local')
  })
})

describe('the account’s quotas', () => {
  const H = (h: number) => ({ datetimeHour: new Date(START + h * 3_600_000).toISOString() })
  const answers: Record<string, object[]> = {
    workersInvocationsAdaptive: [{ sum: { requests: 500 }, dimensions: { ...H(-12), eventType: 'fetch' } }, { sum: { requests: 100 }, dimensions: { ...H(-1), eventType: 'fetch' } }, { sum: { requests: 9000 }, dimensions: { ...H(0), eventType: 'websocket' } }],
    durableObjectsInvocationsAdaptiveGroups: [{ sum: { requests: 2000 }, dimensions: { ...H(0), type: 'websocketMessage' } }, { sum: { requests: 7 }, dimensions: { ...H(-5), type: 'fetch' } }],
    durableObjectsPeriodicGroups: [{ sum: { duration: 130.5, rowsRead: 5, rowsWritten: 60, inboundWebsocketMsgCount: 200 }, dimensions: H(0) }],
    durableObjectsSqlStorageGroups: [{ max: { storedBytes: 900 }, dimensions: { ...H(-1), namespaceId: 'n' } }, { max: { storedBytes: 800 }, dimensions: { ...H(0), namespaceId: 'n' } }, { max: { storedBytes: 50 }, dimensions: { ...H(-9), namespaceId: 'm' } }],
    d1StorageAdaptiveGroups: [],
  }
  it('are told of today, each by itself; what fails alone is not', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (_: string, { body, headers }: { body: string; headers: Record<string, string> }) => {
      const { query } = JSON.parse(body) as { query: string }
      expect(headers.Authorization).toBe('Bearer t')
      asked.push(query)
      const dataset = query.match(/rows: (\w+)/)![1]
      if (dataset.startsWith('d1Analytics')) return Response.json({ data: null, errors: [{ message: 'unknown field' }] })
      if (query.includes('name: "city"')) return Response.json({ data: { viewer: { accounts: [{ rows: [{ sum: { cpuTime: 5000, exceededMemoryErrors: 1, exceededCpuErrors: 0, fatalInternalErrors: 0 }, quantiles: { memoryUsageBytesP50: 7 }, max: { memoryUsageBytes: 9 }, dimensions: { datetimeFifteenMinutes: H(0).datetimeHour, actorMemoryMb: '0' } }] }] } }, errors: null })
      return Response.json({ data: { viewer: { accounts: [{ rows: answers[dataset] }] } }, errors: null })
    })
    const on = env({ DEV_ORIGINS: 'x', CLOUDFLARE_ANALYTICS_TOKEN: 't' })
    const { json } = await call(user('winter'), '/cloudflare', on)
    expect(json.trouble).toBeNull()
    expect(json.usage).toEqual({
      requests: { used: 100, lately: 100 },
      objectRequests: { used: 117, lately: 110 },
      objectDuration: { used: 130.5, lately: 130.5 },
      objectRowsRead: { used: 5, lately: 5 },
      objectRowsWritten: { used: 60, lately: 60 },
      objectStorage: { used: 850, lately: 0 },
      d1RowsRead: null,
      d1RowsWritten: null,
      d1Storage: { used: 0, lately: 0 },
    })
    expect(json.world).toEqual({ memory: [{ at: START, p50: 7, max: 9 }], memoryMost: 134217728, cpuMs: 5, overMemory: 1, overCpu: 0, failed: 0 })
    // (Asked once for some minutes.)
    await call(user('winter'), '/cloudflare', on)
    expect(asked).toHaveLength(7)
  })
  it('are not, without a token, or with one that is refused', async () => {
    vi.setSystemTime(START + 3_600_000)
    expect((await call(user('winter'), '/cloudflare', env({ DEV_ORIGINS: 'x' }))).json).toEqual({ trouble: 'token' })
    vi.stubGlobal('fetch', async () => Response.json({ errors: [{ message: 'Authentication error' }] }, { status: 401 }))
    expect((await call(user('winter'), '/cloudflare', env({ DEV_ORIGINS: 'x', CLOUDFLARE_ANALYTICS_TOKEN: 't' }))).json).toMatchObject({ trouble: 'refused', world: null })
  })
})
