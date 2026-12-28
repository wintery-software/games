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
const ask = (env: never) => handleHealth(new Request('http://x/api/health'), env)

test.each([
  ['both work', works, works, 200, 'pass', 'pass', 'pass'],
  ['the database fails', fails, works, 503, 'fail', 'pass', 'fail'],
  ['the rooms never answer', works, hangs, 503, 'fail', 'fail', 'pass'],
])('%s', async (_, first, back, code, status, rooms, database) => {
  const asked = ask(envOf(first, back))
  await vi.advanceTimersByTimeAsync(4000)
  const r = (await asked)!
  expect(r.status).toBe(code)
  expect([r.headers.get('Content-Type'), r.headers.get('Cache-Control')]).toEqual(['application/health+json', 'no-store'])
  expect(await r.json()).toEqual({ status, checks: { rooms: [{ status: rooms }], database: [{ status: database }] } })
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
  expect(await handleHealth(new Request('http://x/api/health/parts'), envOf(works, works))).toBeNull()
})
