// Blackjack, as dealt in a casino: six decks in a shoe cut three quarters of the way in, the dealer
// takes a hole card and peeks under an ace or a ten for blackjack, stands on all 17s, blackjack pays
// 3 to 2 and insurance 2 to 1. The player may double any first two cards (after a split too), split
// a pair up to four hands, split aces once and take one card on each.
//
// Up to seven players sit at the table (Table); the single-player game is one of them, alone in the
// middle seat (Blackjack). The online table (worker/cards.ts) plays the same Table for its players.
//
// The game is synchronous: every action changes the table at once and logs what happened, each step
// with a snapshot of the table after it (see TableEvent). The room (room.ts) plays the log back one
// step at a time, cards sliding out of the shoe and chips across the felt, so the order the dealer
// does things in is kept.

import { Shoe, seeded, type Card } from './deck'

export type Phase = 'bet' | 'insurance' | 'play' | 'done'
export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust'

/** A card on the felt: face up or down, and turned sideways (a doubled hand's last card). */
export type TableCard = { card: Card; up: boolean; sideways: boolean }

export type HandView = {
  cards: TableCard[]
  /** The chips bet on it. */
  stake: number
  /** The chips the dealer paid it, beside the stake. */
  win: number
  outcome: Outcome | null
  doubled: boolean
}

/** A player's place at the table, as it is. */
export type SeatView = {
  hands: HandView[]
  /** Which hand the player is playing (-1: none). */
  active: number
  insurance: number
  insuranceWin: number
  /** The player's chips off the table. */
  bankroll: number
}

/** The table as it is: what the room draws. */
export type Snap = {
  dealer: TableCard[]
  /** The seven seats, from the dealer's right (third base) to the dealer's left (first base); null: nobody sits there. */
  seats: (SeatView | null)[]
  /** The seat whose hand is being played (-1: none). */
  turn: number
  /** Cards in the discard holder. */
  discards: number
}

/**
 * What happened, for the room to show: a bet placed or taken back, the old cards cleared, a card
 * dealt (to the dealer or a hand), the hole card turned, a hand split or doubled, insurance taken
 * or settled, a busted hand's chips taken, the hands paid or taken, the chips handed back, a new
 * shoe; and a player sitting down, getting up or being given chips (`seat`: shown at once).
 */
/** `refill`: a seat given chips again (领取), from the dealer's tray. */
export type EventKind = 'bet' | 'unbet' | 'clear' | 'card' | 'flip' | 'split' | 'double' | 'insure' | 'insurance' | 'bust' | 'settle' | 'collect' | 'shuffle' | 'seat' | 'refill'
export type TableEvent = { kind: EventKind; snap: Snap }

export const DECKS = 6
export const MAX_HANDS = 4
export const CHIPS = [1, 5, 25, 100, 500, 1000] as const
export type Chip = (typeof CHIPS)[number]
/** Most a seat may bet on one round. */
export const LIMIT = 100000
/** The seats at a table (the betting circles on the felt: see art.ts). */
export const SEAT_COUNT = 7
/** The order cards are dealt and hands played in: from the dealer's left round to the dealer's right. */
export const DEAL_ORDER = [6, 5, 4, 3, 2, 1, 0]
/** The seat a lone player sits in: the middle one. */
export const SOLO = 3

const value = (c: Card) => (c.rank === 1 ? 1 : Math.min(c.rank, 10))

/** A hand's total, the best one not over 21, and whether an ace in it still counts 11. */
export function score(cards: readonly Card[]) {
  let total = 0
  let aces = 0
  for (const c of cards) {
    total += value(c)
    if (c.rank === 1) aces++
  }
  const soft = aces > 0 && total + 10 <= 21
  return { total: soft ? total + 10 : total, soft }
}

const isNatural = (cards: readonly Card[]) => cards.length === 2 && score(cards).total === 21

