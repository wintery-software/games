// The nightly repair on the server (worker/weatRepairs.ts) and the errors it goes by (worker/errors.ts): who may do what, when it
// runs, what it may cost, and that nothing is put on the server before an admin says so.

import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import type { PerformanceEvent } from '@/weat/performance'
import type { RepairsNow } from '@/weat/repairs'
import type { User } from '../worker/auth'
import { errorsSince, handleErrors, keepProblem } from '../worker/errors'
import { handleWeatRepairs, isRepairer, REPAIRER } from '../worker/weatRepairs'
import { auditOf, d1, migrated, WHY } from './d1'

const NIGHT = Date.parse('2026-12-25T12:00:00Z')
const REV = 'a'.repeat(40)
const winter: User = { id: 'winter', username: 'winter', name: '甲乙', chips: 0, totalChips: 0, claims: 0 }
let db: ReturnType<typeof migrated>
let events: PerformanceEvent[]
let env: Parameters<typeof handleWeatRepairs>[1]
beforeEach(() => {
  vi.useFakeTimers({ now: NIGHT - 3_600_000, toFake: ['Date'] })
  db = migrated()
  db.prepare("INSERT INTO users (id, username, name, created_at) VALUES ('winter', 'winter', '甲乙', 0)").run()
  db.prepare('UPDATE weat_repair_plan SET since = ?').run(Date.now())
  events = []
  env = { DB: d1(db), DEV_ORIGINS: 'x', SUPER_ADMIN_ID: 'winter', REPAIR_KEY: 'k', WEAT_AREAS: { getByName: () => ({ events: async (from: number) => events.filter((e) => e.at >= from) }) } } as unknown as typeof env
})
afterEach(() => void vi.useRealTimers())

const call = async (by: User | typeof REPAIRER, method: string, path = '', body?: object, headers: Record<string, string> = WHY) => {
  const r = (await handleWeatRepairs(new Request(`http://x/api/weat/repairs${path}`, { method, headers, body: body && JSON.stringify(body) }), env, by))!
  return { status: r.status, json: r.headers.get('Content-Type')?.includes('json') ? await r.json() : null } as { status: number; json: any }
}
const next = async () => (await call(REPAIRER, 'POST', '/next', {})).json
const now = async () => (await call(winter, 'GET')).json as RepairsNow
const stalls = (at = Date.now(), world = 700) => events.push({ at: at - 1000, kind: 'stall', ms: world + 100, took: { world, save: 0, send: 0 } })
const done = (id: number, more: object = {}) => call(REPAIRER, 'POST', `/${id}/done`, { state: 'ready', cause: '因', change: '改', files: ['src/a.ts'], diff: '+a', checks: { isTyped: true, passed: 9, failed: 0, broken: [] }, rev: REV, usd: 1.5, ...more })

test('each may do their own: an admin, the script by its key, and no one on the site', async () => {
  const player: User = { ...winter, id: 'p', username: 'p' }
  expect([(await call(player, 'GET')).status, (await call(player, 'POST', '/run', {})).status]).toEqual([403, 403])
  expect([(await call(winter, 'POST', '/next', {})).status, (await call(winter, 'POST', '/1/done', {})).status]).toEqual([404, 404])
  expect([(await call(REPAIRER, 'POST', '/1', { act: 'approve' })).status, (await call(REPAIRER, 'PUT', '/plan', { isOn: true, usdADay: 50 })).status, (await call(REPAIRER, 'GET')).status]).toEqual([404, 404, 404])
  const by = (key?: string) => isRepairer(new Request('http://x', { headers: key ? { Authorization: `Bearer ${key}` } : {} }), env)
  expect([await by('k'), await by('other'), await by()]).toEqual([true, false, false])
  env.REPAIR_KEY = undefined
  expect(await by('undefined')).toBe(false)
  env.DEV_ORIGINS = undefined
  expect((await call(winter, 'GET')).status).toBe(404)
})

test('it runs once a night, and takes nothing up when nothing went wrong', async () => {
  stalls()
  expect(await next()).toEqual({ do: null })
  vi.setSystemTime(NIGHT + 20_000)
  events = []
  expect(await next()).toEqual({ do: null })
  expect(await now()).toMatchObject({ isOn: true, usdADay: 10, usdToday: 0, nextAt: NIGHT + 86_400_000, seenAt: NIGHT + 20_000, last: { begunAt: NIGHT + 20_000, endedAt: NIGHT + 20_000, found: 0, isAsked: false }, total: 0 })
  stalls()
  expect(await next()).toEqual({ do: null })
  // (Slept through, the night is made up for in the morning, once.)
  vi.setSystemTime(NIGHT + 86_400_000 + 5 * 3_600_000)
  stalls()
  expect(await next()).toMatchObject({ do: 'repair' })
})

