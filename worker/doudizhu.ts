// An online dou dizhu table: one Durable Object per table, three seats, each player on their own
// device. A seat nobody sits in is a robot's (src/cards/doudizhu/bot.ts), so one player alone can play,
// and a player who turned on 托管 or got up during the deal is played for by the robot, as is the
// one turn of a player whose time ran out (托管 is not turned on for it).
// The table deals and keeps the cards; a player is sent the others' cards only face down (hidden).
//
// The chips are the players' accounts' (worker/seats.ts): taken from the account as the player sits
// down, written back to it between deals, and given back with the seat.
//
// A player comes to the table and sits in a free seat, if there is one and no deal is on; otherwise
// they watch, and sit once the deal is over. Before each deal the table's host (whoever sat first, while they sit
// here) throws chips on the table for 底分, never more than the fewest chips at the table, and presses 开始; each
// other player here takes it (确认) or sends it back (拒绝). The deal comes when every player here is ready. Each
// player's every bid and play has its clock, BID_MS and TURN_MS, alone with the robots too, and gone
// too (a phone puts the page away and comes back): the robot plays that turn only once it runs out.
// Once two or more players are here, READY_MS from the first one ready, after which those not ready
// get up. A player who has gone keeps their seat for HOLD_MS; a table nobody is at goes after IDLE_MS.

import { DurableObject } from 'cloudflare:workers'

import { playAt } from '../src/cards/doudizhu/ai'
import { LEVELS, type Level } from '../src/shared/levels'
import { playBot } from '../src/cards/doudizhu/bot'
import { CHIPS } from '../src/cards/chips'
import { SEATS, Table, hidden, type TableEvent, type TableState } from '../src/cards/doudizhu/game'
import { BID_MS, STEP_MS, TURN_MS, type DdzInfo, type FromDdz, type ToDdz } from '../src/cards/doudizhu/net'
import { START } from '../src/cards/chips'
import { isUserId } from '../src/shared/codes'
import { DDZ, checkIn, checkOut, chipsAfter, claim, unclaim, pageOf, releaseElsewhere, releaseWay, writeChips, type ChipsChange, type DevChips, type SeatsEnv } from './seats'

const READY_MS = 20_000
/** A robot's pause before it moves, as a player would (ms). */
const BOT_MS = 1100
/** How long past a robot's move its clock still shows the whole first second (ms; see after). */
const FACE_HOLD_MS = 600
const HOLD_MS = 3 * 60_000
const IDLE_MS = 30 * 60_000

type Saved = {
  code: string
  table: TableState
  /** Who sits in each seat (user ids; null: the robot), and their names. */
  ids: (string | null)[]
  names: string[]
  /** The chips each seat's account was last written with. */
  paid: number[]
  ready: boolean[]
  auto: boolean[]
  /** When each seat's player went (epoch ms); 0 while they are here. */
  away: number[]
  /** Who got up during a deal: they leave once it is over. */
  leaving: boolean[]
  clock: 'bid' | 'play' | 'ready' | 'robot' | null
  /** When the clock runs out (epoch ms). */
  deadline: number
  /** When the clock the players see runs out (epoch ms): a robot's turn shows a player's whole clock, though it moves sooner. */
  face?: number
  /** The robots' level (the plain robot's: normal, if none was chosen). */
  level?: Level
  /** The table's host, who throws 底分: whoever sat first, while they sit here (user id). */
  host?: string | null
  touched: number
}

/** Shuffles from the platform's random numbers: nobody can work the deck out. */
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

const shownIn = (events: TableEvent[]) => events.reduce((t, e) => t + (STEP_MS[e.kind] ?? STEP_MS.other), 0)

export class DdzTable extends DurableObject<SeatsEnv> {
  saved: Saved | null = null
  table: Table | null = null
  /** Accounts on their way onto or off this table's seats (their D1 row being written): still this table's. */
  private moving = new Set<string>()
  /** Accounts whose claim of chips (领取) is being written. */
  private claiming = new Set<string>()

