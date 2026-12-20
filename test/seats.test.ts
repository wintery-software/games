// A seat at one card table given up to sit at another of the game (留在本桌), seats at tables of two games at once,
// and a seat quit (退出游戏): the tables themselves (worker/blackjack.ts, worker/doudizhu.ts) with their accounts'
// seats (worker/seats.ts), on the migrations over Node's SQLite (./d1), and a Durable Object platform made up here.

import type { DatabaseSync } from 'node:sqlite'

import { describe, expect, test, vi } from 'vitest'

import { d1, migrated } from './d1'

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}))

import { Table as Blackjack } from '../src/cards/blackjack/game'
import { Table as Ddz } from '../src/cards/doudizhu/game'
import { seeded } from '../src/shared/random'
import { playBot } from '../src/cards/doudizhu/bot'

// The Worker's code is checked with the platform's types (worker/tsconfig.json), the site's and these tests with the
// browser's, which do not go together: it is brought in by a path the site's check does not follow, and typed here
// for what the tests use of it.
const worker = (path: string) => import(/* @vite-ignore */ path)
type Saved = { ids: (string | null)[]; leaving?: boolean[]; ready: boolean[]; host?: string | null; auto: boolean[]; clock: string | null; deadline: number }
type Any = {
  saved: Saved | null
  create(code: string): Promise<boolean>
  alarm(): Promise<void>
  webSocketMessage(ws: WebSocket, data: string): Promise<void>
  webSocketClose(ws: WebSocket): Promise<void>
}
type BlackjackTable = Any & { table: Blackjack | null }
type DoudizhuTable = Any & { table: Ddz | null; saved: (Saved & { leaving: boolean[] }) | null }
type SeatsEnv = unknown
const { BlackjackTable } = (await worker('../worker/blackjack.ts')) as { BlackjackTable: new (ctx: unknown, env: unknown) => BlackjackTable }
const { DoudizhuTable } = (await worker('../worker/doudizhu.ts')) as { DoudizhuTable: new (ctx: unknown, env: unknown) => DoudizhuTable }
type ChipsChange = { set: number } | { add: number }
type DevChips = { chips: number; floor: number }
const seats = (await worker('../worker/seats.ts')) as {
  BLACKJACK_AT: string
  DOUDIZHU_AT: string
  CHIPS_MAX: number
  changeChips: (env: SeatsEnv, id: string, change: ChipsChange, game: string) => Promise<DevChips | null>
  devChips: (env: SeatsEnv, id: string, game: string) => Promise<DevChips | null>
  checkOut: (env: SeatsEnv, at: string, id: string, bring?: number) => Promise<number | { elsewhere: string } | null>
  chipsChange: (body: unknown) => ChipsChange | null
  releaseWay: (inPlay: boolean, othersHere: boolean) => string
}
const { BLACKJACK_AT, DOUDIZHU_AT, CHIPS_MAX, checkOut, chipsChange, devChips, releaseWay } = seats
/** The dev panel's change of an account's chips in `game` (none: its own): the chips after it (null: none changed). */
const changeChips = async (env: SeatsEnv, id: string, change: ChipsChange, game = '') => (await seats.changeChips(env, id, change, game))?.chips ?? null

/** An account's own chips and claims, in the database. */
function account(db: DatabaseSync, id: string) {
  const row = () => db.prepare('SELECT chips, claims FROM users WHERE id = ?').get(id) as { chips: number; claims: number }
  return {
    get chips() {
      return row().chips
    },
    set chips(n: number) {
      db.prepare('UPDATE users SET chips = ? WHERE id = ?').run(n, id)
    },
    get claims() {
      return row().claims
    },
    set claims(n: number) {
      db.prepare('UPDATE users SET claims = ? WHERE id = ?').run(n, id)
    },
  }
}

/** The table of `game` the account sits at (its `at`), and its chips there; null for none. */
function seatOf(r: Room, id: string, game: string) {
  const seat = r.db.prepare('SELECT code, chips FROM seats WHERE user_id = ? AND game = ?').get(id, game) as { code: string; chips: number } | undefined
  return seat ? { at: `${game}:${seat.code}`, chips: seat.chips } : null
}

