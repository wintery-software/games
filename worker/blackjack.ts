// An online blackjack table: one Durable Object per table, up to seven players, each on their own
// device. The table deals, plays the dealer and settles, with the same rules as the single-player
// game (src/cards/blackjack/game.ts); the players only say what they do (src/cards/blackjack/net.ts). The dealer's
// hole card and the shoe stay here: a player is sent a card only once it is face up.
//
// The chips are the players' accounts' (worker/auth.ts): taken from the account as the player sits
// down (the account is then at this table, and can sit at no other), written back to it whenever
// none are in play, and given back with the seat.
//
// Clocks, once two or more sit here and are here (one alone with seats kept for players who have
// gone is not hurried): the deal comes when every player at the table (and here) is
// ready, or BET_MS after the first chip is down; insurance waits INSURANCE_MS; each decision
// TURN_MS, after which the hand stands. Alone, nothing is timed (but a player who has gone).
// A player who has gone keeps their seat for HOLD_MS; a table nobody is at goes after IDLE_MS.

import { DurableObject } from 'cloudflare:workers'

import { SEAT_COUNT, Table, hidden, type TableEvent, type TableState } from '../src/cards/blackjack/game'
import { CHIPS, type Chip } from '../src/cards/chips'
import { type FromTable, type Info, type ToTable } from '../src/cards/blackjack/net'
import { START } from '../src/cards/chips'
import { isUserId } from '../src/shared/codes'
import { checkIn, checkOut, chipsAfter, claim, unclaim, pageOf, releaseElsewhere, releaseWay, writeChips, type ChipsChange, type DevChips, type SeatsEnv } from './seats'

const BET_MS = 15_000
const INSURANCE_MS = 10_000
const TURN_MS = 20_000
/** A player not here when their turn comes gets this long (they may be on their way back). */
const AWAY_TURN_MS = 5_000
const HOLD_MS = 3 * 60_000
const IDLE_MS = 30 * 60_000
/** About how long a step takes to be shown on the players' screens (ms): a clock starts once they have seen it all. */
const STEP_MS = 420

type TableEnv = SeatsEnv

type Saved = {
  code: string
  table: TableState
  /** Who sits in each seat (user ids), and their names. */
  ids: (string | null)[]
  names: string[]
  /** The chips each seat's account was last written with. */
  paid: number[]
  ready: boolean[]
  /** When each seat's player went (epoch ms); 0 while they are here. */
  away: number[]
  /** Who got up while their chips were in play: they leave once the round is over. (Absent in tables saved before it.) */
  leaving?: boolean[]
  clock: 'bet' | 'insurance' | 'turn' | null
  /** When the clock runs out (epoch ms). */
  deadline: number
  /** When the turn's clock started (epoch ms): one who comes back on their turn has its full time from then, no more. */
  turnAt?: number
  touched: number
}

/** Shuffles from the platform's random numbers: nobody can work the shoe out. */
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

export class CardTable extends DurableObject<TableEnv> {
  saved: Saved | null = null
  table: Table | null = null
  /** Accounts on their way onto or off this table's seats (their D1 row being written): still this table's. */
  private moving = new Set<string>()
  /** Accounts whose claim of chips (领取) is being written. */
  private claiming = new Set<string>()

