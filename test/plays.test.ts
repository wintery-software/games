// The time players play (worker/plays.ts), counted by the rooms and the pages, and reported to a service that says what it is told to.

import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { d1, migrated } from './d1'

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}))

import type { AuthEnv, User } from '../worker/auth'
import { EightBallRoom } from '../worker/billiards'
import { BlackjackTable } from '../worker/blackjack'
import type { SeatsEnv } from '../worker/seats'

const MINUTE_MS = 60_000
const START = 1_798_400_000_000

let db: ReturnType<typeof migrated>
let env: AuthEnv & SeatsEnv
let plays: typeof import('../worker/plays')
/** What the service was asked, and the errors it answers the sessions with, by their place in the report. */
let asked: { path: string; body: { games?: { id: string; url: string }[]; sessions?: Record<string, unknown>[] } }[]
let errors: Record<number, string>
let isUp: boolean

beforeEach(async () => {
  vi.useFakeTimers({ now: START })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  // (Afresh: the module keeps whether the service has the games.)
  vi.resetModules()
  plays = await import('../worker/plays')
  db = migrated()
  for (const id of ['a', 'b']) db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 0)').run(id, id, id)
  env = { DB: d1(db), ACCOUNTS_ORIGIN: 'https://accounts.example', ACCOUNTS_KEY: 'k'.repeat(32) } as never
  asked = []
  errors = {}
  isUp = true
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!isUp) return new Response('', { status: 502 })
    const path = new URL(url).pathname
    asked.push({ path, body: JSON.parse(init.body as string) })
    return Response.json(path === '/api/activity' ? { rejected: Object.entries(errors).map(([index, error]) => ({ list: 'sessions', index: Number(index), error })) } : { ok: true })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const rows = () =>
  db
    .prepare('SELECT user_id, game, played_ms / 1000 AS s, is_verified FROM plays ORDER BY started_at, user_id')
    .all()
    .map((r) => `${r.user_id} ${r.game} ${r.s}${r.is_verified ? '' : ' unverified'}`)
const count = (from: number, to: number, isVerified = true, userId = 'a') => plays.countPlay(env, { userId, game: 'blackjack', from: START + from * MINUTE_MS, to: START + to * MINUTE_MS, isVerified })

test('time is counted once, whatever says it; long after, or seen otherwise, it is another session', async () => {
  await count(0, 2)
  await count(1, 3)
  await count(0, 3)
  await count(5, 6)
  expect(rows()).toEqual(['a blackjack 240'])
  await count(5, 7, false)
  await count(5, 7, true, 'b')
  await count(60, 61, false)
  expect(rows()).toEqual(['a blackjack 240', 'b blackjack 120', 'a blackjack 60 unverified', 'a blackjack 60 unverified'])
})

test('a page says how long its game was played, and no more than it could have been', async () => {
  const say = async (body: object) => (await plays.handlePlays(new Request('http://x/api/plays', { method: 'POST', body: JSON.stringify(body) }), env, { id: 'a' } as User))!.status
  expect(await say({ game: 'anycube', startedMsAgo: MINUTE_MS, endedMsAgo: 0 })).toBe(200)
  expect(await say({ game: 'orbox_b', startedMsAgo: 600 * MINUTE_MS, endedMsAgo: 1000 })).toBe(200)
  for (const body of [{ game: 'blackjack', startedMsAgo: MINUTE_MS, endedMsAgo: 0 }, { game: 'chess', startedMsAgo: 1, endedMsAgo: 0 }, { game: 'anycube', startedMsAgo: 1, endedMsAgo: -5 }, { game: 'anycube' }]) expect(await say(body)).toBe(400)
  expect(rows().sort()).toEqual(['a anycube 60 unverified', 'a orbox_b 600 unverified'])
})

// ── The report ───────────────────────────────────────────────────────────────

test('the games are told once, then every session as it stands, by the player’s id there; only what has changed since again', async () => {
  db.prepare("INSERT INTO account_peers VALUES ('b', 'b-there', 1)").run()
  await count(0, 2)
  await count(0, 1, false, 'b')
  isUp = false
  await expect(plays.reportPlays(env)).rejects.toThrow()
  isUp = true
  await plays.reportPlays(env)
  await plays.reportPlays(env)
  expect(asked.map(({ path }) => path)).toEqual(['/api/catalog', '/api/activity'])
  expect(asked[0].body.games).toContainEqual({ id: 'blackjack', name: { 'zh-CN': '21点', en: 'Blackjack' }, url: 'https://games.wintery.io/cards/blackjack/', icon: 'https://games.wintery.io/icons/games/blackjack.png' })
  expect(asked[1].body.sessions).toEqual([
    { id: expect.any(String), userId: 'b-there', gameId: 'blackjack', startedAt: START, lastActiveAt: START + MINUTE_MS, playedMs: MINUTE_MS, isVerified: false },
    { id: expect.any(String), userId: 'a', gameId: 'blackjack', startedAt: START, lastActiveAt: START + 2 * MINUTE_MS, playedMs: 2 * MINUTE_MS, isVerified: true },
  ])
  await count(2, 5)
  await plays.reportPlays(env)
  expect(asked[2].body.sessions).toMatchObject([{ id: asked[1].body.sessions![1].id, playedMs: 5 * MINUTE_MS }])
  // Over and reported, they are kept no more.
  vi.setSystemTime(START + 60 * MINUTE_MS)
  await count(59, 60, true, 'b')
  await plays.reportPlays(env)
  expect(rows()).toEqual(['b blackjack 60'])
})

