// Dou dizhu (斗地主), as it is most often played: one deck and its two jokers, three players, 17
// cards each and three left face down. The players bid 1, 2 or 3 points for the three (叫分), each
// once, round from a player chosen at random; a 3 ends the bidding, and if nobody bids the cards are
// dealt again. The highest bidder is the landlord (地主): the three are shown to all and go into the
// landlord's hand, and the landlord plays alone against the other two (农民), leading first.
//
// Play goes round to the right (the next seat), each player beating the last play with a higher one
// of the same kind and size, or passing; once both others pass, whoever played last leads anew, any
// kind. A bomb (four of a kind) beats anything but a higher bomb and the rocket (both jokers), which
// beats everything. The first side out of cards wins.
//
// The stake is the bid times 底分 (`base`: the chips the table's host threw on it before the deal), doubled for every bomb or rocket played and for a
// spring (春天: the landlord goes out and the farmers never played; or 反春: the landlord played
// only their first lead), the doubling stopping at CAP. Each farmer pays the landlord the stake, or is
// paid it. Nobody loses more chips than they have: a landlord short of the farmers' two stakes pays
// each half of what they have. A seat whose chips are null (a robot's) has no end of them.
//
// As blackjack/game.ts does, every move changes the table at once and logs the step with a snapshot of the
// table after it, for the room (doudizhu/room.ts) to play back one step at a time.

import { JOKERS, RANKS, SUITS, type Card } from '../deck'
import { seeded } from '../../shared/random'

export const SEATS = 3
/** The most the bid is multiplied by (倍数封顶), however many bombs. */
export const CAP = 64
export const HAND = 17

export type Phase = 'wait' | 'bid' | 'play' | 'done'

/** A card on the table: face up or down (hidden from a player: see hidden). */
export type TableCard = { card: Card; up: boolean }

export type Kind =
  | 'single'
  | 'pair'
  | 'trio'
  /** 三带一 */
  | 'trio1'
  /** 三带一对 */
  | 'trio2'
  /** 顺子: five or more in a row. */
  | 'straight'
  /** 连对: three or more pairs in a row. */
  | 'pairs'
  /** 飞机: two or more trios in a row, alone or each with a single or a pair. */
  | 'plane'
  | 'plane1'
  | 'plane2'
  /** 四带二: four of a kind with two singles, or with two pairs. */
  | 'four2'
  | 'four22'
  | 'bomb'
  | 'rocket'

/** A play's kind, its highest main value (of the run, the trio, the four), and how long its run is. */
export type Combo = { kind: Kind; top: number; len: number; size: number }

export const KIND_NAME: Record<Kind, string> = {
  single: '单张',
  pair: '对子',
  trio: '三张',
  trio1: '三带一',
  trio2: '三带一对',
  straight: '顺子',
  pairs: '连对',
  plane: '飞机',
  plane1: '飞机',
  plane2: '飞机',
  four2: '四带二',
  four22: '四带两对',
  bomb: '炸弹',
  rocket: '王炸',
}

/** What a seat did last in this round of plays: the cards it played, or a pass. */
export type Played = { cards: Card[]; combo: Combo } | 'pass'

export type Result = {
  landlordWins: boolean
  /** The multiple the stake came to, before CAP. */
  times: number
  spring: 'spring' | 'anti' | null
  /** Each seat's chips won (+) or lost (−). */
  deltas: number[]
}