  constructor(ctx: DurableObjectState, env: SeatsEnv) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.saved = (await ctx.storage.get<Saved>('table')) ?? null
      if (this.saved) this.table = new Table({ rnd }, this.saved.table)
    })
  }

  private get at() {
    return DDZ + this.saved!.code
  }

  /** Called by the Worker for a new code (a table asks nothing of the player making it). False if the code is already a table. */
  async create(code: string, _asked?: unknown) {
    if (this.saved) return false
    this.table = new Table({ rnd })
    this.saved = {
      code,
      table: this.table.state(),
      ids: Array(SEATS).fill(null),
      names: Array(SEATS).fill(''),
      paid: Array(SEATS).fill(0),
      ready: Array(SEATS).fill(false),
      auto: Array(SEATS).fill(false),
      away: Array(SEATS).fill(0),
      leaving: Array(SEATS).fill(false),
      clock: null,
      deadline: 0,
      touched: Date.now(),
    }
    await this.save()
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS)
    return true
  }

  /** Whether this player still has a seat here (to go back to it). */
  async back(id: string) {
    return !!this.saved && (this.saved.ids.includes(id) || this.moving.has(id))
  }

  /** This player's seat given up, for them to sit at another table (worker/seats.ts): true once it is (see giveUp). */
  async release(id: string) {
    const saved = this.saved
    if (!saved || !this.table) return true
    const seat = saved.ids.indexOf(id)
    if (seat < 0) return !this.moving.has(id)
    saved.touched = Date.now()
    // A page of theirs still open here watches from now on: it is not sat down again (seatWatchers).
    for (const ws of this.ctx.getWebSockets(id)) ws.serializeAttachment({ ...(ws.deserializeAttachment() as object | null), left: true })
    const up = await this.giveUp(seat)
    await this.after()
    return up
  }

  /** This player's chips, as the dev panel sees them (seats.ts, DevChips; the table's floor). Null with no seat here. */
  async devChips(id: string): Promise<DevChips | null> {
    const seat = this.saved ? this.saved.ids.indexOf(id) : -1
    const table = this.table
    if (!table || seat < 0) return null
    return { chips: table.chips[seat] ?? 0, floor: table.floor(seat) }
  }

  /**
   * The dev panel's change of this player's chips (seats.ts, changeChips), at any time, never under the table's floor:
   * in a deal, it is settled on them when it ends. Written back to the account between deals, as ever. Null with no
   * seat here.
   */
  async changeChips(id: string, change: ChipsChange): Promise<DevChips | null> {
    const saved = this.saved
    const table = this.table
    const seat = saved ? saved.ids.indexOf(id) : -1
    const now = await this.devChips(id)
    if (!saved || !table || !now) return null
    const chips = chipsAfter(now.chips, change, now.floor)
    if (!table.changeChips(seat, chips)) return null
    saved.touched = Date.now()
    await this.after()
    return { chips, floor: now.floor }
  }

  async fetch(request: Request) {
    const id = request.headers.get('X-User-Id') ?? ''
    const [client, server] = Object.values(new WebSocketPair())
    const saved = this.saved
    if (!saved || !this.table || !isUserId(id)) {
      // Accepted only to say why, then closed.
      server.accept()
      send(server, { t: 'error', code: 'missing' })
      server.close(4004, 'missing')
      return new Response(null, { status: 101, webSocket: client })
    }
    // The same player in another tab: the newer one is the one at the table.
    for (const old of this.ctx.getWebSockets(id)) {
      send(old, { t: 'error', code: 'replaced' })
      old.close(4000, 'replaced')
    }
    this.ctx.acceptWebSocket(server, [id])
    const name = decodeURIComponent(request.headers.get('X-User-Name') ?? '')
    server.serializeAttachment({ name })
    const seat = saved.ids.indexOf(id)
    if (seat >= 0) {
      saved.away[seat] = 0
      saved.leaving[seat] = false
      saved.names[seat] = name
    }
    saved.touched = Date.now()
    send(server, { t: 'hello', snap: hidden(this.table.snap(), seat), info: this.info(seat) })
    await this.after()
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const saved = this.saved
    const table = this.table
    if (!saved || !table || typeof data !== 'string' || data.length > 500) return
    let msg: ToDdz
    try {
      msg = JSON.parse(data)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    const id = this.ctx.getTags(ws)[0]
    const seat = saved.ids.indexOf(id)
    saved.touched = Date.now()
    if (seat < 0) {
      // Watching only: nothing to say, but to give up a seat at another table to sit here (留在本桌).
      if (msg.t !== 'release') return
      ws.serializeAttachment({ ...(ws.deserializeAttachment() as object | null), left: false })
      const still = await releaseElsewhere(this.env, this.at, id)
      if (still) return send(ws, { t: 'elsewhere', href: pageOf(still), later: true })
      return await this.after()
    }

    const host = this.hostSeat()
    if (msg.t === 'ready') {
      if (table.live || saved.ready[seat]) return
      // The host's 开始, with 底分 thrown; another's 确认, once the host's is, with the chips to cover it.
      if (seat === host ? table.base < CHIPS[0] || table.base > this.most() : !saved.ready[host] || (table.chips[seat] ?? 0) < table.base) return
      saved.ready[seat] = true
    } else if (msg.t === 'chip' || msg.t === 'unchip' || msg.t === 'clear') {
      if (table.live || seat !== host) return
      if (msg.t === 'chip') {
        // (Never more than the fewest chips at the table.)
        const chip = Number(msg.chip)
        if (!(CHIPS as readonly number[]).includes(chip) || table.base + chip > this.most() || !table.throwChip(chip)) return
      } else if (!(msg.t === 'unchip' ? table.takeChip() : table.clearPot())) return
      // 底分 changed: taken again by everyone.
      saved.ready.fill(false)
    } else if (msg.t === 'refuse') {
      if (table.live || seat === host || !saved.ready[host]) return
      saved.ready.fill(false)
    } else if (msg.t === 'bid') {
      if (table.turn !== seat || !table.bid(seat, Number(msg.n))) return
    } else if (msg.t === 'play') {
      if (!Array.isArray(msg.ids) || msg.ids.length > 20 || !msg.ids.every((x) => Number.isInteger(x)) || !table.play(seat, msg.ids)) return
    } else if (msg.t === 'pass') {
      if (!table.pass(seat)) return
    } else if (msg.t === 'auto') {
      saved.auto[seat] = !!msg.on
    } else if (msg.t === 'leave') {
      // (Watching from here on, till this page goes: not sat down again between deals.)
      ws.serializeAttachment({ ...(ws.deserializeAttachment() as object | null), left: true })
      await this.giveUp(seat)
    } else if (msg.t === 'refill') {
      // Out of chips between deals, and with a claim left on the account (one at a time: a second tap meanwhile asks for nothing).
      const broke = (s: number) => !table.live && (table.chips[s] ?? 0) < CHIPS[0]
      if (!broke(seat) || this.claiming.has(id)) return
      this.claiming.add(id)
      try {
        if ((await claim(this.env, id)) === null) return
        // (Still out of chips, and still sat here.)
        const now = saved.ids.indexOf(id)
        if (now < 0 || !broke(now)) return await unclaim(this.env, id)
        table.setChips(now, (table.chips[now] ?? 0) + START)
      } finally {
        this.claiming.delete(id)
      }
    } else if (msg.t === 'level') {
      if (table.live || !LEVELS.includes(msg.level)) return
      saved.level = msg.level
    } else return
    await this.after()
  }

  async webSocketClose(ws: WebSocket) {
    const saved = this.saved
    if (!saved || !this.table) return
    const id = this.ctx.getTags(ws)[0]
    const seat = saved.ids.indexOf(id)
    if (seat >= 0 && !this.online(seat, ws)) saved.away[seat] = Date.now()
    saved.touched = Date.now()
    await this.after(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }

  async alarm() {
    const saved = this.saved
    const table = this.table
    if (!saved || !table) return
    const now = Date.now()
    if (this.sockets().length === 0 && now - saved.touched >= IDLE_MS) {
      // A deal still on is played out by the robots, so the chips on it are settled too.
      for (let guard = 0; table.live && guard < 300; guard++) playBot(table, table.turn)
      table.drain()
      for (let s = 0; s < SEATS; s++) {
        const id = saved.ids[s]
        if (id) await checkIn(this.env, this.at, id, table.chips[s] ?? 0)
      }
      await this.ctx.storage.deleteAll()
      this.saved = null
      this.table = null
      return
    }
    if (saved.clock && now >= saved.deadline) {
      const clock = saved.clock
      saved.clock = null
      if (clock === 'ready') {
        // Those here and not ready get up, so the others can play.
        for (let s = 0; s < SEATS; s++) if (saved.ids[s] && this.online(s) && !saved.ready[s]) await this.stand(s)
      } else if (table.live && table.turn >= 0) {
        // The robot at the table's level in a seat nobody sits in, or a player's who has got up; the plain robot for
        // 托管 and for a turn run out.
        const s = table.turn
        if (clock === 'robot' && (!saved.ids[s] || saved.leaving[s])) playAt(table, s, saved.level ?? 'normal', rnd)
        else playBot(table, s)
      }
    }
    await this.after()
  }

  // ── The game ──────────────────────────────────────────────────────────────

  /** The seat of the table's host (-1: nobody sits here). */
  private hostSeat() {
    const saved = this.saved!
    return saved.host ? saved.ids.indexOf(saved.host) : -1
  }

  /** The most 底分 may be: the fewest chips of those sat here (a robot's have no end). */
  private most() {
    const saved = this.saved!
    const table = this.table!
    return Math.min(...[0, 1, 2].map((s) => (saved.ids[s] ? (table.chips[s] ?? Infinity) : Infinity)))
  }

  /** Whether the robot plays seat s at once: nobody sits there, or its player asked it to (托管) or got up. A player who has only gone keeps their turn's clock. */
  private robot(s: number) {
    const saved = this.saved!
    return !saved.ids[s] || saved.auto[s] || saved.leaving[s]
  }

  /** After any change: seats taken and given up, the deal if everyone is ready, the clocks, and the players told. */
  private async after(closing?: WebSocket) {
    const saved = this.saved!
    const table = this.table!
    const now = Date.now()
    if (!table.live) {
      // Out of the game now: those who got up during the deal, and those gone longer than their seat is held.
      for (let s = 0; s < SEATS; s++) if (saved.ids[s] && (saved.leaving[s] || (saved.away[s] && now - saved.away[s] >= HOLD_MS))) await this.stand(s)
      await this.seatWatchers(closing)
      // The host: whoever sat first, while they sit here; then whoever sits first of those left, by seat. A new host
      // throws 底分 again, from the chips the last one threw.
      if (!saved.host || !saved.ids.includes(saved.host)) {
        saved.host = saved.ids.find(Boolean) ?? null
        saved.ready.fill(false)
      }
      // 底分 never more than the fewest chips at the table (someone with fewer sat down, or lost): the last chips thrown
      // taken back till it fits, and taken again by everyone.
      if (table.fitPot(this.most())) saved.ready.fill(false)
      // Everyone here ready, the host's 底分 thrown and taken: the deal.
      const here = [0, 1, 2].filter((s) => saved.ids[s] && this.online(s, closing))
      const host = this.hostSeat()
      if (here.length && host >= 0 && saved.ready[host] && table.base >= CHIPS[0] && here.every((s) => saved.ready[s])) {
        for (let s = 0; s < SEATS; s++) saved.ready[s] = false
        table.deal()
      }
    }
    const events = table.drain()
    const shown = now + shownIn(events)
    const crowd = [0, 1, 2].filter((s) => saved.ids[s] && this.online(s, closing)).length >= 2
    if (table.live && table.turn >= 0) {
      // A clock for each move (a robot's a short one): started once the players have seen what came before. (A
      // player going or coming back starts none: their turn's clock runs on.)
      const kind = this.robot(table.turn) ? 'robot' : table.phase === 'bid' ? 'bid' : 'play'
      if (events.length || saved.clock !== kind) {
        // (A player handing their turn to the robot keeps the clock they see.)
        const fresh = events.length > 0 || saved.clock === null || saved.clock === 'ready'
        saved.clock = kind
        saved.deadline = shown + (kind === 'robot' ? BOT_MS : kind === 'bid' ? BID_MS : TURN_MS)
        // A robot's is a whole clock, its first second held past the robot's move (BOT_MS, and FACE_HOLD_MS for the
        // message on its way): a second ticked off just as it plays showed for a blink, and then the clock was gone.
        saved.face = kind !== 'robot' ? saved.deadline : fresh || !saved.face ? shown + BOT_MS + FACE_HOLD_MS - 1000 + (table.phase === 'bid' ? BID_MS : TURN_MS) : saved.face
      }
    } else if (!table.live && crowd && saved.ready.some(Boolean)) {
      if (saved.clock !== 'ready') {
        saved.clock = 'ready'
        saved.deadline = saved.face = shown + READY_MS
      }
    } else saved.clock = null

    saved.table = table.state()
    await this.payOut()
    if (events.length) for (const ws of this.sockets(closing)) this.tell(ws, (s) => ({ t: 'play', events: events.map((e) => ({ kind: e.kind, snap: hidden(e.snap, s) })), info: this.info(s, closing) }))
    else for (const ws of this.sockets(closing)) this.tell(ws, (s) => ({ t: 'info', info: this.info(s, closing) }))
    await this.save()
    await this.schedule()
  }

  // ── Accounts ──────────────────────────────────────────────────────────────

  /** Those watching sit down in the free seats, between deals, the first come first. */
  private async seatWatchers(closing?: WebSocket) {
    const saved = this.saved!
    const table = this.table!
    for (const ws of this.sockets(closing)) {
      const id = this.ctx.getTags(ws)[0]
      if (saved.ids.includes(id) || this.moving.has(id) || (ws.deserializeAttachment() as { left?: boolean } | null)?.left) continue
      const s = saved.ids.indexOf(null)
      if (s < 0 || table.live) return
      this.moving.add(id)
      try {
        // The account's chips come to the table with it (none if it is at another).
        const out = await checkOut(this.env, this.at, id)
        if (out && typeof out === 'object') {
          send(ws, { t: 'elsewhere', href: pageOf(out.elsewhere) })
          continue
        }
        if (out === null) continue
        if (saved.ids[s] || table.live) {
          await checkIn(this.env, this.at, id, out)
          continue
        }
        saved.ids[s] = id
        saved.names[s] = (ws.deserializeAttachment() as { name?: string } | null)?.name ?? ''
        saved.paid[s] = out
        saved.ready[s] = false
        saved.auto[s] = false
        saved.away[s] = 0
        saved.leaving[s] = false
        table.setChips(s, out)
      } finally {
        this.moving.delete(id)
      }
    }
  }

  /**
   * The seat's player gives it up (seats.ts, Release): between deals, up at once; in a deal nobody else here plays
   * in, the deal played out at once by the robots and settled, then up; else up once it is over (the robot plays for
   * them meanwhile). True once they are up.
   */
  private async giveUp(s: number) {
    const saved = this.saved!
    const table = this.table!
    const way = releaseWay(table.live, [0, 1, 2].some((o) => o !== s && this.online(o)))
    if (way === 'playOut') for (let guard = 0; table.live && guard < 300; guard++) playBot(table, table.turn)
    if (way !== 'later' && (await this.stand(s))) return true
    saved.leaving[s] = true
    return false
  }

  /** The seat's player gets up, their chips back to their account (not during a deal): the robot's seat again. */
  private async stand(s: number) {
    const saved = this.saved!
    const table = this.table!
    const id = saved.ids[s]
    if (!id || table.live) return false
    const chips = table.chips[s] ?? 0
    saved.ids[s] = null
    saved.names[s] = ''
    saved.ready[s] = false
    saved.auto[s] = false
    saved.away[s] = 0
    saved.leaving[s] = false
    table.setChips(s, null)
    // Still this table's (back) till its account has the chips: no other table takes it with the old count meanwhile.
    this.moving.add(id)
    try {
      await checkIn(this.env, this.at, id, chips)
    } finally {
      this.moving.delete(id)
    }
    return true
  }

  /** The accounts written with their chips, between deals. */
  private async payOut() {
    const saved = this.saved!
    const table = this.table!
    if (table.live) return
    const writes: D1PreparedStatement[] = []
    const paid: [number, number][] = []
    for (let s = 0; s < SEATS; s++) {
      const id = saved.ids[s]
      const chips = table.chips[s]
      if (!id || chips === null || chips === saved.paid[s]) continue
      paid.push([s, chips])
      writes.push(writeChips(this.env, this.at, id, chips))
    }
    if (!writes.length) return
    await this.env.DB.batch(writes)
    // (Only once written: a write that failed is tried again next time.)
    for (const [s, chips] of paid) saved.paid[s] = chips
  }

  private info(seat: number, closing?: WebSocket): DdzInfo {
    const saved = this.saved!
    const table = this.table!
    return {
      players: saved.ids.map((id, s) => (id ? { id, name: saved.names[s], online: this.online(s, closing), ready: saved.ready[s], auto: saved.auto[s] } : null)),
      seat,
      phase: table.phase,
      turn: table.turn,
      // Every turn shows a player's whole clock, a robot's too (its own short pause is not shown).
      clock: saved.clock
        ? { kind: saved.clock === 'robot' ? (table.phase === 'bid' ? 'bid' : 'play') : saved.clock, left: Math.max(0, (saved.face ?? saved.deadline) - Date.now()) }
        : null,
      level: saved.level ?? 'normal',
      host: this.hostSeat(),
    }
  }

  // ── Plumbing ──────────────────────────────────────────────────────────────

  private sockets(except?: WebSocket) {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN)
  }

  /** The seat's player is here (a socket open), leaving out `except` (one closing). */
  private online(s: number, except?: WebSocket) {
    const id = this.saved!.ids[s]
    return !!id && this.ctx.getWebSockets(id).some((ws) => ws !== except && ws.readyState === WebSocket.OPEN)
  }

  /** Sends a socket what `msg` makes for its player's seat. */
  private tell(ws: WebSocket, msg: (seat: number) => FromDdz) {
    send(ws, msg(this.saved!.ids.indexOf(this.ctx.getTags(ws)[0])))
  }

  private async save() {
    if (this.saved) await this.ctx.storage.put('table', this.saved)
  }

  /** One alarm: the clock, a seat held for a player who went, or the table cleared once everybody has gone. */
  private async schedule() {
    const saved = this.saved
    if (!saved) return
    const times = [saved.touched + IDLE_MS]
    if (saved.clock) times.push(saved.deadline)
    // (A seat in a deal is given up once it is over: see after.)
    for (let s = 0; s < SEATS; s++) if (saved.ids[s] && saved.away[s] && !this.table?.live) times.push(saved.away[s] + HOLD_MS)
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, Math.min(...times)))
  }
}

function send(ws: WebSocket, msg: FromDdz) {
  try {
    ws.send(JSON.stringify(msg))
  } catch {
    // Closed already.
  }
}
