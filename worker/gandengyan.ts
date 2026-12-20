// An online gan deng yan table: one Durable Object per table, up to four seats, each player on their own
// device. A classic table (no skill cards) is the same, made so (create's isClassic). The table's host (whoever sat first, while they sit here) says how many play, two to four; a seat
// of those nobody sits in is a robot's (src/cards/gandengyan/bot.ts), so one player alone can play, and a
// player who turned on 托管 or got up during the deal is played for by the robot, as is the one turn of a
// player whose time ran out (托管 is not turned on for it).
// The table deals and keeps the cards; a player is sent the others' cards, and their secrets, only face down (hidden).
//
// The chips are those the players' accounts bring (worker/seats.ts): taken from the account as the player sits
// down, written to the seat between deals, and given back with it.
//
// A player comes to the table and sits in a free seat, if there is one and no deal is on (one more seat is
// opened for them if those that play are all taken); otherwise they watch, and sit once the deal is over. The
// deal comes when every player here is ready. Each player's turn has its clock, TURN_MS, alone with the robots
// too, and gone too: the robot plays that turn only once it runs out. Once two or more players are here,
// READY_MS from the first one ready, after which those not ready get up. A player who has gone keeps their
// seat for HOLD_MS; a table nobody is at goes after IDLE_MS.

import { playBot } from '../src/cards/gandengyan/bot'
import { START } from '../src/cards/chips'
import { BASE, SEATS, Table, hidden, hiddenEvent, type TableEvent, type TableState } from '../src/cards/gandengyan/game'
import { shownIn } from '../src/cards/gandengyan/acts'
import { TURN_MS, type Info, type FromTable, type ToTable } from '../src/cards/gandengyan/net'
import { GANDENGYAN_AT, GANDENGYAN_CLASSIC_AT, checkIn, checkOut, pageOf, releaseElsewhere, type DevChips } from './seats'
import { CardTable, HOLD_MS, IDLE_MS, rnd, send, type SavedSeats } from './table'

const READY_MS = 20_000
/** A robot's pause before it moves, as a player would (ms). */
const BOT_MS = 1100
/** How long past a robot's move its clock still shows the whole first second (ms; see after). */
const FACE_HOLD_MS = 600

type Saved = SavedSeats & {
  table: TableState
  /** Whose turns the robot plays (托管). A seat nobody sits in is the robot's. */
  auto: boolean[]
  /** Who got up during a deal: they leave once it is over. */
  leaving: boolean[]
  clock: 'play' | 'ready' | 'robot' | null
  /** When the clock runs out (epoch ms). */
  deadline: number
  /** When the clock the players see runs out (epoch ms): a robot's turn shows a player's whole clock, though it moves sooner. */
  face: number
  /** The table's host, who says how many play: whoever sat first, while they sit here (user id). */
  host: string | null
}
/** The steps that end a turn (after them the clock starts anew; after any others it only waits for them to be shown). */
const ENDS_TURN: TableEvent['kind'][] = ['deal', 'play', 'pass', 'skip', 'sweep']

export class GandengyanTable extends CardTable<Saved, Table, ToTable> {
  protected get at() {
    return (this.saved!.table.isClassic ? GANDENGYAN_CLASSIC_AT : GANDENGYAN_AT) + this.saved!.code
  }