test('the script itself may begin a run, by hand, and only one at a time', async () => {
  stalls()
  const { json } = await call(REPAIRER, 'POST', '/next', { isAsked: true })
  expect(json).toMatchObject({ do: 'repair', repair: { issue: { id: 'stall-world' } } })
  await done(json.repair.id)
  expect((await call(REPAIRER, 'POST', '/next', { isAsked: true })).json).toEqual({ do: null })
  expect((await now()).last).toMatchObject({ isAsked: true, found: 1 })
})

test('what it made waits for an admin, goes on the server at their word, and is an issue again only if it is met again', async () => {
  vi.setSystemTime(NIGHT)
  stalls()
  const { repair, usd, do: does } = await next()
  expect([does, usd, repair.issue.id, repair.state]).toEqual(['repair', 4, 'stall-world', 'making'])
  expect((await call(winter, 'POST', `/${repair.id}`, { act: 'approve' })).status).toBe(409)
  expect((await call(winter, 'POST', '/run', {})).status).toBe(409)
  expect((await done(repair.id, { rev: null })).status).toBe(400)
  expect((await done(repair.id)).status).toBe(200)
  expect(await next()).toEqual({ do: null })
  expect(await now()).toMatchObject({ usdToday: 1.5, last: { found: 1, usd: 1.5, endedAt: NIGHT }, rows: [{ state: 'ready', cause: '因', change: '改', files: ['src/a.ts'], hasDiff: true, checks: { passed: 9 }, rev: REV, usd: 1.5 }] })
  expect((await call(winter, 'POST', `/${repair.id}`, { act: 'approve' }, {})).status).toBe(400)
  expect((await call(winter, 'POST', `/${repair.id}`, { act: 'approve' })).status).toBe(200)
  expect(await next()).toMatchObject({ do: 'replace', repair: { id: repair.id, rev: REV } })
  vi.setSystemTime(NIGHT + 60_000)
  expect((await call(REPAIRER, 'POST', `/${repair.id}/done`, { state: 'live' })).status).toBe(200)
  expect((await now()).rows[0]).toMatchObject({ state: 'live', cause: '因', usd: 1.5 })
  // (What there was before does not count any more.)
  await call(winter, 'POST', '/run', {})
  expect(await next()).toEqual({ do: null })
  expect((await now()).last).toMatchObject({ isAsked: true, found: 0 })
  vi.setSystemTime(NIGHT + 120_000)
  stalls()
  await call(winter, 'POST', '/run', {})
  const again = await next()
  expect([again.repair.id !== repair.id, again.repair.issue.n]).toEqual([true, 1])
  const log = auditOf(db)
  expect(log).toContainEqual(['repair', 'repair', '停顿：世界运算', 'state', 'making', 'ready'])
  expect(log).toContainEqual(['winter', 'repair', '停顿：世界运算', 'state', 'ready', 'approved'])
  expect(log).toContainEqual(['winter', 'repair', '', 'run', null, 1])
  expect(db.prepare("SELECT DISTINCT source FROM audit_log WHERE actor = 'repair'").all()).toEqual([{ source: 'schedule' }])
})

test('no more is begun than may be, in number and in money; and what was broken off is said to be', async () => {
  vi.setSystemTime(NIGHT)
  for (const [i, where] of ['tick', 'save', 'luck', 'friends'].entries()) for (let n = 0; n <= i; n++) events.push({ at: NIGHT - 1000, kind: 'error', where, text: 'no' })
  const first = await next()
  expect(first.repair.issue.place).toBe('friends')
  // (Asks again without having told: broken off, and counted as dear as it may have been.)
  const second = await next()
  expect(second.repair.issue.place).toBe('luck')
  expect((await now()).rows.find((r) => r.id === first.repair.id)).toMatchObject({ state: 'unfixed', usd: 4 })
  await done(second.repair.id, { usd: 4 })
  const third = await next()
  expect([third.repair.issue.place, third.usd]).toEqual(['save', 2])
  await done(third.repair.id, { state: 'unfixed', told: '未找到原因', rev: null, diff: null, usd: 0.5 })
  expect(await next()).toEqual({ do: null })
  expect((await now()).last).toMatchObject({ found: 4, usd: 8.5, told: '每次最多处理 3 项，其余 1 项待下次处理' })
  vi.setSystemTime(NIGHT + 500)
  await call(winter, 'POST', '/run', {})
  await done((await next()).repair.id, { usd: 1 })
  expect(await next()).toEqual({ do: null })
  events.push({ at: NIGHT - 500, kind: 'error', where: 'weather', text: 'no' })
  vi.setSystemTime(NIGHT + 1000)
  await call(winter, 'POST', '/run', {})
  expect(await next()).toEqual({ do: null })
  expect((await now()).last).toMatchObject({ told: '已达每日费用上限，其余 1 项待下次处理' })
})