/** Amount in chips, largest first (as they are stacked, largest at the bottom). */
export function chipsFor(amount: number): Chip[] {
  const out: Chip[] = []
  let left = Math.max(0, Math.floor(amount))
  // Each value's count at once, by a division: a step a value, then the chips themselves.
  for (let i = CHIPS.length - 1; i >= 0; i--) {
    const n = Math.floor(left / CHIPS[i])
    for (let k = 0; k < n; k++) out.push(CHIPS[i])
    left -= n * CHIPS[i]
  }
  return out
}

type Hand = HandView & { fromSplit: boolean; splitAces: boolean; done: boolean }

type Seat = {
  bankroll: number
  hands: Hand[]
  active: number
  insurance: number
  insuranceWin: number
  /** What was bet on the last round dealt (for 重复下注). */
  lastBet: number
  /** In the insurance phase: taken, declined, or not yet said (null). */
  insured: boolean | null
}

/** All a table is, as plain data: kept between a room's wakings (see worker/cards.ts). */
export type TableState = {
  phase: Phase
  seats: (Seat | null)[]
  dealer: TableCard[]
  turn: number
  discards: number
  shoe: { cards: Card[]; next: number; cut: number }
}

export type TableOptions = {
  /** Shuffles. */
  rnd?: () => number
  /** A shoe of the engine's own making, for tests: called for each new shoe. */
  shoe?: () => Shoe
}

/** A seat in the round being played: it was dealt a hand. */
const inRound = (s: Seat | null): s is Seat => !!s && s.hands.length > 0 && s.hands[0].cards.length > 0

/**
 * A blackjack table of seven seats against the dealer. Every move names its seat; one the rules do
 * not allow then is refused (false) and changes nothing.
 */
export class Table {
  phase: Phase = 'bet'
  seats: (Seat | null)[] = Array.from({ length: SEAT_COUNT }, () => null)
  dealer: TableCard[] = []
  /** The seat playing its hands (-1: none). */
  turn = -1
  discards = 0
  /** Every step so far not yet taken by `drain`. */
  private log: TableEvent[] = []
  private shoe: Shoe
  private makeShoe: () => Shoe

  constructor(o: TableOptions = {}, state?: TableState) {
    const rnd = o.rnd ?? seeded(Date.now())
    this.makeShoe = o.shoe ?? (() => new Shoe(DECKS, rnd))
    if (state) {
      this.phase = state.phase
      this.seats = state.seats
      this.dealer = state.dealer
      this.turn = state.turn
      this.discards = state.discards
      this.shoe = Shoe.restore(state.shoe)
    } else this.shoe = this.makeShoe()
  }

  /** The table as data, to make it again from (see the constructor). */
  state(): TableState {
    return { phase: this.phase, seats: this.seats, dealer: this.dealer, turn: this.turn, discards: this.discards, shoe: this.shoe.state() }
  }

  /** The steps since the last call, oldest first. */
  drain(): TableEvent[] {
    const out = this.log
    this.log = []
    return out
  }

  snap(): Snap {
    const cards = (l: TableCard[]) => l.map((t) => ({ ...t }))
    return {
      dealer: cards(this.dealer),
      seats: this.seats.map((s) =>
        s
          ? {
              hands: s.hands.map((h) => ({ cards: cards(h.cards), stake: h.stake, win: h.win, outcome: h.outcome, doubled: h.doubled })),
              active: s.active,
              insurance: s.insurance,
              insuranceWin: s.insuranceWin,
              bankroll: s.bankroll,
            }
          : null,
      ),
      turn: this.turn,
      discards: this.discards,
    }
  }

  private emit(kind: EventKind) {
    this.log.push({ kind, snap: this.snap() })
  }

  /** Cards left in the shoe. */
  get shoeLeft() {
    return this.shoe.left
  }

  seat(s: number) {
    return this.seats[s] ?? null
  }

  // Sitting down and getting up.

  sit(s: number, bankroll: number) {
    if (s < 0 || s >= SEAT_COUNT || this.seats[s]) return false
    this.seats[s] = { bankroll: Math.max(0, Math.floor(bankroll)), hands: [], active: -1, insurance: 0, insuranceWin: 0, lastBet: 0, insured: null }
    this.emit('seat')
    return true
  }