test('one refused is dropped; for a game the service does not know, it is told of the games and then again', async () => {
  await count(0, 1)
  await count(0, 2, true, 'b')
  errors = { 0: 'game', 1: 'deleted' }
  await plays.reportPlays(env)
  expect(rows()).toEqual(['a blackjack 60'])
  errors = {}
  await plays.reportPlays(env)
  await plays.reportPlays(env)
  expect(asked.map(({ path }) => path)).toEqual(['/api/catalog', '/api/activity', '/api/catalog', '/api/activity'])
})

test('more than one report holds are sent in several', async () => {
  for (let i = 0; i < 101; i++) await count(i * 40, i * 40 + 1)
  await plays.reportPlays(env)
  expect(asked.slice(1).map(({ body }) => body.sessions!.length)).toEqual([100, 1])
})

test('a local server, or one without the service, reports nothing', async () => {
  await count(0, 1)
  await plays.reportPlays({ ...env, DEV_ORIGINS: 'http://localhost:9999' })
  await plays.reportPlays({ ...env, ACCOUNTS_KEY: undefined })
  expect(asked).toEqual([])
})

// ── The rooms ────────────────────────────────────────────────────────────────

type Socket = WebSocket & { id: string; readyState: number }
const sockets: Socket[] = []
const ctx = {
  storage: { get: async () => undefined, put: async () => {}, deleteAll: async () => {}, setAlarm: async () => {}, deleteAlarm: async () => {} },
  blockConcurrencyWhile: (fn: () => Promise<void>) => fn(),
  getWebSockets: (tag?: string) => sockets.filter((ws) => !tag || ws.id === tag),
  getTags: (ws: Socket) => [ws.id],
} as unknown as DurableObjectState
function come(id: string, attachment: object) {
  const ws = { id, readyState: WebSocket.OPEN, send: () => {}, close: () => {}, serializeAttachment: (a: unknown) => void (attachment = structuredClone(a) as object), deserializeAttachment: () => attachment } as unknown as Socket
  sockets.push(ws)
  return ws
}
beforeEach(() => void sockets.splice(0))
const pass = (minutes: number) => vi.advanceTimersByTimeAsync(minutes * MINUTE_MS)

test('at a card table: from sitting down, for as long as the player does something, and 5 minutes more', async () => {
  const table = new BlackjackTable(ctx, env)
  await vi.advanceTimersByTimeAsync(0)
  await table.create('AB12')
  const [a, b] = [come('a', { name: 'a' }), come('b', { name: 'b' })]
  const say = (ws: Socket, msg: object) => table.webSocketMessage(ws, JSON.stringify(msg))
  await say(b, { t: 'chip', chip: 10 })
  await pass(3)
  await say(a, { t: 'sit', seat: 0 })
  await pass(3)
  await say(a, { t: 'chip', chip: 10 })
  await pass(20)
  await say(a, { t: 'clear' })
  await pass(0.5)
  await say(a, { t: 'leave' })
  await pass(4)
  await say(a, { t: 'chip', chip: 10 })
  a.readyState = b.readyState = WebSocket.CLOSED
  await table.webSocketClose(a)
  await table.webSocketClose(b)
  await pass(0)
  // (Nothing of the one who only watched.)
  expect(rows()).toEqual([`a blackjack ${(3 + 5 + 0.5) * 60}`])
})

test('at the pool table: waiting for the other’s shot counts while both are here, thinking over one’s own for 5 minutes', async () => {
  const room = new EightBallRoom(ctx, env)
  await vi.advanceTimersByTimeAsync(0)
  await room.create('AB12', { clock: 0 })
  room.room!.ids = ['a', 'b']
  const [a, b] = [come('a', { seat: 0 }), come('b', { seat: 1 })]
  const say = (ws: Socket, msg: object) => room.webSocketMessage(ws, JSON.stringify(msg))
  await say(a, { t: 'ready' })
  await say(b, { t: 'ready' })
  // It is a's shot, who thinks for 20 minutes.
  await pass(20)
  await say(a, { t: 'live' })
  await pass(0)
  expect(rows()).toEqual(['a eight_ball 300', 'b eight_ball 1200'])
  // b goes, then a waits for no one.
  await pass(2)
  b.readyState = WebSocket.CLOSED
  await room.webSocketClose(b)
  await pass(20)
  await say(a, { t: 'end' })
  await pass(0)
  expect(rows()).toEqual(['a eight_ball 600', 'b eight_ball 1320'])
})