test('what cannot be found is said to be so, and never asked about; what is dropped stays so until it is wanted', async () => {
  vi.setSystemTime(NIGHT)
  events.push({ at: NIGHT - 1000, kind: 'stall', ms: 900, took: { world: 5, save: 0, send: 0 } })
  expect(await next()).toEqual({ do: null })
  const [unknown] = (await now()).rows
  expect(unknown).toMatchObject({ state: 'unfixed', told: '耗时不在已测量的环节内，无法定位代码' })
  expect((await call(winter, 'POST', `/${unknown.id}`, { act: 'again' })).status).toBe(409)
  stalls()
  vi.setSystemTime(NIGHT + 1000)
  await call(winter, 'POST', '/run', {})
  const { repair } = await next()
  await done(repair.id)
  expect((await call(winter, 'POST', `/${repair.id}`, { act: 'drop' })).status).toBe(200)
  vi.setSystemTime(NIGHT + 86_400_000)
  stalls()
  expect(await next()).toEqual({ do: null })
  expect((await call(winter, 'POST', `/${repair.id}`, { act: 'again' })).status).toBe(200)
  vi.setSystemTime(NIGHT + 86_400_000 + 1000)
  await call(winter, 'POST', '/run', {})
  expect((await next()).repair).toMatchObject({ id: repair.id, cause: null, rev: null, hasDiff: false })
})

test('it is set by an admin, and off it runs only when asked', async () => {
  expect((await call(winter, 'PUT', '/plan', { isOn: false, usdADay: 7 })).status).toBe(400)
  expect((await call(winter, 'PUT', '/plan', { isOn: false, usdADay: 5 })).status).toBe(200)
  vi.setSystemTime(NIGHT + 1000)
  stalls()
  expect(await next()).toEqual({ do: null })
  expect(await now()).toMatchObject({ isOn: false, usdADay: 5, nextAt: null, last: null })
  // (On again, it does not make up for what was before.)
  await call(winter, 'PUT', '/plan', { isOn: true, usdADay: 10 })
  expect(await next()).toEqual({ do: null })
  expect(auditOf(db)).toEqual([
    ['winter', 'repair', '', 'isOn', 1, 0],
    ['winter', 'repair', '', 'usdADay', 10, 5],
    ['winter', 'repair', '', 'isOn', 0, 1],
    ['winter', 'repair', '', 'usdADay', 5, 10],
  ])
})

test('what a page met is kept without what is a player’s, and goes to the repair without their name', async () => {
  const tell = async (body: unknown, more: object = {}) => (await handleErrors(new Request('http://x/api/errors', { method: 'POST', body: JSON.stringify(body) }), { ...env, ...more }))!.status
  const one = { place: '/weat/', text: 'TypeError: winter fell at 12.5, 7', stack: 'x\n at a (http://x/_astro/a.js:1:2)', n: 1 }
  expect([await tell(one), await tell({ ...one, n: 9 }), await tell({ ...one, text: 3 }), await tell({ ...one, stack: 'x'.repeat(20_000) }), await tell(one, { DEV_ORIGINS: undefined })]).toEqual([200, 200, 400, 400, 404])
  await keepProblem(env, 'server', 'world', new TypeError('fits is not a function'))
  expect(db.prepare('SELECT side, place, text, stack, n FROM errors ORDER BY side').all()).toMatchObject([{ side: 'browser', place: '/weat/', text: 'TypeError: winter fell at #, #', stack: 'a (a.js:1:2)', n: 10 }, { side: 'server', place: 'world', text: 'TypeError: fits is not a function', n: 1 }])
  // (The same in another hour is one still.)
  vi.setSystemTime(NIGHT)
  await tell(one)
  expect((await errorsSince(env.DB, 0)).map((e) => e.n).sort()).toEqual([1, 11])
  const { repair } = await next()
  expect(repair.issue).toMatchObject({ kind: 'error', side: 'browser', text: 'TypeError: ‹…› fell at #, #', n: 11, stack: 'a (a.js:1:2)' })
  // (No more kinds of an hour than there may be; and what is old goes.)
  for (let i = 0; i < 120; i++) await keepProblem(env, 'server', 'x', new Error(`e${String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26))}`))
  expect(db.prepare('SELECT COUNT(*) AS n FROM errors WHERE hour = ?').get(Math.floor(NIGHT / 3_600_000))!.n).toBe(100)
  vi.setSystemTime(NIGHT + 31 * 86_400_000)
  await tell(one)
  expect(db.prepare('SELECT COUNT(*) AS n FROM errors').get()!.n).toBe(1)
})