/** A player's WebSocket: open, and what the table sent it. */
type Socket = {
  id: string
  readyState: number
  sent: { t: string; [k: string]: unknown }[]
  send: (d: string) => void
  attachment: unknown
  serializeAttachment: (a: unknown) => void
  deserializeAttachment: () => unknown
}
const socket = (id: string, bring?: number): Socket => {
  const ws: Socket = {
    id,
    readyState: WebSocket.OPEN,
    sent: [],
    send: (d) => ws.sent.push(JSON.parse(d)),
    attachment: { name: id, bring },
    serializeAttachment: (a) => void (ws.attachment = structuredClone(a)),
    deserializeAttachment: () => ws.attachment,
  }
  return ws
}

function fakeCtx() {
  const store = new Map<string, unknown>()
  const sockets: Socket[] = []
  return {
    sockets,
    storage: {
      get: async (k: string) => store.get(k),
      put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)),
      deleteAll: async () => store.clear(),
      setAlarm: async () => {},
    },
    blockConcurrencyWhile: (fn: () => Promise<void>) => fn(),
    getWebSockets: (tag?: string) => sockets.filter((ws) => !tag || ws.id === tag),
    getTags: (ws: Socket) => [ws.id],
  }
}

type Ctx = ReturnType<typeof fakeCtx>

/** The card room: two tables of each game, and the accounts. */
async function room(players: string[]) {
  const db = migrated()
  for (const id of players) db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 0)').run(id, id, id)
  const users = { get: (id: string) => account(db, id) }
  const bj = new Map<string, { t: BlackjackTable; ctx: Ctx }>()
  const ddz = new Map<string, { t: DoudizhuTable; ctx: Ctx }>()
  const env = {
    DB: d1(db),
    BLACKJACK_TABLES: { getByName: (code: string) => bj.get(code)!.t },
    DOUDIZHU_TABLES: { getByName: (code: string) => ddz.get(code)!.t },
  } as unknown as SeatsEnv
  const settle = () => new Promise((done) => setTimeout(done))
  for (const code of ['BJ01', 'BJ02']) {
    const ctx = fakeCtx()
    const t = new BlackjackTable(ctx, env)
    await settle()
    await t.create(code)
    bj.set(code, { t, ctx })
  }
  for (const code of ['DD01', 'DD02']) {
    const ctx = fakeCtx()
    const t = new DoudizhuTable(ctx, env)
    await settle()
    await t.create(code)
    ddz.set(code, { t, ctx })
  }
  return { db, users, bj, ddz, env }
}

type Room = Awaited<ReturnType<typeof room>>

/** A player comes to a table (a socket open there), with the chips they bring (all of theirs, if not said). */
function come(table: { ctx: Ctx }, id: string, bring?: number) {
  const ws = socket(id, bring)
  table.ctx.sockets.push(ws)
  return ws
}

/** A player goes from a table (its socket closed). */
function go(table: { ctx: Ctx }, id: string) {
  for (const ws of table.ctx.sockets) if (ws.id === id) ws.readyState = WebSocket.CLOSED
}

const say = (t: BlackjackTable | DoudizhuTable, ws: Socket, msg: object) => t.webSocketMessage(ws as unknown as WebSocket, JSON.stringify(msg))

/** Sits each player at the dou dizhu table (the others' seats are the robots'), as it seats those watching. */
async function sitDdz(r: Room, code: string, ids: string[], bring?: number) {
  const { t, ctx } = r.ddz.get(code)!
  for (const id of ids) {
    come({ ctx }, id, bring)
    await say(t, ctx.sockets.at(-1)!, { t: 'release' })
  }
  expect(t.saved!.ids.filter(Boolean)).toEqual(ids)
  return t
}

/** Sits each player at the blackjack table, from seat 0 on. */
async function sitBj(r: Room, code: string, ids: string[], bring?: number) {
  const { t, ctx } = r.bj.get(code)!
  for (const [s, id] of ids.entries()) await say(t, come({ ctx }, id, bring), { t: 'sit', seat: s })
  expect(t.saved!.ids.slice(0, ids.length)).toEqual(ids)
  return t
}