/** The table as it is: what the room draws. */
export type Snap = {
  phase: Phase
  /** Each seat's hand, largest card first. */
  hands: TableCard[][]
  /** The three cards left over, face down in the middle till the landlord takes them. */
  bottom: TableCard[]
  /** The three as they were shown, once they were (for the page to keep showing). */
  shown: Card[]
  /** Each seat's last play this round of plays (null: nothing yet). */
  played: (Played | null)[]
  /** Played cards cleared away, oldest first. */
  pile: Card[]
  /** Each seat's bid: null not yet, 0 for none (不叫), or 1 to 3. */
  bids: (number | null)[]
  landlord: number
  /** Whose move it is (-1: nobody's). */
  turn: number
  /** The seat whose play is to be beaten (-1: whoever is to move leads, any kind). */
  lead: number
  /** The bid times two for each bomb so far (and the spring, at the end). */
  times: number
  /** Each seat's chips (null: no end of them, a robot's). */
  chips: (number | null)[]
  /** The chips the host threw on the table, the first thrown first: 底分 is what they come to. */
  pot: number[]
  /** 底分: what a point of the bid is worth (0: no chips thrown yet). */
  base: number
  result: Result | null
}

/**
 * What happened: a seat's chips changed (`seat`), 底分 thrown or taken back (`bet`), the cards gathered up (`clear`) and dealt (`deal`),
 * a bid, the cards thrown in and dealt again for want of one (`redeal`), the three turned up
 * (`reveal`) and taken into the landlord's hand (`take`), a play, a pass, and the end (`settle`:
 * every hand shown, the chips changing hands).
 */
export type EventKind = 'seat' | 'bet' | 'clear' | 'deal' | 'bid' | 'redeal' | 'reveal' | 'take' | 'play' | 'pass' | 'sweep' | 'settle'
export type TableEvent = { kind: EventKind; snap: Snap }

// Cards.

/** A card's place in dou dizhu's order: 3 to K as they are, then A 14, 2 15, the jokers 16 and 17. */
export function value(c: Pick<Card, 'rank'>) {
  return c.rank === 1 ? 14 : c.rank === 2 ? 15 : c.rank >= 14 ? c.rank + 2 : c.rank
}

/** The name of a value, as the players say it. */
export function valueName(v: number) {
  return v === 16 ? '小王' : v === 17 ? '大王' : v === 14 ? 'A' : v === 15 ? '2' : v === 11 ? 'J' : v === 12 ? 'Q' : v === 13 ? 'K' : String(v)
}

const SUIT_ORDER = { s: 3, h: 2, c: 1, d: 0 }

/** Largest first, then by suit (as a hand is held). */
export function sortHand<T extends Card>(cards: T[]): T[] {
  return [...cards].sort((a, b) => value(b) - value(a) || SUIT_ORDER[b.suit] - SUIT_ORDER[a.suit])
}

/** The 54 cards, shuffled: each card's id its place in the deck once shuffled (so a card face down tells nothing by it). */
export function newDeck(rnd: () => number): Card[] {
  const cards: Card[] = []
  for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit, id: 0 })
  for (const j of JOKERS) cards.push({ ...j, id: 0 })
  for (let i = cards.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1))
    ;[cards[i], cards[k]] = [cards[k], cards[i]]
  }
  cards.forEach((c, i) => (c.id = i))
  return cards
}

// Plays.

/** How many of each value (index: value). */
function counts(values: number[]) {
  const n = Array<number>(18).fill(0)
  for (const v of values) n[v]++
  return n
}

/** A run: every value from `top - len + 1` to `top` has at least `k` cards, none above an A. */
const runOf = (n: number[], top: number, len: number, k: number) => {
  if (top > 14 || top - len + 1 < 3) return false
  for (let v = top - len + 1; v <= top; v++) if (n[v] < k) return false
  return true
}

/**
 * Every way the cards can be read as a play, the likeliest first (none: they are not one). A play of
 * eight can be a plane of two trios with wings, or four with two pairs: it is whichever the play it
 * answers is (see readAs), and the first one when it leads.
 */