  constructor(ctx: DurableObjectState, env: TableEnv) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.saved = (await ctx.storage.get<Saved>('table')) ?? null
      if (this.saved) this.table = new Table({ rnd }, this.saved.table)
    })
  }

  /** Called by the Worker for a new code (a table asks nothing of the player making it). False if the code is already a table. */
  async create(code: string, _asked?: unknown) {
    if (this.saved) return false
    this.table = new Table({ rnd })
    this.saved = {
      code,
      table: this.table.state(),
      ids: Array(SEAT_COUNT).fill(null),
      names: Array(SEAT_COUNT).fill(''),
      paid: Array(SEAT_COUNT).fill(0),
      ready: Array(SEAT_COUNT).fill(false),
      away: Array(SEAT_COUNT).fill(0),
      leaving: Array(SEAT_COUNT).fill(false),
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
    const up = await this.giveUp(seat)
    await this.after()
    return up
  }

  /**
   * This player's chips, as the dev panel sees them (seats.ts, DevChips). Between rounds, all of them, the bet on the
   * circle too, and never under the table's least bet (to play the next round); in a round, those in hand, which may
   * all go (the stakes were taken off them as they went on the circle). Null with no seat here.
   */
  async devChips(id: string): Promise<DevChips | null> {
    const table = this.table
    const seat = this.saved ? this.saved.ids.indexOf(id) : -1
    const view = table?.seat(seat)
    if (!table || !view) return null
    return table.phase === 'bet' || table.phase === 'done' ? { chips: table.chipsOf(seat), floor: CHIPS[0] } : { chips: view.bankroll, floor: 0 }
  }

  /**
   * The dev panel's change of this player's chips (seats.ts, changeChips), at any time (see devChips): in a round, the
   * stakes riding on the hands are left as they are. Written back to the account between rounds, as ever. Null with
   * no seat here.
   */
  async changeChips(id: string, change: ChipsChange): Promise<DevChips | null> {
    const saved = this.saved
    const table = this.table
    const seat = saved ? saved.ids.indexOf(id) : -1
    const now = await this.devChips(id)
    if (!saved || !table || !now) return null
    const chips = chipsAfter(now.chips, change, now.floor)
    if (table.phase === 'bet' || table.phase === 'done') {
      // (A bet more than the chips left comes off its circle: the player is not ready with it any more.)
      if (chips < table.bet(seat)) saved.ready[seat] = false
      if (!table.setChips(seat, chips)) return null
    } else table.setBankroll(seat, chips)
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
      if (saved.leaving) saved.leaving[seat] = false
      saved.names[seat] = name
    }
    saved.touched = Date.now()
    // Back at the table on their own turn: their clock starts again (if there is one: see after).
    if (seat >= 0 && saved.clock === 'turn' && this.table.turn === seat) saved.deadline = Math.max(saved.deadline, (saved.turnAt ?? Date.now()) + TURN_MS)
    send(server, { t: 'hello', snap: hidden(this.table.snap()), info: this.info() })
    await this.after()
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const saved = this.saved
    const table = this.table
    if (!saved || !table || typeof data !== 'string' || data.length > 500) return
    let msg: ToTable
    try {
      msg = JSON.parse(data)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    const id = this.ctx.getTags(ws)[0]
    const seat = saved.ids.indexOf(id)
    saved.touched = Date.now()
    const wasDone = table.phase === 'done'

    if (msg.t === 'sit' && seat >= 0) {
      // Sat here already: to another seat, with everything the seat's player has (not while their chips are in play).
      const s = msg.seat
      if (this.moving.has(id) || saved.ids[s] || !table.move(seat, s)) return
      for (const k of ['ids', 'names', 'paid', 'ready', 'away', 'leaving'] as const) {
        const list = saved[k] as unknown[] | undefined
        if (!list) continue
        list[s] = list[seat]
        list[seat] = k === 'ids' ? null : k === 'names' ? '' : k === 'paid' || k === 'away' ? 0 : false
      }
      saved.ready[s] = false
    } else if (msg.t === 'sit') {
      const s = msg.seat
      // (One sit at a time for an account: a second, while the first waits on D1, would find the account here already.)
      if (this.moving.has(id) || !Number.isInteger(s) || s < 0 || s >= SEAT_COUNT || saved.ids[s]) return
      this.moving.add(id)
      try {
        // Its seat at another table given up first, if the player asked (留在本桌): up there once its round is over, if others play on in it.
        const still = msg.release ? await releaseElsewhere(this.env, saved.code, id) : null
        if (still) return send(ws, { t: 'elsewhere', code: still, href: pageOf(still), seat: s, later: true })
        // The account's chips come to the table with it (none if they are at another).
        const out = await checkOut(this.env, saved.code, id)
        if (out && typeof out === 'object') return send(ws, { t: 'elsewhere', code: out.elsewhere, href: pageOf(out.elsewhere), seat: s })
        if (out === null) return
        if (saved.ids[s] || !table.sit(s, out)) {
          await checkIn(this.env, saved.code, id, out)
          return
        }
        saved.ids[s] = id
        saved.names[s] = (ws.deserializeAttachment() as { name?: string } | null)?.name ?? ''
        saved.paid[s] = out
        saved.ready[s] = false
        saved.away[s] = 0
      } finally {
        this.moving.delete(id)
      }
    } else if (seat < 0) {
      // Watching only: nothing else to say.
      return
    } else if (msg.t === 'leave') {
      await this.giveUp(seat)
    } else if (msg.t === 'chip') {
      if (!CHIPS.includes(msg.chip as Chip)) return
      if (!(msg.off ? table.removeChip(seat, msg.chip) : table.addChip(seat, msg.chip))) return
      saved.ready[seat] = false
    } else if (msg.t === 'clear') {
      if (!table.clearBet(seat)) return
      saved.ready[seat] = false
    } else if (msg.t === 'allIn') {
      if (!table.allIn(seat)) return
      saved.ready[seat] = false
    } else if (msg.t === 'rebet') {
      if ((msg.times !== 1 && msg.times !== 2) || !table.rebet(seat, msg.times)) return
      saved.ready[seat] = false
    } else if (msg.t === 'ready') {
      if (table.phase !== 'bet' && table.phase !== 'done') return
      if (!table.bet(seat) && !table.rebet(seat, 1)) return
    } else if (msg.t === 'insure') {
      if (!table.insure(seat, !!msg.take)) return
    } else if (msg.t === 'move') {
      const ok =
        msg.move === 'hit' ? table.hit(seat)
        : msg.move === 'stand' ? table.stand(seat)
        : msg.move === 'double' ? table.double(seat)
        : msg.move === 'split' ? table.split(seat)
        : false
      if (!ok) return
    } else if (msg.t === 'refill') {
      // Out of chips, and with a claim left on the account (one at a time: a second tap meanwhile asks for nothing).
      const broke = (s: number) => {
        const v = table.seat(s)
        return !!v && v.bankroll + table.bet(s) < CHIPS[0]
      }
      if (!broke(seat) || this.claiming.has(id)) return
      this.claiming.add(id)
      try {
        if ((await claim(this.env, id)) === null) return
        // (Still out of chips, in the seat it may have moved from meanwhile.)
        const now = saved.ids.indexOf(id)
        if (now < 0 || !broke(now) || !table.refill(now, START)) return await unclaim(this.env, id)
      } finally {
        this.claiming.delete(id)
      }
    } else return

    // The first chip of a new round clears the last one away: nobody is ready for it yet.
    if (wasDone && table.phase === 'bet' && msg.t !== 'sit') saved.ready.fill(false)
    if (msg.t === 'ready') saved.ready[seat] = true
    await this.after()
  }

  async webSocketClose(ws: WebSocket) {
    const saved = this.saved
    if (!saved || !this.table) return
    const id = this.ctx.getTags(ws)[0]
    const seat = saved.ids.indexOf(id)
    if (seat >= 0 && !this.online(seat, ws)) saved.away[seat] = Date.now()
    saved.touched = Date.now()
    await this.after()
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
      // A round still being played is played out (every hand stands), so the chips on it go back too.
      while (table.phase === 'insurance' || table.phase === 'play') {
        if (!(table.phase === 'insurance' ? table.declineInsurance() : table.standAll(table.turn))) break
      }
      table.drain()
      for (let s = 0; s < SEAT_COUNT; s++) {
        const id = saved.ids[s]
        if (id) await checkIn(this.env, saved.code, id, table.chipsOf(s))
      }
      await this.ctx.storage.deleteAll()
      this.saved = null
      this.table = null
      return
    }
    // Players gone too long give up their seats, once their chips are not in play.
    for (let s = 0; s < SEAT_COUNT; s++) if (saved.ids[s] && saved.away[s] && now - saved.away[s] >= HOLD_MS) await this.stand(s)
    if (saved.clock && now >= saved.deadline) {
      if (saved.clock === 'bet') this.deal()
      else if (saved.clock === 'insurance') table.declineInsurance()
      else table.standAll(table.turn)
      saved.clock = null
    }
    await this.after()
  }

  // ── The game ──────────────────────────────────────────────────────────────

  /** Deals: players not here take their chips back off the circle and sit the round out. */
  private deal() {
    const saved = this.saved!
    const table = this.table!
    for (let s = 0; s < SEAT_COUNT; s++) if (saved.ids[s] && !this.online(s)) table.clearBet(s)
    table.deal()
  }

  /** After any change: the deal if everyone is ready, the clocks, and the players told. */
  private async after() {
    const saved = this.saved!
    const table = this.table!
    // Those who got up during the round ask for no more: each of their hands stands as it is, and they take no insurance.
    for (let s = 0; s < SEAT_COUNT; s++) if (saved.leaving?.[s] && table.asked(s)) table.insure(s, false)
    for (let guard = 0; table.phase === 'play' && saved.leaving?.[table.turn] && guard < SEAT_COUNT; guard++) table.standAll(table.turn)
    // Out of play now: those who got up during the round, and those gone longer than their seat is held.
    const now = Date.now()
    for (let s = 0; s < SEAT_COUNT; s++) {
      if (saved.ids[s] && !table.playing(s) && (saved.leaving?.[s] || (saved.away[s] && now - saved.away[s] >= HOLD_MS))) await this.stand(s)
    }
    if (table.phase === 'bet' && table.canDeal()) {
      const here = saved.ids.map((id, s) => !!id && this.online(s))
      if (here.some(Boolean) && here.every((h, s) => !h || saved.ready[s])) this.deal()
    }
    const events = table.drain()
    // Each clock starts once the players have seen what came before it. Alone at the table, only a
    // player who has gone is timed.
    const shown = Date.now() + events.length * STEP_MS
    const was = saved.clock
    const crowd = saved.ids.filter((id, s) => id && this.online(s)).length >= 2
    const gone = (s: number) => !!saved.ids[s] && !this.online(s)
    if (!crowd && !(table.phase === 'play' && gone(table.turn)) && !(table.phase === 'insurance' && saved.ids.some((_, s) => table.asked(s) && gone(s)))) {
      saved.clock = null
    } else if (table.phase === 'bet') {
      if (!table.canDeal()) saved.clock = null
      else if (was !== 'bet') {
        saved.clock = 'bet'
        saved.deadline = shown + BET_MS
      }
    } else if (table.phase === 'insurance') {
      if (was !== 'insurance') {
        saved.clock = 'insurance'
        saved.deadline = shown + INSURANCE_MS
      }
    } else if (table.phase === 'play') {
      // A clock for each decision (someone sitting down or getting up is not one).
      if (was !== 'turn' || events.some((e) => e.kind !== 'seat')) {
        saved.clock = 'turn'
        saved.turnAt = shown
        saved.deadline = shown + (this.online(table.turn) ? TURN_MS : AWAY_TURN_MS)
      }
    } else saved.clock = null
    // Ready is for a round's bets only: gone with the deal, also when the round is over the moment it is dealt (a
    // blackjack, or the dealer's), which never comes to its play. (Left on, the player was ready for nothing: their
    // 准备 spent, and a round that waits on betting never dealt.)
    if (table.phase !== 'bet') saved.ready.fill(false)

    saved.table = table.state()
    await this.payOut()
    if (events.length) this.broadcastEvents(events)
    else this.broadcast({ t: 'info', info: this.info() })
    await this.save()
    await this.schedule()
  }

  // ── Accounts (worker/seats.ts) ────────────────────────────────────────────

  /**
   * The seat's player gives it up (seats.ts, Release): with none of their chips in play, up at once; in a round
   * nobody else here is in, the round played out at once (every hand stands) and settled, then up; else up once it
   * is over (their hands stand meanwhile: see after). True once they are up.
   */
  private async giveUp(s: number) {
    const saved = this.saved!
    const table = this.table!
    const way = releaseWay(table.playing(s), saved.ids.some((id, o) => o !== s && !!id && table.playing(o) && this.online(o)))
    if (way === 'playOut') {
      while (table.phase === 'insurance' || table.phase === 'play') {
        if (!(table.phase === 'insurance' ? table.declineInsurance() : table.standAll(table.turn))) break
      }
    }
    if (way !== 'later' && (await this.stand(s))) return true
    const leaving = (saved.leaving ??= Array(SEAT_COUNT).fill(false))
    leaving[s] = true
    return false
  }

  /** The seat's player gets up, their chips back to their account (not while they are in play). */
  private async stand(s: number) {
    const saved = this.saved!
    const table = this.table!
    const id = saved.ids[s]
    const chips = table.chipsOf(s)
    if (!id || !table.leave(s)) return false
    saved.ids[s] = null
    saved.names[s] = ''
    saved.ready[s] = false
    saved.away[s] = 0
    if (saved.leaving) saved.leaving[s] = false
    // Still this table's (back) till its account has the chips: no other table takes it with the old count meanwhile.
    this.moving.add(id)
    try {
      await checkIn(this.env, saved.code, id, chips)
    } finally {
      this.moving.delete(id)
    }
    return true
  }

  /** The accounts written with their chips, while none are in play. */
  private async payOut() {
    const saved = this.saved!
    const table = this.table!
    if (table.phase !== 'bet' && table.phase !== 'done') return
    const writes: D1PreparedStatement[] = []
    const paid: [number, number][] = []
    for (let s = 0; s < SEAT_COUNT; s++) {
      const id = saved.ids[s]
      const chips = table.chipsOf(s)
      if (!id || chips === saved.paid[s]) continue
      paid.push([s, chips])
      writes.push(writeChips(this.env, saved.code, id, chips))
    }
    if (!writes.length) return
    await this.env.DB.batch(writes)
    // (Only once written: a write that failed is tried again next time.)
    for (const [s, chips] of paid) saved.paid[s] = chips
  }

  private info(except?: WebSocket): Info {
    const saved = this.saved!
    const table = this.table!
    const turn = table.turn
    return {
      players: saved.ids.map((id, s) => {
        const seat = table.seat(s)
        return id && seat ? { id, name: saved.names[s], online: this.online(s, except), ready: saved.ready[s], lastBet: seat.lastBet, asked: table.asked(s) } : null
      }),
      phase: table.phase,
      turn,
      clock: saved.clock ? { kind: saved.clock, left: Math.max(0, saved.deadline - Date.now()) } : null,
      moves: turn >= 0 ? { double: table.canDouble(turn), split: table.canSplit(turn) } : null,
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

  private broadcastEvents(events: TableEvent[]) {
    this.broadcast({ t: 'play', events: events.map((e) => ({ kind: e.kind, snap: hidden(e.snap) })), info: this.info() })
  }

  private broadcast(msg: FromTable, except?: WebSocket) {
    const data = JSON.stringify(msg)
    for (const ws of this.sockets(except)) ws.send(data)
  }

  private async save() {
    if (this.saved) await this.ctx.storage.put('table', this.saved)
  }

  /** One alarm: the clock, a seat held for a player who went, or the table cleared once everybody has gone. */
  private async schedule() {
    const saved = this.saved
    if (!saved) return
    const times = [saved.touched + IDLE_MS]
    // (With nobody here too: a round they all left is played out, and their seats given up.)
    if (saved.clock) times.push(saved.deadline)
    {
      // (A seat whose chips are in play is given up once the round is over: see after.)
      for (let s = 0; s < SEAT_COUNT; s++) {
        if (saved.ids[s] && saved.away[s] && !(this.table?.playing(s) && saved.away[s] + HOLD_MS <= Date.now())) times.push(saved.away[s] + HOLD_MS)
      }
    }
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, Math.min(...times)))
  }
}

function send(ws: WebSocket, msg: FromTable) {
  try {
    ws.send(JSON.stringify(msg))
  } catch {
    // Closed already.
  }
}