  /** Called by the Worker for a new code (`isClassic`: the classic game's table, said by the Worker alone). False if the code is already a table. */
  async create(code: string, asked?: unknown) {
    if (this.saved) return false
    this.table = new Table({ rnd, isClassic: (asked as { isClassic?: unknown } | null)?.isClassic === true })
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
      face: 0,
      host: null,
      touched: Date.now(),
    }
    await this.save()
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS)
    return true
  }

  /** This player's chips, as the dev panel sees them (seats.ts, DevChips; the table's floor). Null with no seat here. */
  async devChips(id: string): Promise<DevChips | null> {
    const seat = this.saved ? this.saved.ids.indexOf(id) : -1
    const table = this.table
    if (!table || seat < 0) return null
    return { chips: table.chips[seat] ?? 0, floor: table.floor(seat) }
  }

  /** In a deal, it is settled on them when it ends. */
  protected setDevChips(seat: number, chips: number) {
    return this.table!.changeChips(seat, chips)
  }

  protected hello(seat: number): FromTable {
    return { t: 'hello', snap: hidden(this.table!.snap(), seat), info: this.info(seat), skills: this.table!.skills }
  }

  /** A page of theirs still open here watches from now on: it is not sat down again (seatWatchers). */
  protected releasing(id: string) {
    for (const ws of this.ctx.getWebSockets(id)) ws.serializeAttachment({ ...(ws.deserializeAttachment() as object | null), left: true })
  }

  protected async heard(ws: WebSocket, id: string, seat: number, msg: ToTable) {
    const saved = this.saved!
    const table = this.table!
    if (seat < 0) {
      // Watching only: nothing to say, but to give up a seat at another table to sit here (留在本桌).
      if (msg.t !== 'release') return
      ws.serializeAttachment({ ...(ws.deserializeAttachment() as object | null), left: false })
      const still = await releaseElsewhere(this.env, this.at, id)
      if (still) return send(ws, { t: 'elsewhere', href: pageOf(still), later: true })
      return await this.after()
    }

    if (msg.t === 'ready') {
      // (With the chips for a card at least.)
      if (table.live || saved.ready[seat] || (table.chips[seat] ?? 0) < BASE) return
      saved.ready[seat] = true
    } else if (msg.t === 'size') {
      // The host's, never fewer than the seats players sit in.
      const size = Number(msg.size)
      if (table.live || seat !== this.hostSeat() || saved.ids.some((p, s) => p && s >= size) || !table.setSize(size)) return
      saved.ready.fill(false)
    } else if (msg.t === 'cast') {
      if (!Number.isInteger(msg.id) || !table.cast(seat, msg.id)) return
    } else if (msg.t === 'play') {
      if (!Array.isArray(msg.ids) || msg.ids.length > 24 || !msg.ids.every((x) => Number.isInteger(x)) || !table.play(seat, msg.ids)) return
    } else if (msg.t === 'pass') {
      if (!table.pass(seat)) return
    } else if (msg.t === 'auto') {
      saved.auto[seat] = !!msg.on
    } else if (msg.t === 'leave') {
      // (Watching from here on, till this page goes: not sat down again between deals.)
      ws.serializeAttachment({ ...(ws.deserializeAttachment() as object | null), left: true })
      await this.giveUp(seat)
    } else if (msg.t === 'refill') {
      // Out of chips between deals.
      const broke = (s: number) => !table.live && (table.chips[s] ?? 0) < BASE
      const give = (s: number) => {
        table.setChips(s, (table.chips[s] ?? 0) + START)
        return true
      }
      if (!(await this.refill(id, broke, give))) return
    } else return
    await this.after()
  }

  async alarm() {
    const saved = this.saved
    const table = this.table
    if (!saved || !table) return
    const now = Date.now()
    if (await this.clearIfIdle(now)) return
    if (saved.clock && now >= saved.deadline) {
      const clock = saved.clock
      saved.clock = null
      if (clock === 'ready') {
        // Those here and not ready get up, so the others can play.
        for (let s = 0; s < SEATS; s++) if (saved.ids[s] && this.online(s) && !saved.ready[s]) await this.stand(s)
      } else if (table.live && table.turn >= 0) playBot(table, table.turn)
    }
    await this.after()
  }

  // ── The game ──────────────────────────────────────────────────────────────

  /** The seat of the table's host (-1: nobody sits here). */
  private hostSeat() {
    const saved = this.saved!
    return saved.host ? saved.ids.indexOf(saved.host) : -1
  }

  /** Whether the robot plays seat s at once: nobody sits there, or its player asked it to (托管) or got up. A player who has only gone keeps their turn's clock. */
  private robot(s: number) {
    const saved = this.saved!
    return !saved.ids[s] || saved.auto[s] || saved.leaving[s]
  }

  /** The seats players sit in, and are here at. */
  private here(closing?: WebSocket) {
    const saved = this.saved!
    return saved.ids.map((_, s) => s).filter((s) => saved.ids[s] && this.online(s, closing))
  }

  /** After any change: seats taken and given up, the deal if everyone is ready, the clocks, and the players told. */
  protected async after(closing?: WebSocket) {
    const saved = this.saved!
    const table = this.table!
    const now = Date.now()
    if (!table.live) {
      // Out of the game now: those who got up during the deal, and those gone longer than their seat is held.
      for (let s = 0; s < SEATS; s++) if (saved.ids[s] && (saved.leaving[s] || (saved.away[s] && now - saved.away[s] >= HOLD_MS))) await this.stand(s)
      await this.seatWatchers(closing)
      // The host: whoever sat first, while they sit here; then whoever sits first of those left, by seat.
      if (!saved.host || !saved.ids.includes(saved.host)) saved.host = saved.ids.find(Boolean) ?? null
      // Everyone here ready: the deal.
      const here = this.here(closing)
      if (here.length && here.every((s) => saved.ready[s])) {
        saved.ready.fill(false)
        table.deal()
      }
    }
    const events = table.drain()
    const shown = now + shownIn(events)
    if (table.live && table.turn >= 0) {
      // A clock for each turn (a robot's a short one): started once the players have seen what came before. (A
      // player going or coming back starts none: their turn's clock runs on. Nor does a skill card cast: the
      // turn's clock only waits for it to be shown.)
      const kind = this.robot(table.turn) ? 'robot' : 'play'
      const fresh = events.some((e) => ENDS_TURN.includes(e.kind)) || saved.clock === null || saved.clock === 'ready'
      if (fresh || saved.clock !== kind) {
        saved.clock = kind
        saved.deadline = shown + (kind === 'robot' ? BOT_MS : TURN_MS)
        // A robot's is a whole clock, its first second held past the robot's move (BOT_MS, and FACE_HOLD_MS for the
        // message on its way): a second ticked off just as it plays showed for a blink, and then the clock was gone.
        // (A player handing their turn to the robot keeps the clock they see.)
        saved.face = kind !== 'robot' ? saved.deadline : fresh || !saved.face ? shown + BOT_MS + FACE_HOLD_MS - 1000 + TURN_MS : saved.face
      } else if (events.length) {
        saved.deadline += shownIn(events)
        saved.face += shownIn(events)
      }
    } else if (!table.live && this.here(closing).length >= 2 && saved.ready.some(Boolean)) {
      if (saved.clock !== 'ready') {
        saved.clock = 'ready'
        saved.deadline = saved.face = shown + READY_MS
      }
    } else saved.clock = null

    saved.table = table.state()
    await this.payOut()
    // (A deal's cards go with it: see SkillSet.)
    const skills = events.some((e) => e.kind === 'deal') ? table.skills : undefined
    if (events.length) for (const ws of this.sockets(closing)) this.tell(ws, (s) => ({ t: 'play', events: events.map((e) => hiddenEvent(e, s)), info: this.info(s, closing), skills }))
    else for (const ws of this.sockets(closing)) this.tell(ws, (s) => ({ t: 'info', info: this.info(s, closing) }))
    await this.save()
    await this.schedule()
  }

  // ── Accounts ──────────────────────────────────────────────────────────────

  /** A seat for one more player: a free one of those that play, else one more opened (-1: the table is full). */
  private freeSeat() {
    const saved = this.saved!
    const table = this.table!
    const s = saved.ids.findIndex((id, i) => !id && i < table.size)
    if (s >= 0) return s
    return table.size < SEATS ? table.size : -1
  }

  /** Those watching sit down in the free seats, between deals, the first come first. */
  private async seatWatchers(closing?: WebSocket) {
    const saved = this.saved!
    const table = this.table!
    for (const ws of this.sockets(closing)) {
      const id = this.ctx.getTags(ws)[0]
      if (saved.ids.includes(id) || this.moving.has(id) || (ws.deserializeAttachment() as { left?: boolean } | null)?.left) continue
      if (this.freeSeat() < 0 || table.live) return
      this.moving.add(id)
      try {
        // The chips the player brings come to the table with it (none if it sits at another).
        const out = await checkOut(this.env, this.at, id, (ws.deserializeAttachment() as { bring?: number } | null)?.bring)
        if (out && typeof out === 'object') {
          send(ws, { t: 'elsewhere', href: pageOf(out.elsewhere) })
          continue
        }
        if (out === null) continue
        const s = this.freeSeat()
        if (s < 0 || table.live) {
          await checkIn(this.env, this.at, id, out)
          continue
        }
        if (s >= table.size) table.setSize(s + 1)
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

  // ── The table's part of its seats (worker/table.ts) ───────────────────────

  protected revive(saved: Saved) {
    return new Table({ rnd }, saved.table)
  }

  protected chipsOf(s: number) {
    return this.table!.chips[s] ?? null
  }

  /** In a deal, everyone at the table is in it. */
  protected inPlay() {
    return this.table!.live
  }

  protected othersInPlay(s: number) {
    return this.saved!.ids.some((_, o) => o !== s && this.online(o))
  }

  protected get between() {
    return !this.table!.live
  }

  /** By the robots. */
  protected playOut() {
    const table = this.table!
    for (let guard = 0; table.live && guard < 5000; guard++) if (!playBot(table, table.turn)) break
  }

  /** Not during a deal: the robot's seat again. */
  protected leaveSeat(s: number) {
    const table = this.table!
    if (table.live) return false
    table.setChips(s, null)
    return true
  }

  protected emptied(s: number) {
    this.saved!.auto[s] = false
  }

  private info(seat: number, closing?: WebSocket): Info {
    const saved = this.saved!
    const table = this.table!
    return {
      players: saved.ids.map((id, s) => (id ? { id, name: saved.names[s], online: this.online(s, closing), ready: saved.ready[s], auto: saved.auto[s] } : null)),
      seat,
      phase: table.phase,
      turn: table.turn,
      // Every turn shows a player's whole clock, a robot's too (its own short pause is not shown).
      clock: saved.clock ? { kind: saved.clock === 'robot' ? 'play' : saved.clock, left: Math.max(0, (saved.face || saved.deadline) - Date.now()) } : null,
      host: this.hostSeat(),
    }
  }

  // ── Plumbing ──────────────────────────────────────────────────────────────

  /** Sends a socket what `msg` makes for its player's seat. */
  private tell(ws: WebSocket, msg: (seat: number) => FromTable) {
    send(ws, msg(this.saved!.ids.indexOf(this.ctx.getTags(ws)[0])))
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