export function readings(cards: readonly Pick<Card, 'rank'>[]): Combo[] {
  const vals = cards.map(value)
  const size = vals.length
  if (!size) return []
  const n = counts(vals)
  const distinct = n.filter((x) => x > 0).length
  const max = Math.max(...vals)
  const out: Combo[] = []
  const add = (kind: Kind, top: number, len = 1) => out.push({ kind, top, len, size })
  if (size === 2 && n[16] === 1 && n[17] === 1) return [{ kind: 'rocket', top: 17, len: 1, size }]
  if (size === 4 && distinct === 1) return [{ kind: 'bomb', top: vals[0], len: 1, size }]
  if (size === 1) add('single', vals[0])
  if (size === 2 && distinct === 1) add('pair', vals[0])
  if (size === 3 && distinct === 1) add('trio', vals[0])
  const trioAt = n.findIndex((x) => x === 3)
  if (size === 4 && trioAt > 0) add('trio1', trioAt)
  if (size === 5 && trioAt > 0 && n.some((x) => x === 2)) add('trio2', trioAt)
  if (size >= 5 && distinct === size && runOf(n, max, size, 1)) add('straight', max, size)
  if (size >= 6 && size % 2 === 0 && distinct === size / 2 && n.every((x) => x === 0 || x === 2) && runOf(n, max, size / 2, 2)) add('pairs', max, size / 2)
  // Planes: the longest run of trios the size allows, alone, with as many singles, or as many pairs.
  for (const [kind, per] of [['plane', 3], ['plane1', 4], ['plane2', 5]] as const) {
    if (size % per) continue
    const len = size / per
    if (len < 2) continue
    for (let top = 14; top - len + 1 >= 3; top--) {
      if (!runOf(n, top, len, 3)) continue
      const rest = n.slice()
      for (let v = top - len + 1; v <= top; v++) rest[v] -= 3
      // The wings: anything for singles (but not both jokers); pairs, every value's left over even.
      if (kind === 'plane' && rest.some((x) => x)) continue
      if (kind === 'plane1' && rest[16] && rest[17]) continue
      if (kind === 'plane2' && rest.some((x) => x % 2)) continue
      add(kind, top, len)
      break
    }
  }
  const fourAt = n.findIndex((x) => x === 4)
  if (fourAt > 0 && size === 6 && !(n[16] && n[17])) add('four2', fourAt)
  if (fourAt > 0 && size === 8 && n.every((x, v) => v === fourAt || x % 2 === 0)) add('four22', fourAt)
  return out
}

/** The cards as a play: the reading that answers `like` (of its kind and size), else the first. Null: not a play. */
export function readAs(cards: readonly Pick<Card, 'rank'>[], like?: Combo | null): Combo | null {
  const all = readings(cards)
  if (like) {
    const same = all.find((c) => c.kind === like.kind && c.len === like.len && c.size === like.size)
    if (same) return same
  }
  return all[0] ?? null
}

/** Whether play `a` beats play `b`. */
export function beats(a: Combo, b: Combo) {
  if (b.kind === 'rocket') return false
  if (a.kind === 'rocket') return true
  if (a.kind === 'bomb' && b.kind !== 'bomb') return true
  if (a.kind !== b.kind || a.len !== b.len || a.size !== b.size) return false
  return a.top > b.top
}

/** Whether `cards` may be played now over `against` (null: a lead). */
export function canPlay(cards: readonly Pick<Card, 'rank'>[], against: Combo | null) {
  const c = readAs(cards, against)
  return !!c && (!against || beats(c, against))
}

// The table.

export type TableState = {
  phase: Phase
  hands: Card[][]
  bottom: Card[]
  /** The three as dealt (kept once the landlord has them, to show). */
  three: Card[]
  shown: boolean
  played: (Played | null)[]
  pile: Card[]
  bids: (number | null)[]
  landlord: number
  turn: number
  lead: number
  times: number
  chips: (number | null)[]
  result: Result | null
  /** Who bid first in the last deal. */
  first: number
  /** How many plays the landlord and the farmers made (for the spring). */
  plays: [number, number]
  /** The chips thrown for 底分 (none in a table saved before they were). */
  pot?: number[]
}