  /** Whether the seat has chips riding on the round being played: it cannot get up till the round is over. */
  playing(s: number) {
    return (this.phase === 'insurance' || this.phase === 'play') && inRound(this.seats[s] ?? null)
  }

  /** All a seat's player has that is theirs: the chips off the table, and those on the circle before the deal. */
  chipsOf(s: number) {
    const seat = this.seats[s]
    return seat ? seat.bankroll + this.bet(s) : 0
  }

  /** The player gets up with their chips (any on the circle before the deal too: see chipsOf); their cards go to the discards. */
  leave(s: number) {
    const seat = this.seats[s]
    if (!seat || this.playing(s)) return false
    this.discards += seat.hands.reduce((n, h) => n + h.cards.length, 0)
    this.seats[s] = null
    this.emit('seat')
    return true
  }

  /** The player moves to an empty seat, with all they have at theirs (not while their chips are in play). */
  move(from: number, to: number) {
    const seat = this.seats[from]
    if (!seat || this.playing(from) || !Number.isInteger(to) || to < 0 || to >= SEAT_COUNT || this.seats[to]) return false
    this.seats[to] = seat
    this.seats[from] = null
    this.emit('seat')
    return true
  }

  /** The seat's chips in hand made `chips` (the dev panel's, in a round): those riding on its hands stay as they are. */
  setBankroll(s: number, chips: number) {
    const seat = this.seats[s]
    if (!seat) return false
    seat.bankroll = Math.max(0, Math.floor(chips))
    this.emit('seat')
    return true
  }

  /** The seat's chips made `chips`, bet included (the dev panel's, between rounds): a bet more than that comes off its circle. */
  setChips(s: number, chips: number) {
    const seat = this.seats[s]
    if (!seat || this.playing(s)) return false
    if (chips < this.bet(s)) this.clearBet(s)
    seat.bankroll = chips - this.bet(s)
    this.emit('seat')
    return true
  }

  /** More chips for a seat that has run out (between rounds). */
  refill(s: number, amount: number) {
    const seat = this.seats[s]
    if (!seat || this.playing(s)) return false
    seat.bankroll += amount
    this.emit('refill')
    return true
  }

  // Betting.

  /** The chips on a seat's circle, before the deal. */
  bet(s: number) {
    return this.phase === 'bet' ? (this.seats[s]?.hands[0]?.stake ?? 0) : 0
  }

  /** Last round's cards and chips are still out: they go, and a new round's betting starts. */
  clearRound() {
    if (this.phase !== 'done') return false
    this.discards += this.dealer.length
    for (const seat of this.seats) {
      if (!seat) continue
      this.discards += seat.hands.reduce((n, h) => n + h.cards.length, 0)
      seat.hands = []
      seat.active = -1
      seat.insurance = seat.insuranceWin = 0
      seat.insured = null
    }
    this.dealer = []
    this.turn = -1
    this.phase = 'bet'
    this.emit('clear')
    return true
  }

  private stake(seat: Seat) {
    if (!seat.hands.length) seat.hands.push(newHand(0))
    return seat.hands[0]
  }

  canBet(s: number, chip: number) {
    const seat = this.seats[s]
    return !!seat && (this.phase === 'bet' || this.phase === 'done') && seat.bankroll >= chip && this.bet(s) + chip <= LIMIT
  }

  addChip(s: number, chip: Chip) {
    if (!CHIPS.includes(chip) || !this.canBet(s, chip)) return false
    this.clearRound()
    const seat = this.seats[s]!
    this.stake(seat).stake += chip
    seat.bankroll -= chip
    this.emit('bet')
    return true
  }

  /** All the seat's chips on its circle (all in), or as many as the limit takes. */
  canAllIn(s: number) {
    const seat = this.seats[s]
    return !!seat && (this.phase === 'bet' || this.phase === 'done') && seat.bankroll >= CHIPS[0] && this.bet(s) < LIMIT
  }

  allIn(s: number) {
    if (!this.canAllIn(s)) return false
    this.clearRound()
    const seat = this.seats[s]!
    const h = this.stake(seat)
    const stake = Math.min(LIMIT, seat.bankroll + h.stake)
    seat.bankroll -= stake - h.stake
    h.stake = stake
    this.emit('bet')
    return true
  }

