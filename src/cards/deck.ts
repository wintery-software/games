// Playing cards: the 52 of a French deck, and a dealing shoe of several decks shuffled together.

export type Suit = 's' | 'h' | 'd' | 'c'
/** 1 is the ace, 11 to 13 the jack, queen and king. */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13

/**
 * A card, and which one of the shoe it is: `id` is its place in the shoe once shuffled, so a card on
 * the table is known by it, and a card face down tells nothing by it.
 */
export type Card = { rank: Rank; suit: Suit; id: number }

export const SUITS: Suit[] = ['s', 'h', 'd', 'c']
export const RANKS: Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]

export const isRed = (s: Suit) => s === 'h' || s === 'd'

/** The corner index: A, 2 … 10, J, Q, K. */
export function rankLabel(r: Rank) {
  return r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r)
}

export const SUIT_NAME: Record<Suit, string> = { s: '黑桃', h: '红桃', d: '方块', c: '梅花' }

/** A random number generator in [0, 1) from a seed: the same seed, the same numbers. */
export function seeded(seed: number) {
  let s = Math.floor(Math.abs(seed)) % 2147483646 || 1
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/**
 * A shoe of `decks` decks, shuffled, with a cut card placed `penetration` of the way in: once it
 * comes out, the shoe is finished after this round and shuffled again.
 */
export class Shoe {
  readonly cards: Card[] = []
  private next = 0
  readonly cut: number

  constructor(
    readonly decks: number,
    rnd: () => number,
    penetration = 0.75,
  ) {
    let id = 0
    for (let d = 0; d < decks; d++) for (const suit of SUITS) for (const rank of RANKS) this.cards.push({ rank, suit, id: id++ })
    // Fisher–Yates.
    for (let i = this.cards.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[this.cards[i], this.cards[j]] = [this.cards[j], this.cards[i]]
    }
    this.cards.forEach((c, i) => (c.id = i))
    this.cut = Math.round(this.cards.length * penetration)
  }

  /** The shoe as data, and back (an online table's, kept between its wakings). */
  state() {
    return { cards: this.cards, next: this.next, cut: this.cut }
  }

  static restore(s: { cards: Card[]; next: number; cut: number }) {
    const shoe = Object.create(Shoe.prototype) as Shoe
    Object.assign(shoe, { cards: s.cards, next: s.next, cut: s.cut, decks: Math.round(s.cards.length / 52) })
    return shoe
  }

  draw(): Card {
    // A round never runs a shoe dry (the cut card comes long before), but just in case, it starts over.
    if (this.next >= this.cards.length) this.next = 0
    return this.cards[this.next++]
  }

  /** The cut card has come out. */
  get finished() {
    return this.next >= this.cut
  }

  get left() {
    return this.cards.length - this.next
  }

  get dealt() {
    return this.next
  }
}
