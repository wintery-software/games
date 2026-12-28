// What the status page is told of the database and the rooms (worker/health.ts).

import { beforeEach, expect, test, vi } from 'vitest'

const works = async () => null
const fails = async () => {
  throw new Error('down')
}
const hangs = () => new Promise<never>(() => {})

let handleHealth: typeof import('../worker/health').handleHealth
beforeEach(async () => {
  vi.useFakeTimers()
  // (Afresh: the module keeps its last answer.)
  vi.resetModules()
  ;({ handleHealth } = await import('../worker/health'))
})

const envOf = (first: () => Promise<unknown>, back: () => Promise<unknown>) => ({ DB: { prepare: () => ({ first }) }, EIGHT_BALL_ROOMS: { getByName: () => ({ back }) } }) as never
const ask = (env: never, path = '/api/health/parts') => handleHealth(new Request(`http://x${path}`), env)

test.each([
  ['both work', works, works, { database: true, rooms: true }],
  ['the database fails', fails, works, { database: false, rooms: true }],
  ['the rooms never answer', works, hangs, { database: true, rooms: false }],
])('%s', async (_, first, back, parts) => {
  const asked = ask(envOf(first, back))
  await vi.advanceTimersByTimeAsync(4000)
  const r = (await asked)!
  expect(r.status).toBe(200)
  expect(r.headers.get('Cache-Control')).toBe('no-store')
  expect(await r.json()).toEqual(parts)
  // The same, as every site says it.
  const all = (await ask(envOf(first, back), '/api/health'))!
  const said = (isWorking: boolean) => ({ status: isWorking ? 'pass' : 'fail' })
  const isWorking = parts.database && parts.rooms
  expect(all.status).toBe(isWorking ? 200 : 503)
  expect([all.headers.get('Content-Type'), all.headers.get('Cache-Control')]).toEqual(['application/health+json', 'no-store'])
  expect(await all.json()).toEqual({ ...said(isWorking), checks: { rooms: [said(parts.rooms)], database: [said(parts.database)] } })
})

test('asked again at once, it asks nothing of the database; later, it does', async () => {
  const first = vi.fn(works)
  const env = envOf(first, works)
  await ask(env)
  await ask(env)
  expect(first).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(10_000)
  await ask(env)
  expect(first).toHaveBeenCalledTimes(2)
})

test('another address is not its', async () => {
  expect(await handleHealth(new Request('http://x/api/healthy'), envOf(works, works))).toBeNull()
})
