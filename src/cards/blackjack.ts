// Blackjack, as dealt in a casino: six decks in a shoe cut three quarters of the way in, the dealer
// takes a hole card and peeks under an ace or a ten for blackjack, stands on all 17s, blackjack pays
// 3 to 2 and insurance 2 to 1. The player may double any first two cards (after a split too), split
// a pair up to four hands, split aces once and take one card on each.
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

/** The table as it is: what the room draws. */
export type Snap = {
  dealer: TableCard[]
  hands: HandView[]
  /** Which hand the player is playing (-1: none). */
  active: number
  insurance: number
  insuranceWin: number
  /** The player's chips off the table. */
  bankroll: number
  /** Cards in the discard holder. */
  discards: number
}

/**
 * What happened, for the room to show: a bet placed or taken back, the old cards cleared, a card
 * dealt (to the dealer or a hand), the hole card turned, a hand split or doubled, insurance taken
 * or settled, a busted hand's chips taken, the hands paid or taken, the chips handed back, a new shoe.
 */
export type EventKind = 'bet' | 'unbet' | 'clear' | 'card' | 'flip' | 'split' | 'double' | 'insure' | 'insurance' | 'bust' | 'settle' | 'collect' | 'shuffle'
export type TableEvent = { kind: EventKind; snap: Snap }

export const DECKS = 6
export const MAX_HANDS = 4
export const CHIPS = [1, 5, 25, 100, 500, 1000] as const
export type Chip = (typeof CHIPS)[number]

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
  let left = Math.floor(amount)
  for (let i = CHIPS.length - 1; i >= 0; i--) {
    while (left >= CHIPS[i]) {
      out.push(CHIPS[i])
      left -= CHIPS[i]
    }
  }
  return out
}

type Hand = HandView & { fromSplit: boolean; splitAces: boolean; done: boolean }

export type Options = {
  bankroll: number
  /** Shuffles. */
  rnd?: () => number
  /** A shoe of the engine's own making, for tests: called for each new shoe. */
  shoe?: () => Shoe
}

export class Blackjack {
  phase: Phase = 'bet'
  bankroll: number
  hands: Hand[] = []
  dealer: TableCard[] = []
  active = -1
  insurance = 0
  insuranceWin = 0
  /** What was bet on the last round dealt (for 重复下注). */
  lastBet = 0
  discards = 0
  /** Every step so far not yet taken by `drain`. */
  private log: TableEvent[] = []
  private shoe: Shoe
  private makeShoe: () => Shoe