export type TableOptions = {
  rnd?: () => number
  /** A deck of the engine's own making, for tests: called for each deal. */
  deck?: () => Card[]
}

const next = (s: number) => (s + 1) % SEATS

/**
 * A dou dizhu table of three seats. Every move names its seat; one the rules do not allow then is
 * refused (false) and changes nothing.
 */
export class Table {
  phase: Phase = 'wait'
  hands: Card[][] = [[], [], []]
  bottom: Card[] = []
  three: Card[] = []
  /** The bottom cards are face up (they were shown). */
  shown = false
  played: (Played | null)[] = [null, null, null]
  pile: Card[] = []
  bids: (number | null)[] = [null, null, null]
  landlord = -1
  turn = -1
  lead = -1
  times = 1
  chips: (number | null)[] = [null, null, null]
  result: Result | null = null
  first = -1
  plays: [number, number] = [0, 0]
  pot: number[] = []
  private log: TableEvent[] = []
  private rnd: () => number
  private makeDeck: () => Card[]

  constructor(o: TableOptions = {}, state?: TableState) {
    this.rnd = o.rnd ?? seeded(Date.now())
    this.makeDeck = o.deck ?? (() => newDeck(this.rnd))
    if (state) Object.assign(this, structuredClone(state))
  }

  state(): TableState {
    const { phase, hands, bottom, three, shown, played, pile, bids, landlord, turn, lead, times, chips, result, first, plays, pot } = this
    return structuredClone({ phase, hands, bottom, three, shown, played, pile, bids, landlord, turn, lead, times, chips, result, first, plays, pot })
  }

  snap(): Snap {
    return structuredClone({
      phase: this.phase,
      hands: this.hands.map((h) => h.map((card) => ({ card, up: true }))),
      bottom: this.bottom.map((card) => ({ card, up: this.shown })),
      shown: this.shown ? this.three : [],
      played: this.played,
      pile: this.pile,
      bids: this.bids,
      landlord: this.landlord,
      turn: this.turn,
      lead: this.lead,
      times: this.times,
      chips: this.chips,
      pot: this.pot,
      base: this.base,
      result: this.result,
    })
  }

  drain(): TableEvent[] {
    const out = this.log
    this.log = []
    return out
  }

  private emit(kind: EventKind) {
    this.log.push({ kind, snap: this.snap() })
  }

  /** In a deal: cards out, the seats' chips riding on it. */
  get live() {
    return this.phase === 'bid' || this.phase === 'play'
  }

  /** The play to beat now, if any. */
  get against(): Combo | null {
    const p = this.lead >= 0 && this.lead !== this.turn ? this.played[this.lead] : null
    return p && p !== 'pass' ? p.combo : null
  }

  /**
   * The fewest chips seat s is to be left with by hand (the dev panel): in a deal, what it would cost them were it lost
   * now (the landlord pays both farmers); between deals, none (底分 is then made to fit the chips at the table).
   */
  floor(s: number) {
    if (!this.live) return 0
    const stake = this.base * Math.min(this.times, CAP)
    return s === this.landlord ? stake * 2 : stake
  }

  /** 底分: what the chips thrown on the table come to. */
  get base() {
    return this.pot.reduce((t, c) => t + c, 0)
  }

  /** A chip thrown on the table for 底分 (between deals only: never changed under a deal on). */
  throwChip(chip: number) {
    if (this.live || !Number.isInteger(chip) || chip <= 0) return false
    this.pot.push(chip)
    this.emit('bet')
    return true
  }

  /** The last chip thrown taken back off the top. */
  takeChip() {
    if (this.live || !this.pot.length) return false
    this.pot.pop()
    this.emit('bet')
    return true
  }

  /** Every chip thrown taken back. */
  clearPot() {
    if (this.live || !this.pot.length) return false
    this.pot = []
    this.emit('bet')
    return true
  }