/** A blackjack round dealt to every player at the table, with each of them in it (a shoe that leaves them all to play). */
function dealBj(t: BlackjackTable, seats: number[]) {
  for (let seed = 1; seed < 500; seed++) {
    const table = new Blackjack({ rnd: seeded(seed) })
    for (const s of seats) {
      table.sit(s, t.table!.chipsOf(s))
      table.addChip(s, 100)
    }
    table.deal()
    if (table.phase === 'play' && seats.every((s) => table.playing(s))) {
      table.drain()
      t.table = table
      return
    }
  }
  throw new Error('no shoe found')
}

describe('how a seat is given up', () => {
  test('nothing in play: up at once; in play alone: played out first; in play with others: up once it is over', () => {
    expect(releaseWay(false, false)).toBe('stand')
    expect(releaseWay(false, true)).toBe('stand')
    expect(releaseWay(true, false)).toBe('playOut')
    expect(releaseWay(true, true)).toBe('later')
  })
})

describe('a table of each game at once', () => {
  test('each seat with the chips brought to it, the rest the account\'s; up from one, its chips back', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'], 300)
    const ddz = await sitDdz(r, 'DD01', ['a'])
    expect(bj.table!.chipsOf(0)).toBe(300)
    expect(ddz.table!.chips[0]).toBe(700)
    expect(r.users.get('a').chips).toBe(0)
    await say(bj, r.bj.get('BJ01')!.ctx.sockets[0], { t: 'leave' })
    expect(r.users.get('a').chips).toBe(300)
    expect(seatOf(r, 'a', 'blackjack')).toBeNull()
    expect(seatOf(r, 'a', 'doudizhu')).toEqual({ at: `${DOUDIZHU_AT}DD01`, chips: 700 })
  })

  test('no more than the account has; back at the same table, with the chips there', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'], 5000)
    expect(bj.table!.chipsOf(0)).toBe(1000)
    await expect(checkOut(r.env, `${BLACKJACK_AT}BJ01`, 'a', 10)).resolves.toBe(1000)
  })
})

describe('blackjack, then another blackjack table (留在本桌)', () => {
  test('the seat at another table holds the account there: it cannot sit here, and is told which seat it tried', async () => {
    const r = await room(['a'])
    await sitBj(r, 'BJ01', ['a'])
    const { t, ctx } = r.bj.get('BJ02')!
    const ws = come({ ctx }, 'a')
    await say(t, ws, { t: 'sit', seat: 3 })
    expect(ws.sent.at(-1)).toMatchObject({ t: 'elsewhere', code: `${BLACKJACK_AT}BJ01`, href: '/cards/blackjack/?table=BJ01', seat: 3 })
    expect(t.saved!.ids[3]).toBeNull()
    expect(seatOf(r, 'a', 'blackjack')?.at).toBe(`${BLACKJACK_AT}BJ01`)
  })

  test('between rounds: up there at once, and sat here with the chips', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    go(r.bj.get('BJ01')!, 'a')
    const { t, ctx } = r.bj.get('BJ02')!
    await say(t, come({ ctx }, 'a'), { t: 'sit', seat: 3, release: true })
    expect(bj.saved!.ids[0]).toBeNull()
    expect(t.saved!.ids[3]).toBe('a')
    expect(t.table!.chipsOf(3)).toBe(1000)
    expect(seatOf(r, 'a', 'blackjack')?.at).toBe(`${BLACKJACK_AT}BJ02`)
  })

  test('in a round nobody else is in: played out at once (every hand stands), settled, and the player sits here', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    dealBj(bj, [0])
    go(r.bj.get('BJ01')!, 'a')
    const { t, ctx } = r.bj.get('BJ02')!
    await say(t, come({ ctx }, 'a'), { t: 'sit', seat: 3, release: true })
    expect(bj.table!.phase).toBe('done')
    expect(bj.saved!.ids[0]).toBeNull()
    expect(t.saved!.ids[3]).toBe('a')
    // What the round came to went back to the account, and came here with it.
    expect(t.table!.chipsOf(3)).toBe(seatOf(r, 'a', 'blackjack')!.chips)
    expect(t.table!.chipsOf(3)).not.toBe(1000)
  })

  test('in a round another player is in: up once it is over, and told so; their hands stand meanwhile', async () => {
    const r = await room(['a', 'b'])
    const bj = await sitBj(r, 'BJ01', ['a', 'b'])
    dealBj(bj, [0, 1])
    go(r.bj.get('BJ01')!, 'a')
    const { t, ctx } = r.bj.get('BJ02')!
    const ws = come({ ctx }, 'a')
    await say(t, ws, { t: 'sit', seat: 3, release: true })
    expect(ws.sent.at(-1)).toMatchObject({ t: 'elsewhere', code: `${BLACKJACK_AT}BJ01`, seat: 3, later: true })
    expect(t.saved!.ids[3]).toBeNull()
    expect(bj.saved!.ids[0]).toBe('a')
    expect(bj.saved!.leaving![0]).toBe(true)
    // The player who got up asks for no more cards: the turn is the other's (or the round is over).
    expect(bj.table!.phase === 'done' || bj.table!.turn === 1).toBe(true)
    if (bj.table!.phase === 'play') await say(bj, r.bj.get('BJ01')!.ctx.sockets.find((s) => s.id === 'b')!, { t: 'move', move: 'stand' })
    expect(bj.table!.phase).toBe('done')
    expect(bj.saved!.ids[0]).toBeNull()
    await say(t, ws, { t: 'sit', seat: 3, release: true })
    expect(t.saved!.ids[3]).toBe('a')
  })
})