  /** One chip of `chip` taken back off the circle. */
  canRemoveChip(s: number, chip: number) {
    return this.phase === 'bet' && this.bet(s) >= chip
  }

  removeChip(s: number, chip: Chip) {
    if (!CHIPS.includes(chip) || !this.canRemoveChip(s, chip)) return false
    const seat = this.seats[s]!
    seat.hands[0].stake -= chip
    seat.bankroll += chip
    this.emit('unbet')
    return true
  }

  clearBet(s: number) {
    if (this.phase !== 'bet' || !this.bet(s)) return false
    const seat = this.seats[s]!
    seat.bankroll += seat.hands[0].stake
    seat.hands[0].stake = 0
    this.emit('unbet')
    return true
  }

  /** The seat's last bet (times `times`) on its circle again, if the player has it. */
  canRebet(s: number, times = 1) {
    const seat = this.seats[s]
    if (!seat || !seat.lastBet || (this.phase !== 'bet' && this.phase !== 'done')) return false
    const bet = this.bet(s)
    return seat.bankroll + bet >= seat.lastBet * times && bet !== seat.lastBet * times && seat.lastBet * times <= LIMIT
  }

  rebet(s: number, times = 1) {
    if (!this.canRebet(s, times)) return false
    this.clearRound()
    const seat = this.seats[s]!
    const h = this.stake(seat)
    seat.bankroll += h.stake - seat.lastBet * times
    h.stake = seat.lastBet * times
    this.emit('bet')
    return true
  }

  // Dealing.

  private draw(up = true): TableCard {
    return { card: this.shoe.draw(), up, sideways: false }
  }

  canDeal() {
    return this.phase === 'bet' && this.seats.some((_, s) => this.bet(s) > 0)
  }

  /** Deals every seat with a bet on its circle; seats without one sit the round out. */
  deal() {
    if (!this.canDeal()) return false
    const order = DEAL_ORDER.filter((s) => this.bet(s) > 0)
    for (const seat of this.seats) {
      if (!seat) continue
      if (seat.hands[0]?.stake) seat.lastBet = seat.hands[0].stake
      else seat.hands = []
    }
    if (this.shoe.finished) {
      this.shoe = this.makeShoe()
      this.discards = 0
      this.emit('shuffle')
    }
    this.phase = 'play'
    // One card each, the dealer's face up; a second each, the dealer's face down.
    for (const up of [true, false]) {
      for (const s of order) {
        this.seats[s]!.hands[0].cards.push(this.draw())
        this.emit('card')
      }
      this.dealer.push(this.draw(up))
      this.emit('card')
    }
    for (const s of order) this.seats[s]!.active = 0

    if (this.dealer[0].card.rank === 1) {
      let asked = false
      for (const s of order) {
        const seat = this.seats[s]!
        const can = this.insuranceCost(s) > 0 && seat.bankroll >= this.insuranceCost(s)
        seat.insured = can ? null : false
        asked ||= can
      }
      if (asked) {
        this.phase = 'insurance'
        return true
      }
    }
    this.peek()
    return true
  }

  /** The insurance bet: half the stake, paying 2 to 1 if the dealer has blackjack. */
  insuranceCost(s: number) {
    return Math.floor((this.seats[s]?.hands[0]?.stake ?? 0) / 2)
  }

  /** The seat is yet to say whether it takes insurance. */
  asked(s: number) {
    return this.phase === 'insurance' && inRound(this.seats[s] ?? null) && this.seats[s]!.insured === null
  }

  insure(s: number, take: boolean) {
    if (!this.asked(s)) return false
    const seat = this.seats[s]!
    seat.insured = take
    if (take) {
      seat.insurance = this.insuranceCost(s)
      seat.bankroll -= seat.insurance
      this.emit('insure')
    }
    if (this.seats.every((x, k) => !this.asked(k) || !x)) {
      this.phase = 'play'
      this.peek()
    }
    return true
  }