  /** 底分 brought down to `most` at the most: the last chips thrown taken back off the top till it fits. */
  fitPot(most: number) {
    if (this.live || this.base <= most) return false
    while (this.base > most) this.pot.pop()
    this.emit('bet')
    return true
  }

  /** A player's chips set by hand (the dev panel), in a deal too: it is settled on what they have when it ends. */
  changeChips(s: number, chips: number) {
    if (s < 0 || s >= SEATS || this.chips[s] === null) return false
    this.chips[s] = Math.max(0, Math.floor(chips))
    this.emit('seat')
    return true
  }

  /** A seat's chips set (sitting down, getting up, given more): null for no end of them. Not in a deal. */
  setChips(s: number, chips: number | null) {
    if (s < 0 || s >= SEATS || this.live) return false
    this.chips[s] = chips === null ? null : Math.max(0, Math.floor(chips))
    this.emit('seat')
    return true
  }

  /** The last deal's cards gathered up. */
  clear() {
    if (this.phase !== 'done') return false
    this.reset()
    this.phase = 'wait'
    this.emit('clear')
    return true
  }

  private reset() {
    this.hands = [[], [], []]
    this.bottom = []
    this.three = []
    this.shown = false
    this.played = [null, null, null]
    this.pile = []
    this.bids = [null, null, null]
    this.landlord = -1
    this.turn = -1
    this.lead = -1
    this.times = 1
    this.result = null
    this.plays = [0, 0]
  }

  /** Shuffles and deals; the first to bid is the next after the last deal's first (at random the first time). */
  deal() {
    if (this.phase === 'done') this.clear()
    if (this.phase !== 'wait') return false
    const deck = this.makeDeck()
    for (let i = 0; i < SEATS * HAND; i++) this.hands[i % SEATS].push(deck[i])
    this.hands = this.hands.map((h) => sortHand(h))
    this.bottom = deck.slice(SEATS * HAND, SEATS * HAND + 3)
    this.three = [...this.bottom]
    this.first = this.first < 0 ? Math.floor(this.rnd() * SEATS) : next(this.first)
    this.turn = this.first
    this.phase = 'bid'
    this.emit('deal')
    return true
  }

  /** The highest bid so far. */
  get high() {
    return Math.max(0, ...this.bids.map((b) => b ?? 0))
  }

  canBid(s: number, n: number) {
    return this.phase === 'bid' && this.turn === s && Number.isInteger(n) && n >= 0 && n <= 3 && (n === 0 || n > this.high)
  }

  /** Seat s bids n points (0: none). */
  bid(s: number, n: number) {
    if (!this.canBid(s, n)) return false
    this.bids[s] = n
    // The next to bid, if the bidding goes on: the step shows whose turn it is now.
    const t = next(s)
    const more = n !== 3 && this.bids[t] === null
    this.turn = more ? t : -1
    this.emit('bid')
    if (more) return true
    if (n === 3) {
      this.crown(s)
      return true
    }
    // Everybody has bid once.
    if (this.high === 0) {
      this.reset()
      this.phase = 'wait'
      this.emit('redeal')
      this.deal()
      return true
    }
    this.crown(this.bids.indexOf(this.high))
    return true
  }

  private crown(s: number) {
    this.landlord = s
    this.times = this.bids[s]!
    this.turn = -1
    this.shown = true
    this.emit('reveal')
    this.hands[s] = sortHand([...this.hands[s], ...this.bottom])
    this.bottom = []
    this.phase = 'play'
    this.turn = s
    this.lead = -1
    this.emit('take')
  }

  /** The cards of seat s's hand with these ids, if it has them all (and no id twice). */
  private take(s: number, ids: readonly number[]) {
    const hand = this.hands[s]
    if (new Set(ids).size !== ids.length) return null
    const cards = ids.map((id) => hand.find((c) => c.id === id))
    return cards.every(Boolean) ? (cards as Card[]) : null
  }