describe('dou dizhu, then another dou dizhu table (留在本桌)', () => {
  test('in a deal nobody else plays in: the robots play it out at once, it is settled, and the player sits here', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    ddz.table!.throwChip(10)
    ddz.table!.deal()
    go(r.ddz.get('DD01')!, 'a')
    const here = await sitDdz(r, 'DD02', ['a'])
    expect(ddz.table!.live).toBe(false)
    expect(ddz.saved!.ids).toEqual([null, null, null])
    expect(here.table!.chips[0]).not.toBe(1000)
    expect(seatOf(r, 'a', 'doudizhu')).toEqual({ at: `${DOUDIZHU_AT}DD02`, chips: here.table!.chips[0] })
  })

  test('in a deal another player plays on in: up once it is over, and told so; then it may sit here', async () => {
    const r = await room(['a', 'b'])
    const ddz = await sitDdz(r, 'DD01', ['a', 'b'])
    ddz.table!.deal()
    go(r.ddz.get('DD01')!, 'a')
    const { t, ctx } = r.ddz.get('DD02')!
    const ws = come({ ctx }, 'a')
    await say(t, ws, { t: 'release' })
    expect(ws.sent.at(-1)).toMatchObject({ t: 'elsewhere', href: '/cards/doudizhu/?table=DD01', later: true })
    expect(ddz.saved!.leaving[0]).toBe(true)
    expect(t.saved!.ids).toEqual([null, null, null])
    // The deal played to its end (the robot plays for the one who got up), and they are up.
    for (let guard = 0; ddz.table!.live && guard < 300; guard++) {
      ddz.saved!.deadline = 0
      await ddz.alarm()
    }
    expect(ddz.saved!.ids).toEqual([null, 'b', null])
    expect(seatOf(r, 'a', 'doudizhu')).toBeNull()
    await say(t, ws, { t: 'release' })
    expect(t.saved!.ids[0]).toBe('a')
  })
})

describe('blackjack, 准备', () => {
  test('a round over the moment it is dealt (a blackjack): nobody ready for the next, which the next 准备 bets and deals', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    const ws = r.bj.get('BJ01')!.ctx.sockets[0]
    // A shoe whose first round is over as it is dealt.
    const over = (seed: number) => {
      const t = new Blackjack({ rnd: seeded(seed) })
      t.sit(0, 1000)
      t.addChip(0, 100)
      t.deal()
      return t.phase === 'done'
    }
    let seed = 1
    while (!over(seed)) seed++
    const table = new Blackjack({ rnd: seeded(seed) })
    table.sit(0, bj.table!.chipsOf(0))
    bj.table = table
    await say(bj, ws, { t: 'chip', chip: 100 })
    await say(bj, ws, { t: 'ready' })
    expect(bj.table!.phase).toBe('done')
    expect(bj.saved!.ready).not.toContain(true)
    await say(bj, ws, { t: 'ready' })
    expect(bj.table!.phase).not.toBe('bet')
    expect(bj.table!.seat(0)!.lastBet).toBe(100)
  })
})

