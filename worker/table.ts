// What every card table on the server is (worker/blackjack.ts, worker/doudizhu.ts): one Durable Object per
// table, its players' sockets, and its seats, whose chips are those their accounts brought (worker/seats.ts): taken
// from the account as the player sits down, written to the seat while none are in play, and given back with it.
// A player who has gone keeps their seat for HOLD_MS; a table nobody is at goes after IDLE_MS.

import { DurableObject } from 'cloudflare:workers'

import { isUserId } from '../src/shared/codes'
import type { PlayEvent } from '../src/shared/playClock'
import { playIn } from './plays'
import { checkIn, chipsAfter, claim, pageOf, releaseWay, unclaim, writeChips, type ChipsChange, type DevChips, type SeatsEnv } from './seats'

export const HOLD_MS = 3 * 60_000
export const IDLE_MS = 30 * 60_000

/** What every table keeps between its wakings, one entry a seat in each list. */
export type SavedSeats = {
  code: string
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
  touched: number
}

/** Shuffles from the platform's random numbers: nobody can work the cards out. */
export const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

/** Sends a socket a message, if it is still open. */
export function send(ws: WebSocket, msg: object) {
  try {
    ws.send(JSON.stringify(msg))
  } catch {
    // Closed already.
  }
}

/** A card table: `Game` is the game's own table (src/cards/<game>/game.ts), `To` what its players say to it. */
export abstract class CardTable<Saved extends SavedSeats, Game extends { drain(): unknown }, To extends { t: string }> extends DurableObject<SeatsEnv> {
  saved: Saved | null = null
  table: Game | null = null
  /** Accounts on their way onto or off this table's seats (their D1 row being written): still this table's. */
  protected moving = new Set<string>()
  /** Accounts whose claim of chips (领取) is being written. */
  protected claiming = new Set<string>()

