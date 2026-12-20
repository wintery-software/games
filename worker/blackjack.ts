// An online blackjack table: one Durable Object per table, up to seven players, each on their own
// device. The table deals, plays the dealer and settles, with the same rules as the single-player
// game (src/cards/blackjack/game.ts); the players only say what they do (src/cards/blackjack/net.ts). The dealer's
// hole card and the shoe stay here: a player is sent a card only once it is face up.
//
// The chips are those the players' accounts bring (worker/seats.ts): taken from the account as the player sits
// down (the account then sits at no other blackjack table), written to the seat whenever none are in play, and
// given back with it.
//
// Clocks, once two or more sit here and are here (one alone with seats kept for players who have
// gone is not hurried): the deal comes when every player at the table (and here) is
// ready, or BET_MS after the first chip is down; insurance waits INSURANCE_MS; each decision
// TURN_MS, after which the hand stands. Alone, nothing is timed (but a player who has gone).
// A player who has gone keeps their seat for HOLD_MS; a table nobody is at goes after IDLE_MS.

import { SEAT_COUNT, Table, hidden, type TableEvent, type TableState } from '../src/cards/blackjack/game'
import { CHIPS, type Chip, START } from '../src/cards/chips'
import type { FromTable, Info, ToTable } from '../src/cards/blackjack/net'
import { BLACKJACK_AT, checkIn, checkOut, pageOf, releaseElsewhere, type DevChips } from './seats'
import { CardTable, HOLD_MS, IDLE_MS, rnd, send, type SavedSeats } from './table'

const BET_MS = 15_000
const INSURANCE_MS = 10_000
const TURN_MS = 20_000
/** A player not here when their turn comes gets this long (they may be on their way back). */
const AWAY_TURN_MS = 5_000
/** About how long a step takes to be shown on the players' screens (ms): a clock starts once they have seen it all. */
const STEP_MS = 420

type Saved = SavedSeats & {
  table: TableState
  clock: 'bet' | 'insurance' | 'turn' | null
  /** When the clock runs out (epoch ms). */
  deadline: number
  /** When the turn's clock started (epoch ms): one who comes back on their turn has its full time from then, no more. */
  turnAt?: number
}

export class BlackjackTable extends CardTable<Saved, Table, ToTable> {
  protected get at() {
    return BLACKJACK_AT + this.saved!.code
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

  /** In a round, the stakes riding on the hands are left as they are (see devChips). */
  protected setDevChips(seat: number, chips: number) {
    const saved = this.saved!
    const table = this.table!
    if (table.phase === 'bet' || table.phase === 'done') {
      // (A bet more than the chips left comes off its circle: the player is not ready with it any more.)
      if (chips < table.bet(seat)) saved.ready[seat] = false
      return table.setChips(seat, chips)
    }
    table.setBankroll(seat, chips)
    return true
  }

  /** Back at the table on their own turn: their clock starts again (if there is one: see after). */
  protected arrived(seat: number) {
    const saved = this.saved!
    if (saved.clock === 'turn' && this.table!.turn === seat) saved.deadline = Math.max(saved.deadline, (saved.turnAt ?? Date.now()) + TURN_MS)
  }

  protected hello(): FromTable {
    return { t: 'hello', snap: hidden(this.table!.snap()), info: this.info() }
  }

  protected async heard(ws: WebSocket, id: string, seat: number, msg: ToTable) {
    const saved = this.saved!
    const table = this.table!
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
        const still = msg.release ? await releaseElsewhere(this.env, this.at, id) : null
        if (still) return send(ws, { t: 'elsewhere', code: still, href: pageOf(still), seat: s, later: true })
        // The chips the player brings come to the table with it (none if it sits at another).
        const out = await checkOut(this.env, this.at, id, (ws.deserializeAttachment() as { bring?: number } | null)?.bring)
        if (out && typeof out === 'object') return send(ws, { t: 'elsewhere', code: out.elsewhere, href: pageOf(out.elsewhere), seat: s })
        if (out === null) return
        if (saved.ids[s] || !table.sit(s, out)) {
          await checkIn(this.env, this.at, id, out)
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
      const broke = (s: number) => {
        const v = table.seat(s)
        return !!v && v.bankroll + table.bet(s) < CHIPS[0]
      }
      if (!(await this.refill(id, broke, (s) => table.refill(s, START)))) return
    } else return

    // The first chip of a new round clears the last one away: nobody is ready for it yet.
    if (wasDone && table.phase === 'bet' && msg.t !== 'sit') saved.ready.fill(false)
    if (msg.t === 'ready') saved.ready[seat] = true
    await this.after()
  }

  async alarm() {
    const saved = this.saved
    const table = this.table
    if (!saved || !table) return
    const now = Date.now()
    if (await this.clearIfIdle(now)) return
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
  protected async after(_closing?: WebSocket) {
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

  // ── The table's part of its seats (worker/table.ts) ───────────────────────

  protected revive(saved: Saved) {
    return new Table({ rnd }, saved.table)
  }

  protected chipsOf(s: number) {
    return this.table!.chipsOf(s)
  }

  protected inPlay(s: number) {
    return this.table!.playing(s)
  }

  protected othersInPlay(s: number) {
    const table = this.table!
    return this.saved!.ids.some((id, o) => o !== s && !!id && table.playing(o) && this.online(o))
  }

  protected get between() {
    return this.table!.phase === 'bet' || this.table!.phase === 'done'
  }

  /** Every hand stands. */
  protected playOut() {
    const table = this.table!
    while (table.phase === 'insurance' || table.phase === 'play') {
      if (!(table.phase === 'insurance' ? table.declineInsurance() : table.standAll(table.turn))) break
    }
  }

  protected leaveSeat(s: number) {
    return this.table!.leave(s)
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

  private broadcastEvents(events: TableEvent[]) {
    this.broadcast({ t: 'play', events: events.map((e) => ({ kind: e.kind, snap: hidden(e.snap) })), info: this.info() })
  }

  private broadcast(msg: FromTable, except?: WebSocket) {
    const data = JSON.stringify(msg)
    for (const ws of this.sockets(except)) ws.send(data)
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