describe('退出游戏', () => {
  test('dou dizhu, alone in a deal: played out at once and settled, and the chips back to the account', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    ddz.table!.throwChip(10)
    ddz.table!.deal()
    await say(ddz, r.ddz.get('DD01')!.ctx.sockets[0], { t: 'leave' })
    expect(ddz.table!.live).toBe(false)
    expect(ddz.saved!.ids).toEqual([null, null, null])
    expect(seatOf(r, 'a', 'doudizhu')).toBeNull()
    expect(r.users.get('a').chips).not.toBe(1000)
  })

  test('blackjack, alone in a round: played out at once and settled, and the chips back to the account', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    dealBj(bj, [0])
    await say(bj, r.bj.get('BJ01')!.ctx.sockets[0], { t: 'leave' })
    expect(bj.table!.phase).toBe('done')
    expect(bj.saved!.ids[0]).toBeNull()
    expect(seatOf(r, 'a', 'blackjack')).toBeNull()
    await expect(checkOut(r.env, `${BLACKJACK_AT}BJ02`, 'a')).resolves.toBeTypeOf('number')
  })
})

describe('dou dizhu, 底分 thrown by the host', () => {
  test('only the host throws, never more than the fewest chips here; the others take it or send it back; then the deal', async () => {
    const r = await room(['a', 'b'])
    const ddz = await sitDdz(r, 'DD01', ['a', 'b'])
    const [wa, wb] = r.ddz.get('DD01')!.ctx.sockets
    const t = ddz.table!
    expect(ddz.saved!.host).toBe('a')
    t.setChips(1, 300)
    await say(ddz, wb, { t: 'chip', chip: 100 })
    expect(t.base).toBe(0)
    for (let i = 0; i < 4; i++) await say(ddz, wa, { t: 'chip', chip: 100 })
    await say(ddz, wa, { t: 'chip', chip: 1 })
    await say(ddz, wa, { t: 'chip', chip: 7 })
    expect(t.pot).toEqual([100, 100, 100])
    expect(wb.sent.at(-1)).toMatchObject({ info: { host: 0 } })
    // Taken only once the host's is thrown; sent back, the host's 开始 is undone.
    await say(ddz, wb, { t: 'ready' })
    expect(ddz.saved!.ready).toEqual([false, false, false])
    await say(ddz, wa, { t: 'ready' })
    expect(ddz.saved!.ready[0]).toBe(true)
    await say(ddz, wb, { t: 'refuse' })
    expect(ddz.saved!.ready).toEqual([false, false, false])
    // Changed: taken again by everyone.
    await say(ddz, wa, { t: 'ready' })
    await say(ddz, wb, { t: 'ready' })
    expect(t.live).toBe(true)
    expect(t.base).toBe(300)
    await say(ddz, wa, { t: 'chip', chip: 100 })
    expect(t.base).toBe(300)
  })

  test('a player with fewer sits down: the last chips thrown taken back till it fits; the host gone, the next one sat is', async () => {
    const r = await room(['a', 'b'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    const { ctx } = r.ddz.get('DD01')!
    const wa = ctx.sockets[0]
    for (let i = 0; i < 3; i++) await say(ddz, wa, { t: 'chip', chip: 100 })
    await say(ddz, wa, { t: 'ready' })
    // (Alone with the robots: dealt at once. Played out, and a deal again later.)
    expect(ddz.table!.live).toBe(true)
    for (let guard = 0; ddz.table!.live && guard < 300; guard++) playBot(ddz.table!, ddz.table!.turn)
    ddz.table!.setChips(0, 1000)
    r.users.get('b').chips = 250
    come({ ctx }, 'b')
    await say(ddz, ctx.sockets.at(-1)!, { t: 'release' })
    expect(ddz.saved!.ids).toEqual(['a', 'b', null])
    expect(ddz.table!.pot).toEqual([100, 100])
    await say(ddz, wa, { t: 'leave' })
    expect(ddz.saved!.host).toBe('b')
  })
})

describe('dou dizhu, the clock of each turn', () => {
  /** The robots' turns played (their short pause run out) till it is seat 0's. */
  async function toSeat0(ddz: DoudizhuTable) {
    for (let guard = 0; ddz.table!.live && ddz.table!.turn !== 0 && guard < 50; guard++) {
      expect(ddz.saved!.clock).toBe('robot')
      ddz.saved!.deadline = 0
      await ddz.alarm()
    }
    expect(ddz.table!.turn).toBe(0)
  }

  test('alone with the robots, each turn of the player has its 30 seconds, gone or here; the robot plays it only once they run out, and 托管 stays off', async () => {
    // A deal of a seed of its own, so the bidding comes round to the player (a robot's bid of 3 would end it before).
    const rand = seeded(3)
    const random = vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => {
      ;(a as Uint32Array)[0] = Math.floor(rand() * 2 ** 32)
      return a
    })
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    const { ctx } = r.ddz.get('DD01')!
    await say(ddz, ctx.sockets[0], { t: 'chip', chip: 5 })
    await say(ddz, ctx.sockets[0], { t: 'ready' })
    expect(ddz.table!.live).toBe(true)
    await toSeat0(ddz)
    random.mockRestore()
    expect(ddz.saved!.clock).toBe('bid')
    expect(ddz.saved!.deadline - Date.now()).toBeGreaterThanOrEqual(29_000)
    // Sent to the player, for their seconds.
    expect(ctx.sockets[0].sent.at(-1)).toMatchObject({ info: { clock: { kind: 'bid' } } })
    const deadline = ddz.saved!.deadline
    // The page put away (the socket closed): the clock runs on, and the turn stays theirs.
    go({ ctx }, 'a')
    await ddz.webSocketClose(ctx.sockets[0] as unknown as WebSocket)
    await ddz.alarm()
    expect(ddz.saved!.clock).toBe('bid')
    expect(ddz.saved!.deadline).toBe(deadline)
    expect(ddz.table!.turn).toBe(0)
    // Run out: the robot bids for them, that once. (Its bid the last of three passes, the cards are dealt again: the
    // bid seen as it happened.)
    const table = ddz.table!
    const drain = table.drain.bind(table)
    const kinds: string[] = []
    table.drain = () => {
      const events = drain()
      kinds.push(...events.map((e) => e.kind))
      return events
    }
    ddz.saved!.deadline = 0
    await ddz.alarm()
    expect(kinds.filter((k) => k === 'bid')).toHaveLength(1)
    expect(ddz.saved!.auto[0]).toBe(false)
  })

  test('on 托管, the robot plays the turn after its short pause', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    const ws = r.ddz.get('DD01')!.ctx.sockets[0]
    await say(ddz, ws, { t: 'chip', chip: 5 })
    await say(ddz, ws, { t: 'ready' })
    await toSeat0(ddz)
    await say(ddz, ws, { t: 'auto', on: true })
    expect(ddz.saved!.clock).toBe('robot')
    expect(ddz.saved!.deadline - Date.now()).toBeLessThan(10_000)
  })

  test('quitting between deals: up, and not sat down again by the page still open', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    await say(ddz, r.ddz.get('DD01')!.ctx.sockets[0], { t: 'leave' })
    expect(ddz.saved!.ids).toEqual([null, null, null])
    expect(seatOf(r, 'a', 'doudizhu')).toBeNull()
  })
})