  /** Every seat yet to say declines (its time ran out). */
  declineInsurance() {
    if (this.phase !== 'insurance') return false
    for (let s = 0; s < SEAT_COUNT; s++) if (this.asked(s)) this.insure(s, false)
    return true
  }

  /**
   * The dealer, with an ace or a ten up, looks under the hole card. Blackjack: it is turned over and
   * the round ends. Otherwise insurance is lost, and the players' blackjacks stand (paid at the end).
   */
  private peek() {
    const up = this.dealer[0].card
    const dealerBJ = (up.rank === 1 || value(up) === 10) && isNatural(this.dealer.map((t) => t.card))
    const insured = this.seats.filter((x): x is Seat => !!x && x.insurance > 0)
    for (const seat of insured) {
      if (dealerBJ) seat.insuranceWin = seat.insurance * 2
      else seat.insurance = 0
    }
    if (insured.length && !dealerBJ) this.emit('insurance')
    for (const seat of this.seats) {
      if (!inRound(seat)) continue
      seat.insured = null
      if (dealerBJ || isNatural(seat.hands[0].cards.map((t) => t.card))) seat.hands[0].done = true
    }
    this.next()
  }

  // Playing.

  /** The hand being played, if it is this seat's turn. */
  hand(s: number): Hand | undefined {
    const seat = this.seats[s]
    return this.phase === 'play' && this.turn === s && seat ? seat.hands[seat.active] : undefined
  }

  private cards(h: Hand) {
    return h.cards.map((t) => t.card)
  }

  canHit(s: number) {
    const h = this.hand(s)
    return !!h && !h.done
  }

  canDouble(s: number) {
    const h = this.hand(s)
    return !!h && !h.done && h.cards.length === 2 && !h.splitAces && this.seats[s]!.bankroll >= h.stake
  }

  canSplit(s: number) {
    const h = this.hand(s)
    const seat = this.seats[s]
    if (!h || !seat || h.done || h.cards.length !== 2 || seat.hands.length >= MAX_HANDS || h.splitAces) return false
    if (seat.bankroll < h.stake) return false
    const [a, b] = this.cards(h)
    return value(a) === value(b)
  }

  hit(s: number) {
    if (!this.canHit(s)) return false
    const h = this.hand(s)!
    h.cards.push(this.draw())
    this.emit('card')
    const { total } = score(this.cards(h))
    if (total > 21) this.bust(h)
    else if (total === 21) h.done = true
    if (h.done) this.next()
    return true
  }

  stand(s: number) {
    const h = this.hand(s)
    if (!h || h.done) return false
    h.done = true
    this.next()
    return true
  }

  double(s: number) {
    if (!this.canDouble(s)) return false
    const h = this.hand(s)!
    this.seats[s]!.bankroll -= h.stake
    h.stake *= 2
    h.doubled = true
    this.emit('double')
    const card = this.draw()
    card.sideways = true
    h.cards.push(card)
    this.emit('card')
    if (score(this.cards(h)).total > 21) this.bust(h)
    h.done = true
    this.next()
    return true
  }

  split(s: number) {
    if (!this.canSplit(s)) return false
    const seat = this.seats[s]!
    const h = this.hand(s)!
    const aces = h.cards[0].card.rank === 1
    const second = h.cards.pop()!
    const other = newHand(h.stake)
    other.cards.push(second)
    other.fromSplit = h.fromSplit = true
    other.splitAces = h.splitAces = aces
    seat.bankroll -= h.stake
    seat.hands.splice(seat.active + 1, 0, other)
    this.emit('split')
    if (aces) {
      // One card on each ace, and no more.
      for (const a of [h, other]) {
        a.cards.push(this.draw())
        this.emit('card')
        a.done = true
      }
      this.next()
      return true
    }
    this.enter(s, seat.active)
    return true
  }

  /** The seat's turn ends now (its time ran out): every hand it has left stands. */
  standAll(s: number) {
    if (this.phase !== 'play' || this.turn !== s) return false
    for (const h of this.seats[s]!.hands) h.done = true
    this.next()
    return true
  }

  /** A hand over 21: its chips are taken at once; its cards stay till the round ends. */
  private bust(h: Hand) {
    h.outcome = 'bust'
    h.stake = 0
    h.done = true
    this.emit('bust')
  }