  constructor(o: Options) {
    this.bankroll = o.bankroll
    const rnd = o.rnd ?? seeded(Date.now())
    this.makeShoe = o.shoe ?? (() => new Shoe(DECKS, rnd))
    this.shoe = this.makeShoe()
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
      hands: this.hands.map((h) => ({ cards: cards(h.cards), stake: h.stake, win: h.win, outcome: h.outcome, doubled: h.doubled })),
      active: this.active,
      insurance: this.insurance,
      insuranceWin: this.insuranceWin,
      bankroll: this.bankroll,
      discards: this.discards,
    }
  }

  private emit(kind: EventKind) {
    this.log.push({ kind, snap: this.snap() })
  }

  /** The chips on the betting circle, before the deal. */
  get bet() {
    return this.phase === 'bet' ? (this.hands[0]?.stake ?? 0) : 0
  }

  /** Cards left in the shoe. */
  get shoeLeft() {
    return this.shoe.left
  }

  // Betting.

  /** Last round's cards and chips are still out: they go, and a new round's betting starts. */
  private newRound() {
    if (this.phase !== 'done') return
    this.discards += this.dealer.length + this.hands.reduce((n, h) => n + h.cards.length, 0)
    this.dealer = []
    this.hands = []
    this.active = -1
    this.insurance = this.insuranceWin = 0
    this.phase = 'bet'
    this.emit('clear')
  }

  private stake() {
    if (!this.hands.length) this.hands.push(newHand(0))
    return this.hands[0]
  }

  canBet(chip: number) {
    return (this.phase === 'bet' || this.phase === 'done') && this.bankroll >= chip && this.bet + chip <= 100000
  }

  addChip(chip: Chip) {
    if (!this.canBet(chip)) return false
    this.newRound()
    this.stake().stake += chip
    this.bankroll -= chip
    this.emit('bet')
    return true
  }

  clearBet() {
    if (this.phase !== 'bet' || !this.bet) return false
    this.bankroll += this.hands[0].stake
    this.hands[0].stake = 0
    this.emit('unbet')
    return true
  }

  /** The last round's bet (times `times`) on the circle again, if the player has it. */
  canRebet(times = 1) {
    if (!this.lastBet || (this.phase !== 'bet' && this.phase !== 'done')) return false
    return this.bankroll + this.bet >= this.lastBet * times && this.bet !== this.lastBet * times
  }

  rebet(times = 1) {
    if (!this.canRebet(times)) return false
    this.newRound()
    const h = this.stake()
    this.bankroll += h.stake - this.lastBet * times
    h.stake = this.lastBet * times
    this.emit('bet')
    return true
  }

  // Dealing.

  private draw(up = true): TableCard {
    return { card: this.shoe.draw(), up, sideways: false }
  }

  canDeal() {
    return this.phase === 'bet' && this.bet > 0
  }

  deal() {
    if (!this.canDeal()) return false
    this.lastBet = this.bet
    if (this.shoe.finished) {
      this.shoe = this.makeShoe()
      this.discards = 0
      this.emit('shuffle')
    }
    const h = this.hands[0]
    this.phase = 'play'
    // One card each, the dealer's face up; a second each, the dealer's face down.
    h.cards.push(this.draw())
    this.emit('card')
    this.dealer.push(this.draw())
    this.emit('card')
    h.cards.push(this.draw())
    this.emit('card')
    this.dealer.push(this.draw(false))
    this.emit('card')
    this.active = 0

    const up = this.dealer[0].card
    if (up.rank === 1 && this.bankroll >= Math.floor(h.stake / 2) && Math.floor(h.stake / 2) > 0) {
      this.phase = 'insurance'
      return true
    }
    this.peek()
    return true
  }

  /** The insurance bet: half the stake, paying 2 to 1 if the dealer has blackjack. */
  get insuranceCost() {
    return Math.floor((this.hands[0]?.stake ?? 0) / 2)
  }

  insure(take: boolean) {
    if (this.phase !== 'insurance') return false
    if (take) {
      this.insurance = this.insuranceCost
      this.bankroll -= this.insurance
      this.emit('insure')
    }
    this.phase = 'play'
    this.peek()
    return true
  }

  /**
   * The dealer, with an ace or a ten up, looks under the hole card. Blackjack: it is turned over and
   * the round ends. Otherwise insurance is lost, and a player's blackjack is paid at once.
   */
  private peek() {
    const up = this.dealer[0].card
    const dealerBJ = (up.rank === 1 || value(up) === 10) && isNatural(this.dealer.map((t) => t.card))
    if (this.insurance) {
      if (dealerBJ) this.insuranceWin = this.insurance * 2
      else this.insurance = 0
      if (!dealerBJ) this.emit('insurance')
    }
    if (dealerBJ || isNatural(this.hands[0].cards.map((t) => t.card))) {
      this.hands[0].done = true
      this.finish()
      return
    }
    this.enter(0)
  }

  // Playing.

  get hand(): Hand | undefined {
    return this.phase === 'play' ? this.hands[this.active] : undefined
  }

  private cards(h: Hand) {
    return h.cards.map((t) => t.card)
  }

  canHit() {
    const h = this.hand
    return !!h && !h.done
  }

  canDouble() {
    const h = this.hand
    return !!h && !h.done && h.cards.length === 2 && !h.splitAces && this.bankroll >= h.stake
  }

  canSplit() {
    const h = this.hand
    if (!h || h.done || h.cards.length !== 2 || this.hands.length >= MAX_HANDS || h.splitAces) return false
    if (this.bankroll < h.stake) return false
    const [a, b] = this.cards(h)
    return value(a) === value(b)
  }

  hit() {
    if (!this.canHit()) return false
    const h = this.hand!
    h.cards.push(this.draw())
    this.emit('card')
    const { total } = score(this.cards(h))
    if (total > 21) this.bust(h)
    else if (total === 21) h.done = true
    if (h.done) this.next()
    return true
  }

  stand() {
    const h = this.hand
    if (!h || h.done) return false
    h.done = true
    this.next()
    return true
  }

  double() {
    if (!this.canDouble()) return false
    const h = this.hand!
    this.bankroll -= h.stake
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

  split() {
    if (!this.canSplit()) return false
    const h = this.hand!
    const aces = h.cards[0].card.rank === 1
    const second = h.cards.pop()!
    const other = newHand(h.stake)
    other.cards.push(second)
    other.fromSplit = h.fromSplit = true
    other.splitAces = h.splitAces = aces
    this.bankroll -= h.stake
    this.hands.splice(this.active + 1, 0, other)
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
    this.enter(this.active)
    return true
  }

  /** A hand over 21: its chips are taken at once; its cards stay till the round ends. */
  private bust(h: Hand) {
    h.outcome = 'bust'
    h.stake = 0
    h.done = true
    this.emit('bust')
  }

  /** Play moves to hand i: a split hand gets its second card now; 21 plays itself. */
  private enter(i: number) {
    this.active = i
    const h = this.hands[i]
    if (h.cards.length === 1) {
      h.cards.push(this.draw())
      this.emit('card')
    }
    if (score(this.cards(h)).total === 21) h.done = true
    if (h.done) this.next()
  }

  private next() {
    const i = this.hands.findIndex((h) => !h.done)
    if (i >= 0) {
      if (i !== this.active || this.hands[i].cards.length < 2) this.enter(i)
      return
    }
    this.finish()
  }

  /** The dealer turns the hole card and, unless every hand is bust, draws to 17; then everyone is paid. */
  private finish() {
    this.active = -1
    this.dealer[1].up = true
    this.emit('flip')
    const player = this.hands.map((h) => this.cards(h))
    const live = this.hands.some((h) => h.outcome !== 'bust')
    const lone = this.hands.length === 1 && isNatural(player[0])
    const dealerCards = () => this.dealer.map((t) => t.card)
    if (live && !lone) {
      while (score(dealerCards()).total < 17) {
        this.dealer.push(this.draw())
        this.emit('card')
      }
    }
    const d = score(dealerCards()).total
    const dealerBJ = isNatural(dealerCards())

    for (const h of this.hands) {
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
    if (this.insurance && !dealerBJ) this.insurance = 0
    this.emit('settle')

    for (const h of this.hands) {
      this.bankroll += h.stake + h.win
      h.stake = h.win = 0
    }
    this.bankroll += this.insurance + this.insuranceWin
    this.insurance = this.insuranceWin = 0
    this.phase = 'done'
    this.emit('collect')
  }

  /** The dealer's total, of the cards face up. */
  get dealerScore() {
    const shown = this.dealer.filter((t) => t.up).map((t) => t.card)
    return shown.length ? score(shown) : null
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