describe('the dev panel\'s chips', () => {
  test('what a request may ask for: one whole number, set or added', () => {
    expect(chipsChange({ set: 5000 })).toEqual({ set: 5000 })
    expect(chipsChange({ add: -200, origin: 'http://localhost' })).toEqual({ add: -200 })
    for (const bad of [null, {}, { set: 1.5 }, { add: '5' }, { set: 1, add: 1 }, { set: 1, add: 'x' }, { set: Infinity }]) expect(chipsChange(bad)).toBeNull()
  })

  test('not at a table: the account\'s own, from 0 to the most there is', async () => {
    const r = await room(['a'])
    await expect(changeChips(r.env, 'a', { set: 5000 })).resolves.toBe(5000)
    await expect(changeChips(r.env, 'a', { add: 250 })).resolves.toBe(5250)
    await expect(changeChips(r.env, 'a', { add: -9000 })).resolves.toBe(0)
    await expect(changeChips(r.env, 'a', { set: 2 * CHIPS_MAX })).resolves.toBe(CHIPS_MAX)
    expect(r.users.get('a').chips).toBe(CHIPS_MAX)
    await expect(changeChips(r.env, 'nobody', { set: 1 })).resolves.toBeNull()
  })

  test('dou dizhu: the seat\'s, written back to the account between deals; in a deal too, settled on them', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    const ws = r.ddz.get('DD01')!.ctx.sockets[0]
    await expect(changeChips(r.env, 'a', { add: 500 }, 'doudizhu')).resolves.toBe(1500)
    expect(ddz.table!.chips[0]).toBe(1500)
    expect(seatOf(r, 'a', 'doudizhu')).toEqual({ at: `${DOUDIZHU_AT}DD01`, chips: 1500 })
    expect(ws.sent.at(-1)?.t).toBe('play')
    ddz.table!.throwChip(10)
    ddz.table!.deal()
    // (Never under what the deal would cost lost now: 底分 times 1, while it is bid for.)
    await expect(devChips(r.env, 'a', 'doudizhu')).resolves.toEqual({ chips: 1500, floor: 10 })
    await expect(changeChips(r.env, 'a', { set: 9 }, 'doudizhu')).resolves.toBe(10)
    expect(ddz.table!.chips[0]).toBe(10)
    expect(ws.sent.at(-1)?.t).toBe('play')
    // (Written back once the deal is over; the robots play it out here, and nobody loses more than they have.)
    expect(seatOf(r, 'a', 'doudizhu')!.chips).toBe(1500)
    for (let guard = 0; ddz.table!.live && guard < 300; guard++) playBot(ddz.table!, ddz.table!.turn)
    await say(ddz, ws, { t: 'auto', on: false })
    expect(ddz.table!.chips[0]).toBeGreaterThanOrEqual(0)
    expect(ddz.table!.chips[0]).toBe(10 + ddz.table!.snap().result!.deltas[0])
    expect(seatOf(r, 'a', 'doudizhu')!.chips).toBe(ddz.table!.chips[0])
  })

  test('blackjack: between rounds, the seat\'s all, bet included (a bet more than that comes off its circle); in a round, those in hand', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    const ws = r.bj.get('BJ01')!.ctx.sockets[0]
    await say(bj, ws, { t: 'chip', chip: 100 })
    await expect(changeChips(r.env, 'a', { add: 1000 }, 'blackjack')).resolves.toBe(2000)
    expect(bj.table!.bet(0)).toBe(100)
    expect(bj.table!.chipsOf(0)).toBe(2000)
    await expect(changeChips(r.env, 'a', { set: 50 }, 'blackjack')).resolves.toBe(50)
    expect(bj.table!.bet(0)).toBe(0)
    expect(bj.table!.chipsOf(0)).toBe(50)
    expect(seatOf(r, 'a', 'blackjack')).toEqual({ at: `${BLACKJACK_AT}BJ01`, chips: 50 })
    await expect(changeChips(r.env, 'a', { set: 0 }, 'blackjack')).resolves.toBe(1)
    await changeChips(r.env, 'a', { set: 1000 }, 'blackjack')
    dealBj(bj, [0])
    await expect(devChips(r.env, 'a', 'blackjack')).resolves.toEqual({ chips: 1000 - bj.table!.seat(0)!.hands[0].stake, floor: 0 })
    const stake = bj.table!.seat(0)!.hands[0].stake
    await expect(changeChips(r.env, 'a', { set: 5000 }, 'blackjack')).resolves.toBe(5000)
    await expect(changeChips(r.env, 'a', { add: -6000 }, 'blackjack')).resolves.toBe(0)
    await expect(changeChips(r.env, 'a', { add: 700 }, 'blackjack')).resolves.toBe(700)
    expect(bj.table!.seat(0)!.bankroll).toBe(700)
    expect(bj.table!.seat(0)!.hands[0].stake).toBe(stake)
    // (Written back once the round is over.)
    expect(seatOf(r, 'a', 'blackjack')!.chips).toBe(1000)
  })
})

