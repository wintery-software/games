// A seat at one card table given up to sit at another (留在本桌), and a seat quit (退出游戏): the tables
// themselves (worker/blackjack.ts, worker/doudizhu.ts) with their accounts' seats (worker/seats.ts), over a
// D1 and Durable Object platform made up here, small enough for what they use of it.

import { describe, expect, test, vi } from 'vitest'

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
  DOUDIZHU_AT: string
  CHIPS_MAX: number
  changeChips: (env: SeatsEnv, id: string, change: ChipsChange) => Promise<DevChips | null>
  devChips: (env: SeatsEnv, id: string) => Promise<DevChips | null>
  checkOut: (env: SeatsEnv, at: string, id: string) => Promise<number | { elsewhere: string } | null>
  chipsChange: (body: unknown) => ChipsChange | null
  releaseWay: (inPlay: boolean, othersHere: boolean) => string
}
const { DOUDIZHU_AT, CHIPS_MAX, checkOut, chipsChange, devChips, releaseWay } = seats
/** The dev panel's change of an account's chips: the chips after it (null: none changed). */
const changeChips = async (env: SeatsEnv, id: string, change: ChipsChange) => (await seats.changeChips(env, id, change))?.chips ?? null

type Row = { chips: number; at: string | null; claims: number }

/** D1, for the few statements seats.ts makes. */
function fakeDb(users: Map<string, Row>) {
  const exec = (sql: string, args: unknown[]) => {
    if (sql === 'SELECT chips, at FROM users WHERE id = ?') {
      const row = users.get(args[0] as string)
      return row ? { chips: row.chips, at: row.at } : null
    }
    if (sql === 'UPDATE users SET claims = claims + 1 WHERE id = ? AND claims < ? RETURNING claims') {
      const [id, most] = args as [string, number]
      const row = users.get(id)
      if (!row || row.claims >= most) return null
      return { claims: ++row.claims }
    }
    if (sql === 'UPDATE users SET claims = claims - 1 WHERE id = ? AND claims > 0') {
      const row = users.get(args[0] as string)
      if (row && row.claims > 0) row.claims--
      return null
    }
    if (sql === 'UPDATE users SET chips = ? WHERE id = ? AND at IS NULL RETURNING chips') {
      const [chips, id] = args as [number, string]
      const row = users.get(id)
      if (!row || row.at !== null) return null
      row.chips = chips
      return { chips }
    }
    if (sql === 'SELECT at FROM users WHERE id = ?') {
      const row = users.get(args[0] as string)
      return row ? { at: row.at } : null
    }
    if (sql === 'UPDATE users SET at = ? WHERE id = ? AND at IS ? RETURNING chips') {
      const [at, id, from] = args as [string, string, string | null]
      const row = users.get(id)
      if (!row || row.at !== from) return null
      row.at = at
      return { chips: row.chips }
    }
    if (sql === 'UPDATE users SET chips = ?, at = NULL WHERE id = ? AND at = ?') {
      const [chips, id, at] = args as [number, string, string]
      const row = users.get(id)
      if (row && row.at === at) Object.assign(row, { chips, at: null })
      return null
    }
    if (sql === 'UPDATE users SET chips = ? WHERE id = ? AND at = ?') {
      const [chips, id, at] = args as [number, string, string]
      const row = users.get(id)
      if (row && row.at === at) row.chips = chips
      return null
    }
    throw new Error(`unexpected SQL: ${sql}`)
  }
  const prepare = (sql: string) => ({
    bind: (...args: unknown[]) => ({ first: async () => exec(sql, args), run: async () => (exec(sql, args), { success: true }) }),
  })
  return { prepare, batch: async (stmts: { run: () => Promise<unknown> }[]) => Promise.all(stmts.map((s) => s.run())) }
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
const socket = (id: string): Socket => {
  const ws: Socket = {
    id,
    readyState: WebSocket.OPEN,
    sent: [],
    send: (d) => ws.sent.push(JSON.parse(d)),
    attachment: { name: id },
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
  const users = new Map(players.map((id) => [id, { chips: 1000, at: null, claims: 0 } as Row]))
  const bj = new Map<string, { t: BlackjackTable; ctx: Ctx }>()
  const ddz = new Map<string, { t: DoudizhuTable; ctx: Ctx }>()
  const env = {
    DB: fakeDb(users),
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
  return { users, bj, ddz, env }
}

type Room = Awaited<ReturnType<typeof room>>

/** A player comes to a table (a socket open there). */
function come(table: { ctx: Ctx }, id: string) {
  const ws = socket(id)
  table.ctx.sockets.push(ws)
  return ws
}

/** A player goes from a table (its socket closed). */
function go(table: { ctx: Ctx }, id: string) {
  for (const ws of table.ctx.sockets) if (ws.id === id) ws.readyState = WebSocket.CLOSED
}

const say = (t: BlackjackTable | DoudizhuTable, ws: Socket, msg: object) => t.webSocketMessage(ws as unknown as WebSocket, JSON.stringify(msg))

/** Sits each player at the dou dizhu table (the others' seats are the robots'), as it seats those watching. */
async function sitDdz(r: Room, code: string, ids: string[]) {
  const { t, ctx } = r.ddz.get(code)!
  for (const id of ids) {
    come({ ctx }, id)
    await say(t, ctx.sockets.at(-1)!, { t: 'release' })
  }
  expect(t.saved!.ids.filter(Boolean)).toEqual(ids)
  return t
}

/** Sits each player at the blackjack table, from seat 0 on. */
async function sitBj(r: Room, code: string, ids: string[]) {
  const { t, ctx } = r.bj.get(code)!
  for (const [s, id] of ids.entries()) await say(t, come({ ctx }, id), { t: 'sit', seat: s })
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

describe('dou dizhu, then blackjack (留在本桌)', () => {
  test('the seat at another table holds the account there: it cannot sit here, and is told which seat it tried', async () => {
    const r = await room(['a'])
    await sitDdz(r, 'DD01', ['a'])
    const { t, ctx } = r.bj.get('BJ01')!
    const ws = come({ ctx }, 'a')
    await say(t, ws, { t: 'sit', seat: 3 })
    expect(ws.sent.at(-1)).toMatchObject({ t: 'elsewhere', code: `${DOUDIZHU_AT}DD01`, href: '/cards/doudizhu/?table=DD01', seat: 3 })
    expect(t.saved!.ids[3]).toBeNull()
    expect(r.users.get('a')!.at).toBe(`${DOUDIZHU_AT}DD01`)
  })

  test('between deals: up there at once, and sat here with the chips', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    go(r.ddz.get('DD01')!, 'a')
    const { t, ctx } = r.bj.get('BJ01')!
    await say(t, come({ ctx }, 'a'), { t: 'sit', seat: 3, release: true })
    expect(ddz.saved!.ids).toEqual([null, null, null])
    expect(t.saved!.ids[3]).toBe('a')
    expect(t.table!.chipsOf(3)).toBe(1000)
    expect(r.users.get('a')!.at).toBe('BJ01')
  })

  test('in a deal nobody else plays in: the robots play it out at once, it is settled, and the player sits here', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    ddz.table!.throwChip(10)
    ddz.table!.deal()
    go(r.ddz.get('DD01')!, 'a')
    const { t, ctx } = r.bj.get('BJ01')!
    await say(t, come({ ctx }, 'a'), { t: 'sit', seat: 3, release: true })
    expect(ddz.table!.live).toBe(false)
    expect(ddz.table!.snap().phase).toBe('done')
    expect(ddz.saved!.ids).toEqual([null, null, null])
    expect(t.saved!.ids[3]).toBe('a')
    // What the deal came to went back to the account, and came here with it.
    expect(t.table!.chipsOf(3)).toBe(r.users.get('a')!.chips)
    expect(t.table!.chipsOf(3)).not.toBe(1000)
    expect(r.users.get('a')!.at).toBe('BJ01')
  })

  test('in a deal another player plays on in: up once it is over, and told so; then it may sit here', async () => {
    const r = await room(['a', 'b'])
    const ddz = await sitDdz(r, 'DD01', ['a', 'b'])
    ddz.table!.deal()
    go(r.ddz.get('DD01')!, 'a')
    const { t, ctx } = r.bj.get('BJ01')!
    const ws = come({ ctx }, 'a')
    await say(t, ws, { t: 'sit', seat: 3, release: true })
    expect(ws.sent.at(-1)).toMatchObject({ t: 'elsewhere', code: `${DOUDIZHU_AT}DD01`, seat: 3, later: true })
    expect(ddz.table!.live).toBe(true)
    expect(ddz.saved!.leaving[0]).toBe(true)
    expect(t.saved!.ids[3]).toBeNull()
    expect(r.users.get('a')!.at).toBe(`${DOUDIZHU_AT}DD01`)
    // The deal played to its end (the robot plays for the one who got up), and they are up.
    for (let guard = 0; ddz.table!.live && guard < 300; guard++) {
      ddz.saved!.deadline = 0
      await ddz.alarm()
    }
    expect(ddz.table!.live).toBe(false)
    expect(ddz.saved!.ids).toEqual([null, 'b', null])
    expect(r.users.get('a')!.at).toBeNull()
    await say(t, ws, { t: 'sit', seat: 3, release: true })
    expect(t.saved!.ids[3]).toBe('a')
  })
})

describe('blackjack, then dou dizhu (留在本桌)', () => {
  test('between rounds: up there at once, and sat here with the chips', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    go(r.bj.get('BJ01')!, 'a')
    const ddz = await sitDdz(r, 'DD01', ['a'])
    expect(bj.saved!.ids[0]).toBeNull()
    expect(ddz.table!.snap().chips[0]).toBe(1000)
    expect(r.users.get('a')!.at).toBe(`${DOUDIZHU_AT}DD01`)
  })

  test('in a round nobody else is in: played out at once (every hand stands), settled, and the player sits here', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    dealBj(bj, [0])
    go(r.bj.get('BJ01')!, 'a')
    const ddz = await sitDdz(r, 'DD01', ['a'])
    expect(bj.table!.phase).toBe('done')
    expect(bj.saved!.ids[0]).toBeNull()
    expect(ddz.table!.snap().chips[0]).toBe(r.users.get('a')!.chips)
    expect(r.users.get('a')!.at).toBe(`${DOUDIZHU_AT}DD01`)
  })

  test('in a round another player is in: up once it is over, and told so; their hands stand meanwhile', async () => {
    const r = await room(['a', 'b'])
    const bj = await sitBj(r, 'BJ01', ['a', 'b'])
    dealBj(bj, [0, 1])
    go(r.bj.get('BJ01')!, 'a')
    const { t, ctx } = r.ddz.get('DD01')!
    const ws = come({ ctx }, 'a')
    await say(t, ws, { t: 'release' })
    expect(ws.sent.at(-1)).toMatchObject({ t: 'elsewhere', href: '/cards/blackjack/?table=BJ01', later: true })
    expect(t.saved!.ids).toEqual([null, null, null])
    expect(bj.saved!.ids[0]).toBe('a')
    expect(bj.saved!.leaving![0]).toBe(true)
    // The player who got up asks for no more cards: the turn is the other's (or the round is over).
    expect(bj.table!.phase === 'done' || bj.table!.turn === 1).toBe(true)
    if (bj.table!.phase === 'play') await say(bj, r.bj.get('BJ01')!.ctx.sockets.find((s) => s.id === 'b')!, { t: 'move', move: 'stand' })
    expect(bj.table!.phase).toBe('done')
    expect(bj.saved!.ids[0]).toBeNull()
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
    expect(r.users.get('a')!.at).toBeNull()
    expect(r.users.get('a')!.chips).not.toBe(1000)
  })

  test('blackjack, alone in a round: played out at once and settled, and the chips back to the account', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    dealBj(bj, [0])
    await say(bj, r.bj.get('BJ01')!.ctx.sockets[0], { t: 'leave' })
    expect(bj.table!.phase).toBe('done')
    expect(bj.saved!.ids[0]).toBeNull()
    expect(r.users.get('a')!.at).toBeNull()
    await expect(checkOut(r.env, 'BJ02', 'a')).resolves.toBeTypeOf('number')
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
    r.users.get('b')!.chips = 250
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
    expect(r.users.get('a')!.at).toBeNull()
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
    expect(r.users.get('a')!.chips).toBe(CHIPS_MAX)
    await expect(changeChips(r.env, 'nobody', { set: 1 })).resolves.toBeNull()
  })

  test('dou dizhu: the seat\'s, written back to the account between deals; in a deal too, settled on them', async () => {
    const r = await room(['a'])
    const ddz = await sitDdz(r, 'DD01', ['a'])
    const ws = r.ddz.get('DD01')!.ctx.sockets[0]
    await expect(changeChips(r.env, 'a', { add: 500 })).resolves.toBe(1500)
    expect(ddz.table!.chips[0]).toBe(1500)
    expect(r.users.get('a')).toMatchObject({ chips: 1500, at: `${DOUDIZHU_AT}DD01` })
    expect(ws.sent.at(-1)?.t).toBe('play')
    ddz.table!.throwChip(10)
    ddz.table!.deal()
    // (Never under what the deal would cost lost now: 底分 times 1, while it is bid for.)
    await expect(devChips(r.env, 'a')).resolves.toEqual({ chips: 1500, floor: 10 })
    await expect(changeChips(r.env, 'a', { set: 9 })).resolves.toBe(10)
    expect(ddz.table!.chips[0]).toBe(10)
    expect(ws.sent.at(-1)?.t).toBe('play')
    // (Written back once the deal is over; the robots play it out here, and nobody loses more than they have.)
    expect(r.users.get('a')!.chips).toBe(1500)
    for (let guard = 0; ddz.table!.live && guard < 300; guard++) playBot(ddz.table!, ddz.table!.turn)
    await say(ddz, ws, { t: 'auto', on: false })
    expect(ddz.table!.chips[0]).toBeGreaterThanOrEqual(0)
    expect(ddz.table!.chips[0]).toBe(10 + ddz.table!.snap().result!.deltas[0])
    expect(r.users.get('a')!.chips).toBe(ddz.table!.chips[0])
  })

  test('blackjack: between rounds, the seat\'s all, bet included (a bet more than that comes off its circle); in a round, those in hand', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    const ws = r.bj.get('BJ01')!.ctx.sockets[0]
    await say(bj, ws, { t: 'chip', chip: 100 })
    await expect(changeChips(r.env, 'a', { add: 1000 })).resolves.toBe(2000)
    expect(bj.table!.bet(0)).toBe(100)
    expect(bj.table!.chipsOf(0)).toBe(2000)
    await expect(changeChips(r.env, 'a', { set: 50 })).resolves.toBe(50)
    expect(bj.table!.bet(0)).toBe(0)
    expect(bj.table!.chipsOf(0)).toBe(50)
    expect(r.users.get('a')).toMatchObject({ chips: 50, at: 'BJ01' })
    await expect(changeChips(r.env, 'a', { set: 0 })).resolves.toBe(1)
    await changeChips(r.env, 'a', { set: 1000 })
    dealBj(bj, [0])
    await expect(devChips(r.env, 'a')).resolves.toEqual({ chips: 1000 - bj.table!.seat(0)!.hands[0].stake, floor: 0 })
    const stake = bj.table!.seat(0)!.hands[0].stake
    await expect(changeChips(r.env, 'a', { set: 5000 })).resolves.toBe(5000)
    await expect(changeChips(r.env, 'a', { add: -6000 })).resolves.toBe(0)
    await expect(changeChips(r.env, 'a', { add: 700 })).resolves.toBe(700)
    expect(bj.table!.seat(0)!.bankroll).toBe(700)
    expect(bj.table!.seat(0)!.hands[0].stake).toBe(stake)
    // (Written back once the round is over.)
    expect(r.users.get('a')!.chips).toBe(1000)
  })
})