  /** Play moves to the seat's hand i: a split hand gets its second card now; 21 plays itself. */
  private enter(s: number, i: number) {
    const seat = this.seats[s]!
    this.turn = s
    seat.active = i
    const h = seat.hands[i]
    if (h.cards.length === 1) {
      h.cards.push(this.draw())
      this.emit('card')
    }
    if (score(this.cards(h)).total === 21) h.done = true
    if (h.done) this.next()
  }

  /** On to the next hand not done: the same seat's, then the next seat's in the dealing order; else the dealer plays. */
  private next() {
    for (const s of DEAL_ORDER) {
      const seat = this.seats[s]
      if (!inRound(seat)) continue
      const i = seat.hands.findIndex((h) => !h.done)
      if (i < 0) continue
      if (s !== this.turn || i !== seat.active || seat.hands[i].cards.length < 2) this.enter(s, i)
      return
    }
    this.finish()
  }

  /** The dealer turns the hole card and, unless no hand needs it, draws to 17; then everyone is paid. */
  private finish() {
    this.turn = -1
    const round = this.seats.filter(inRound)
    for (const seat of round) seat.active = -1
    this.dealer[1].up = true
    this.emit('flip')
    const hands = round.flatMap((seat) => seat.hands)
    // A hand the dealer must beat: not bust, and not a blackjack (paid whatever the dealer draws).
    const contest = hands.some((h) => h.outcome !== 'bust' && !(isNatural(this.cards(h)) && !h.fromSplit))
    const dealerCards = () => this.dealer.map((t) => t.card)
    if (contest) {
      while (score(dealerCards()).total < 17) {
        this.dealer.push(this.draw())
        this.emit('card')
      }
    }
    const d = score(dealerCards()).total
    const dealerBJ = isNatural(dealerCards())

    for (const h of hands) {
      if (h.outcome === 'bust') continue
      const cards = this.cards(h)
      const t = score(cards).total
      const natural = isNatural(cards) && !h.fromSplit
      if (natural && !dealerBJ) {
        h.outcome = 'blackjack'
        h.win = Math.floor(h.stake * 1.5)
      } else if (dealerBJ) {
        h.outcome = natural ? 'push' : 'lose'
      } else if (d > 21 || t > d) {
        h.outcome = 'win'
        h.win = h.stake
      } else if (t === d) h.outcome = 'push'
      else h.outcome = 'lose'
      if (h.outcome === 'lose') h.stake = 0
    }
    for (const seat of round) if (seat.insurance && !dealerBJ) seat.insurance = 0
    this.emit('settle')

    for (const seat of round) {
      for (const h of seat.hands) {
        seat.bankroll += h.stake + h.win
        h.stake = h.win = 0
      }
      seat.bankroll += seat.insurance + seat.insuranceWin
      seat.insurance = seat.insuranceWin = 0
    }
    this.phase = 'done'
    this.emit('collect')
  }

  /** The dealer's total, of the cards face up. */
  get dealerScore() {
    const shown = this.dealer.filter((t) => t.up).map((t) => t.card)
    return shown.length ? score(shown) : null
  }
}

/** The table as one player sees it: the dealer's hole card unknown until it is turned (only its place in the shoe). */
export function hidden(snap: Snap): Snap {
  return { ...snap, dealer: snap.dealer.map((t) => (t.up ? t : { ...t, card: { rank: 1, suit: 's', id: t.card.id } })) }
}

export type Options = TableOptions & { bankroll: number }

/** One player alone at the table, in the middle seat: the single-player game. */
export class Blackjack {
  readonly table: Table

  constructor(o: Options) {
    this.table = new Table(o)
    this.table.sit(SOLO, o.bankroll)
    this.table.drain()
  }

  private get seat() {
    return this.table.seats[SOLO]!
  }