describe('领取: chips given again, three times an account in all', () => {
  test('blackjack: only out of chips; three times, then never again; two taps at once take one claim', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    const ws = r.bj.get('BJ01')!.ctx.sockets[0]
    await say(bj, ws, { t: 'refill' })
    expect(bj.table!.chipsOf(0)).toBe(1000)
    expect(r.users.get('a').claims).toBe(0)
    for (let n = 1; n <= 3; n++) {
      bj.table!.setChips(0, 0)
      await Promise.all([say(bj, ws, { t: 'refill' }), say(bj, ws, { t: 'refill' })])
      expect(bj.table!.chipsOf(0)).toBe(1000)
      expect(r.users.get('a').claims).toBe(n)
    }
    bj.table!.setChips(0, 0)
    await say(bj, ws, { t: 'refill' })
    expect(bj.table!.chipsOf(0)).toBe(0)
    expect(r.users.get('a').claims).toBe(3)
  })

  test('dou dizhu: between deals, out of chips; the same three claims as at blackjack', async () => {
    const r = await room(['a'])
    r.users.get('a').claims = 2
    const ddz = await sitDdz(r, 'DD01', ['a'])
    const ws = r.ddz.get('DD01')!.ctx.sockets[0]
    ddz.table!.setChips(0, 0)
    await say(ddz, ws, { t: 'refill' })
    expect(ddz.table!.chips[0]).toBe(1000)
    expect(r.users.get('a').claims).toBe(3)
    expect(seatOf(r, 'a', 'doudizhu')!.chips).toBe(1000)
    ddz.table!.setChips(0, 0)
    await say(ddz, ws, { t: 'refill' })
    expect(ddz.table!.chips[0]).toBe(0)
  })

  test('the dev panel\'s chips take no claim', async () => {
    const r = await room(['a'])
    await changeChips(r.env, 'a', { set: 0 })
    await changeChips(r.env, 'a', { add: 1000 })
    expect(r.users.get('a').claims).toBe(0)
  })
})