describe('领取: chips given again, three times an account in all', () => {
  test('blackjack: only out of chips; three times, then never again; two taps at once take one claim', async () => {
    const r = await room(['a'])
    const bj = await sitBj(r, 'BJ01', ['a'])
    const ws = r.bj.get('BJ01')!.ctx.sockets[0]
    await say(bj, ws, { t: 'refill' })
    expect(bj.table!.chipsOf(0)).toBe(1000)
    expect(r.users.get('a')!.claims).toBe(0)
    for (let n = 1; n <= 3; n++) {
      bj.table!.setChips(0, 0)
      await Promise.all([say(bj, ws, { t: 'refill' }), say(bj, ws, { t: 'refill' })])
      expect(bj.table!.chipsOf(0)).toBe(1000)
      expect(r.users.get('a')!.claims).toBe(n)
    }
    bj.table!.setChips(0, 0)
    await say(bj, ws, { t: 'refill' })
    expect(bj.table!.chipsOf(0)).toBe(0)
    expect(r.users.get('a')!.claims).toBe(3)
  })

  test('dou dizhu: between deals, out of chips; the same three claims as at blackjack', async () => {
    const r = await room(['a'])
    r.users.get('a')!.claims = 2
    const ddz = await sitDdz(r, 'DD01', ['a'])
    const ws = r.ddz.get('DD01')!.ctx.sockets[0]
    ddz.table!.setChips(0, 0)
    await say(ddz, ws, { t: 'refill' })
    expect(ddz.table!.chips[0]).toBe(1000)
    expect(r.users.get('a')).toMatchObject({ chips: 1000, claims: 3 })
    ddz.table!.setChips(0, 0)
    await say(ddz, ws, { t: 'refill' })
    expect(ddz.table!.chips[0]).toBe(0)
  })

  test('the dev panel\'s chips take no claim', async () => {
    const r = await room(['a'])
    await changeChips(r.env, 'a', { set: 0 })
    await changeChips(r.env, 'a', { add: 1000 })
    expect(r.users.get('a')!.claims).toBe(0)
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
    await expect(changeChips(r.env, 'a', { set: 3 })).resolves.toBe(3)
    await expect(changeChips(r.env, 'a', { add: -100 })).resolves.toBe(0)
    ddz.table!.setChips(0, 5000)
    const t = ddz.table!
    t.throwChip(10)
    t.deal()
    // The player bids 3 and is the landlord, if the bidding comes to them; the robots pass.
    for (let guard = 0; t.phase === 'bid' && guard < 10; guard++) t.bid(t.turn, t.turn === 0 ? 3 : 0)
    if (t.phase !== 'play') return
    const landlord = t.snap().landlord
    const stake = 10 * t.snap().times
    await expect(devChips(r.env, 'a')).resolves.toEqual({ chips: 5000, floor: landlord === 0 ? stake * 2 : stake })
    await expect(changeChips(r.env, 'a', { set: 0 })).resolves.toBe(landlord === 0 ? stake * 2 : stake)
  })

  test('away from the tables: down to 0', async () => {
    const r = await room(['a'])
    await expect(devChips(r.env, 'a')).resolves.toEqual({ chips: 1000, floor: 0 })
    await expect(changeChips(r.env, 'a', { set: 0 })).resolves.toBe(0)
  })
})