  get phase() {
    return this.table.phase
  }
  get bankroll() {
    return this.seat.bankroll
  }
  set bankroll(n: number) {
    this.seat.bankroll = n
  }
  get hands() {
    return this.seat.hands
  }
  get dealer() {
    return this.table.dealer
  }
  get active() {
    return this.seat.active
  }
  get lastBet() {
    return this.seat.lastBet
  }
  get insurance() {
    return this.seat.insurance
  }
  get discards() {
    return this.table.discards
  }
  get shoeLeft() {
    return this.table.shoeLeft
  }
  get bet() {
    return this.table.bet(SOLO)
  }
  get insuranceCost() {
    return this.table.insuranceCost(SOLO)
  }
  get hand() {
    return this.table.hand(SOLO)
  }
  get dealerScore() {
    return this.table.dealerScore
  }

  drain() {
    return this.table.drain()
  }
  snap() {
    return this.table.snap()
  }
  canBet(chip: number) {
    return this.table.canBet(SOLO, chip)
  }
  addChip(chip: Chip) {
    return this.table.addChip(SOLO, chip)
  }
  canRemoveChip(chip: number) {
    return this.table.canRemoveChip(SOLO, chip)
  }
  removeChip(chip: Chip) {
    return this.table.removeChip(SOLO, chip)
  }
  clearBet() {
    return this.table.clearBet(SOLO)
  }
  canRebet(times = 1) {
    return this.table.canRebet(SOLO, times)
  }
  rebet(times = 1) {
    return this.table.rebet(SOLO, times)
  }
  canDeal() {
    return this.table.canDeal()
  }
  deal() {
    return this.table.deal()
  }
  insure(take: boolean) {
    return this.table.insure(SOLO, take)
  }
  canHit() {
    return this.table.canHit(SOLO)
  }
  canDouble() {
    return this.table.canDouble(SOLO)
  }
  canSplit() {
    return this.table.canSplit(SOLO)
  }
  hit() {
    return this.table.hit(SOLO)
  }
  stand() {
    return this.table.stand(SOLO)
  }
  double() {
    return this.table.double(SOLO)
  }
  split() {
    return this.table.split(SOLO)
  }
}

function newHand(stake: number): Hand {
  return { cards: [], stake, win: 0, outcome: null, doubled: false, fromSplit: false, splitAces: false, done: false }
}

export type Move = 'hit' | 'stand' | 'double' | 'split'

/**
 * Basic strategy for six decks, dealer standing on soft 17, doubling after splits allowed: the play
 * that loses least on average. `up` is the dealer's up card.
 */
export function advise(cards: readonly Card[], up: Card, can: { double: boolean; split: boolean }): Move {
  const d = value(up) === 1 ? 11 : value(up)
  if (can.split && cards.length === 2 && value(cards[0]) === value(cards[1])) {
    const p = value(cards[0])
    const split =
      p === 1 || p === 8 ? true
      : p === 10 || p === 5 ? false
      : p === 9 ? d !== 7 && d !== 10 && d !== 11
      : p === 7 ? d <= 7
      : p === 6 ? d <= 6
      : p === 4 ? d === 5 || d === 6
      : d <= 7 // 2s and 3s
    if (split) return 'split'
  }
  const { total, soft } = score(cards)
  const dbl = (m: Move): Move => (m === 'double' && !can.double ? (soft && total >= 18 ? 'stand' : 'hit') : m)
  if (soft) {
    if (total >= 20) return 'stand'
    if (total === 19) return dbl(d === 6 ? 'double' : 'stand')
    if (total === 18) return dbl(d >= 3 && d <= 6 ? 'double' : d <= 8 ? 'stand' : 'hit')
    if (total === 17) return dbl(d >= 3 && d <= 6 ? 'double' : 'hit')
    if (total >= 15) return dbl(d >= 4 && d <= 6 ? 'double' : 'hit')
    return dbl(d >= 5 && d <= 6 ? 'double' : 'hit')
  }
  if (total >= 17) return 'stand'
  if (total >= 13) return d <= 6 ? 'stand' : 'hit'
  if (total === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit'
  if (total === 11) return dbl('double')
  if (total === 10) return dbl(d <= 9 ? 'double' : 'hit')
  if (total === 9) return dbl(d >= 3 && d <= 6 ? 'double' : 'hit')
  return 'hit'
}