describe('blackjack, all in', () => {
  test('every chip of the player on their circle; not ready with it yet', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    await say(bj, r.bj.get('BJ01')!.ctx.sockets[0], { t: 'allIn' })
    expect(bj.table!.bet(0)).toBe(1000)
    expect(bj.table!.seat(0)!.bankroll).toBe(0)
  })
})

describe('the dev panel\'s chips, never under what the game needs', () => {
  test('dou dizhu: between deals, nothing; in a deal, what it would cost lost now, the landlord twice a farmer\'s', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    await expect(changeChips(r.env, 'a', { set: 3 }, 'doudizhu')).resolves.toBe(3)
    await expect(changeChips(r.env, 'a', { add: -100 }, 'doudizhu')).resolves.toBe(0)
    ddz.table!.setChips(0, 5000)
    const t = ddz.table!
    t.throwChip(10)
    t.deal()
    // The player bids 3 and is the landlord, if the bidding comes to them; the robots pass.
    for (let guard = 0; t.phase === 'bid' && guard < 10; guard++) t.bid(t.turn, t.turn === 0 ? 3 : 0)
    if (t.phase !== 'play') return
    const landlord = t.snap().landlord
    const stake = 10 * t.snap().times
    await expect(devChips(r.env, 'a', 'doudizhu')).resolves.toEqual({ chips: 5000, floor: landlord === 0 ? stake * 2 : stake })
    await expect(changeChips(r.env, 'a', { set: 0 }, 'doudizhu')).resolves.toBe(landlord === 0 ? stake * 2 : stake)
  })

  test('away from the tables: down to 0', async () => {
    const r = await room(['a'])
    await expect(devChips(r.env, 'a', '')).resolves.toEqual({ chips: 1000, floor: 0 })
    await expect(changeChips(r.env, 'a', { set: 0 })).resolves.toBe(0)
  })
})