  constructor(ctx: DurableObjectState, env: SeatsEnv) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.saved = (await ctx.storage.get<Saved>('table')) ?? null
      if (this.saved) this.table = this.revive(this.saved)
    })
  }

  // ── What each game says ──────────────────────────────────────────────────

  /** The game's table, from what was kept of it. */
  protected abstract revive(saved: Saved): Game
  /** The seat's chips at the table now (null: the seat is nobody's). */
  protected abstract chipsOf(s: number): number | null
  /** Whether the seat's player has chips in play now. */
  protected abstract inPlay(s: number): boolean
  /** Whether a player here other than seat s's plays in the round now (a round is then waited out, not played out). */
  protected abstract othersInPlay(s: number): boolean
  /** No chips in play at the table: between rounds. The accounts are written then. */
  protected abstract get between(): boolean
  /** A round still on, played out at once (no player asked). */
  protected abstract playOut(): void
  /** The game's part of a seat's player getting up: false if they cannot now. */
  protected abstract leaveSeat(s: number): boolean
  /** The dev panel's chips set on seat s (see changeChips): false if they cannot be. */
  protected abstract setDevChips(s: number, chips: number): boolean
  /** The first thing a player's page is told, sat in `seat` (-1: watching). */
  protected abstract hello(seat: number): object
  /** A player's message, already read: `seat` is theirs (-1: watching). */
  protected abstract heard(ws: WebSocket, id: string, seat: number, msg: To): Promise<void>
  /** After any change: the game moved on, the clocks, and the players told. `closing`: a socket on its way out. */
  protected abstract after(closing?: WebSocket): Promise<void>
  /** This player's chips, as the dev panel sees them (seats.ts, DevChips). Null with no seat here. */
  abstract devChips(id: string): Promise<DevChips | null>

  /** Seat s's player back at the table. */
  protected arrived(_s: number) {}
  /** Seat s given up: its other lists (the game's own) emptied too. */
  protected emptied(_s: number) {}
  /** This player's seat being given up for another table's (see release). */
  protected releasing(_id: string) {}

  /** The table's name in the accounts' seats (seats.ts, `at`). */
  protected abstract get at(): string

  // ── Called by the Worker and the other tables ────────────────────────────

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
    this.releasing(id)
    const up = await this.giveUp(seat)
    await this.after()
    return up
  }

  /**
   * The dev panel's change of this player's chips (seats.ts, changeChips), at any time, never under what the game
   * needs (see devChips). Written back to the account between rounds, as ever. Null with no seat here.
   */
  async changeChips(id: string, change: ChipsChange): Promise<DevChips | null> {
    const saved = this.saved
    const seat = saved ? saved.ids.indexOf(id) : -1
    const now = await this.devChips(id)
    if (!saved || !this.table || !now) return null
    const chips = chipsAfter(now.chips, change, now.floor)
    if (!this.setDevChips(seat, chips)) return null
    saved.touched = Date.now()
    await this.after()
    return { chips, floor: now.floor }
  }

  // ── The sockets ──────────────────────────────────────────────────────────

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
    // The chips the player brings to a seat here (seats.ts, checkOut), as the page asks: all of the account's if it does not say.
    const bring = new URL(request.url).searchParams.get('bring')
    server.serializeAttachment({ name, bring: bring === null ? undefined : Number(bring) })
    const seat = saved.ids.indexOf(id)
    if (seat >= 0) {
      saved.away[seat] = 0
      if (saved.leaving) saved.leaving[seat] = false
      saved.names[seat] = name
      this.arrived(seat)
      this.countTime(server, id, { isInput: true })
    }
    saved.touched = Date.now()
    send(server, this.hello(seat))
    await this.after()
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const saved = this.saved
    if (!saved || !this.table || typeof data !== 'string' || data.length > 500) return
    let msg: To
    try {
      msg = JSON.parse(data)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    const id = this.ctx.getTags(ws)[0]
    saved.touched = Date.now()
    await this.heard(ws, id, saved.ids.indexOf(id), msg)
    if (this.saved?.ids.includes(id)) this.countTime(ws, id, { isInput: true })
  }

  async webSocketClose(ws: WebSocket) {
    const saved = this.saved
    if (!saved || !this.table) return
    const id = this.ctx.getTags(ws)[0]
    const seat = saved.ids.indexOf(id)
    if (seat >= 0) this.countTime(ws, id, { isEnd: true })
    if (seat >= 0 && !this.online(seat, ws)) saved.away[seat] = Date.now()
    saved.touched = Date.now()
    await this.after(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }

  // ── Seats ────────────────────────────────────────────────────────────────

  /**
   * Nobody here for IDLE_MS: a round still on is played out, so the chips on it go back too, every seat's chips go
   * back to its account, and the table goes. True if it has.
   */
  protected async clearIfIdle(now: number) {
    const saved = this.saved!
    if (this.sockets().length > 0 || now - saved.touched < IDLE_MS) return false
    this.playOut()
    this.table!.drain()
    for (let s = 0; s < saved.ids.length; s++) {
      const id = saved.ids[s]
      if (id) await checkIn(this.env, this.at, id, this.chipsOf(s) ?? 0)
    }
    await this.ctx.storage.deleteAll()
    this.saved = null
    this.table = null
    return true
  }

  /**
   * The seat's player gives it up (seats.ts, Release): with none of their chips in play, up at once; in a round
   * nobody else here is in, the round played out at once and settled, then up; else up once it is over (the table
   * plays for them meanwhile). True once they are up.
   */
  protected async giveUp(s: number) {
    const saved = this.saved!
    const way = releaseWay(this.inPlay(s), this.othersInPlay(s))
    if (way === 'playOut') this.playOut()
    if (way !== 'later' && (await this.stand(s))) return true
    const leaving = (saved.leaving ??= Array(saved.ids.length).fill(false))
    leaving[s] = true
    return false
  }

  /** The seat's player gets up, their chips back to their account (not while they are in play). */
  protected async stand(s: number) {
    const saved = this.saved!
    const id = saved.ids[s]
    const chips = this.chipsOf(s) ?? 0
    if (!id || !this.leaveSeat(s)) return false
    for (const ws of this.ctx.getWebSockets(id)) this.countTime(ws, id, { isEnd: true })
    saved.ids[s] = null
    saved.names[s] = ''
    saved.ready[s] = false
    saved.away[s] = 0
    if (saved.leaving) saved.leaving[s] = false
    this.emptied(s)
    // Still this table's (back) till its account has the chips: no other table takes it with the old count meanwhile.
    this.moving.add(id)
    try {
      await checkIn(this.env, this.at, id, chips)
    } finally {
      this.moving.delete(id)
    }
    return true
  }

  /**
   * This player given chips again (领取), out of them (`broke`) and with a claim left on their account: `give` gives
   * them to the seat. One at a time: a second tap meanwhile asks for nothing. True once they have them.
   */
  protected async refill(id: string, broke: (s: number) => boolean, give: (s: number) => boolean) {
    const saved = this.saved!
    const seat = saved.ids.indexOf(id)
    if (seat < 0 || !broke(seat) || this.claiming.has(id)) return false
    this.claiming.add(id)
    try {
      if ((await claim(this.env, id)) === null) return false
      // (Still out of chips, in the seat they may have moved to meanwhile.)
      const now = saved.ids.indexOf(id)
      if (now < 0 || !broke(now) || !give(now)) {
        await unclaim(this.env, id)
        return false
      }
      return true
    } finally {
      this.claiming.delete(id)
    }
  }

  /** The accounts written with their chips, while none are in play. */
  protected async payOut() {
    const saved = this.saved!
    if (!this.between) return
    const writes: D1PreparedStatement[] = []
    const paid: [number, number][] = []
    for (let s = 0; s < saved.ids.length; s++) {
      const id = saved.ids[s]
      const chips = this.chipsOf(s)
      if (!id || chips === null || chips === saved.paid[s]) continue
      paid.push([s, chips])
      writes.push(writeChips(this.env, this.at, id, chips))
    }
    if (!writes.length) return
    await this.env.DB.batch(writes)
    // (Only once written: a write that failed is tried again next time.)
    for (const [s, chips] of paid) saved.paid[s] = chips
  }

  // ── Plumbing ─────────────────────────────────────────────────────────────

  /** The time this player, who sits here, has played (plays.ts). One who only watches does not. */
  private countTime(ws: WebSocket, id: string, event: PlayEvent) {
    playIn(this.env, ws, id, pageOf(this.at), event)
  }

  protected sockets(except?: WebSocket) {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN)
  }

  /** The seat's player is here (a socket open), leaving out `except` (one closing). */
  protected online(s: number, except?: WebSocket) {
    const id = this.saved!.ids[s]
    return !!id && this.ctx.getWebSockets(id).some((ws) => ws !== except && ws.readyState === WebSocket.OPEN)
  }

  protected async save() {
    if (this.saved) await this.ctx.storage.put('table', this.saved)
  }
}