  canPlay(s: number, ids: readonly number[]) {
    if (this.phase !== 'play' || this.turn !== s || !ids.length) return false
    const cards = this.take(s, ids)
    return !!cards && canPlay(cards, this.against)
  }

  /** Seat s plays the cards with these ids. */
  play(s: number, ids: readonly number[]) {
    if (!this.canPlay(s, ids)) return false
    const cards = sortHand(this.take(s, ids)!)
    const combo = readAs(cards, this.against)!
    this.clearPlayed(s)
    this.hands[s] = this.hands[s].filter((c) => !ids.includes(c.id))
    this.played[s] = { cards, combo }
    this.lead = s
    this.plays[s === this.landlord ? 0 : 1]++
    if (combo.kind === 'bomb' || combo.kind === 'rocket') this.times *= 2
    if (!this.hands[s].length) {
      this.turn = -1
      this.emit('play')
      this.finish(s)
      return true
    }
    this.turn = next(s)
    this.emit('play')
    return true
  }

  canPass(s: number) {
    return this.phase === 'play' && this.turn === s && this.lead >= 0 && this.lead !== s
  }

  pass(s: number) {
    if (!this.canPass(s)) return false
    this.clearPlayed(s)
    this.played[s] = 'pass'
    this.turn = next(s)
    // Round to the one who played last: theirs to lead again, the trick's cards swept onto the pile first.
    const over = this.turn === this.lead
    if (over) this.lead = -1
    this.emit('pass')
    if (over) {
      for (let t = 0; t < SEATS; t++) this.clearPlayed(t)
      this.emit('sweep')
    }
    return true
  }

  /** A seat's last play goes to the pile as it moves again. */
  private clearPlayed(s: number) {
    const p = this.played[s]
    if (p && p !== 'pass') this.pile.push(...p.cards)
    this.played[s] = null
  }

  private finish(winner: number) {
    const L = this.landlord
    const landlordWins = winner === L
    let spring: Result['spring'] = null
    if (landlordWins && this.plays[1] === 0) spring = 'spring'
    if (!landlordWins && this.plays[0] === 1) spring = 'anti'
    if (spring) this.times *= 2
    const stake = this.base * Math.min(this.times, CAP)
    const deltas = [0, 0, 0]
    const has = (s: number) => this.chips[s] ?? Infinity
    const farmers = [0, 1, 2].filter((s) => s !== L)
    if (landlordWins) {
      for (const f of farmers) {
        const paid = Math.min(stake, has(f))
        deltas[f] -= paid
        deltas[L] += paid
      }
    } else {
      const owed = Math.min(stake * 2, has(L))
      const each = Math.floor(owed / 2)
      deltas[L] -= each * 2
      for (const f of farmers) deltas[f] += each
    }
    this.chips = this.chips.map((c, s) => (c === null ? null : c + deltas[s]))
    this.result = { landlordWins, times: this.times, spring, deltas }
    this.phase = 'done'
    this.turn = -1
    this.emit('settle')
  }

  /** Whether seats s and t play on the same side. */
  allies(s: number, t: number) {
    return s === t || (s !== this.landlord && t !== this.landlord)
  }
}

/**
 * The table as player `me` sees it (-1: someone watching): the other hands face down and in an order
 * of their own (by id, which tells nothing), the three face down till shown. Once the deal is over
 * every hand is shown.
 */
export function hidden(snap: Snap, me: number): Snap {
  const mask = (t: TableCard): TableCard => ({ card: { rank: 1, suit: 's', id: t.card.id }, up: false })
  const open = snap.phase === 'done'
  return {
    ...snap,
    hands: snap.hands.map((h, s) => (s === me || open ? h : h.map(mask).sort((a, b) => a.card.id - b.card.id))),
    bottom: snap.bottom.map((t) => (t.up ? t : mask(t))),
  }
}
