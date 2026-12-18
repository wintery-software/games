import { describe, expect, test } from 'vitest'

import { advise, Blackjack, hidden, score, Table, type EventKind } from '../src/cards/blackjack/game'
import { chipsFor } from '../src/cards/chips'
import { Shoe, type Card, type Rank, type Suit } from '../src/cards/deck'
import { seeded } from '../src/shared/random'

const c = (rank: Rank, suit: Suit = 's', id = 0): Card => ({ rank, suit, id })

/** A shoe that deals these ranks first, in this order (player, dealer up, player, dealer hole, then draws). */
function rigged(ranks: Rank[]) {
  return () => {
    const shoe = new Shoe(6, seeded(1))
    ranks.forEach((r, i) => (shoe.cards[i] = c(r, 'h', 1000 + i)))
    return shoe
  }
}

function table(ranks: Rank[], bankroll = 1000, bet: 5 | 25 | 100 = 100) {
  const g = new Blackjack({ bankroll, shoe: rigged(ranks) })
  g.addChip(bet)
  g.deal()
  return g
}

const kinds = (g: Blackjack) => g.drain().map((e) => e.kind) as EventKind[]

describe('score', () => {
  test('counts an ace 11 while that keeps the hand at 21 or under', () => {
    expect(score([c(1), c(6)])).toEqual({ total: 17, soft: true })
    expect(score([c(1), c(6), c(10)])).toEqual({ total: 17, soft: false })
    expect(score([c(1), c(1), c(9)])).toEqual({ total: 21, soft: true })
    expect(score([c(13), c(12), c(2)])).toEqual({ total: 22, soft: false })
  })
})

describe('chips', () => {
  test('an amount breaks into the fewest chips, largest first', () => {
    expect(chipsFor(137)).toEqual([100, 25, 5, 5, 1, 1])
    expect(chipsFor(0)).toEqual([])
  })
  test('large amounts in the large chips, up to $1B', () => {
    expect(chipsFor(65_000)).toEqual([50_000, 10_000, 5000])
    expect(chipsFor(1_234_000_000)).toEqual([1_000_000_000, 100_000_000, 100_000_000, 10_000_000, 10_000_000, 10_000_000, 1_000_000, 1_000_000, 1_000_000, 1_000_000])
    expect(chipsFor(3_000_000_000)).toEqual([1_000_000_000, 1_000_000_000, 1_000_000_000])
  })
})

describe('a round', () => {
  test('a win pays 1 to 1, and the chips come back to the player', () => {
    // Player 10 + 9 = 19; dealer 10 + 7 = 17, stands.
    const g = table([10, 10, 9, 7])
    expect(g.phase).toBe('play')
    g.stand()
    expect(g.phase).toBe('done')
    expect(g.bankroll).toBe(1100)
  })

  test('blackjack pays 3 to 2 at once, and the dealer draws nothing', () => {
    const g = table([1, 9, 13, 7, 5])
    expect(g.phase).toBe('done')
    expect(g.bankroll).toBe(1150)
    expect(g.dealer).toHaveLength(2)
    expect(g.hands[0].outcome).toBe('blackjack')
  })

  test('the dealer stands on soft 17', () => {
    const g = table([10, 1, 8, 6])
    g.insure(false)
    g.stand()
    expect(score(g.dealer.map((t) => t.card))).toEqual({ total: 17, soft: true })
    expect(g.hands[0].outcome).toBe('win')
  })

  test('a bust loses at once, and the dealer does not draw for it', () => {
    const g = table([10, 6, 6, 10, 9, 5])
    g.hit()
    expect(g.phase).toBe('done')
    expect(g.bankroll).toBe(900)
    expect(g.dealer).toHaveLength(2)
    expect(g.dealer[1].up).toBe(true)
  })

  test('the dealer peeks under a ten: blackjack ends the round before the player plays', () => {
    const g = table([9, 10, 9, 1])
    expect(g.phase).toBe('done')
    expect(g.hands[0].outcome).toBe('lose')
    expect(g.bankroll).toBe(900)
  })

  test('blackjack against the dealer\'s blackjack is a push', () => {
    const g = table([1, 10, 10, 1])
    expect(g.hands[0].outcome).toBe('push')
    expect(g.bankroll).toBe(1000)
  })

  test('insurance pays 2 to 1 when the dealer has blackjack', () => {
    const g = table([9, 1, 9, 10])
    expect(g.phase).toBe('insurance')
    g.insure(true)
    expect(g.phase).toBe('done')
    // Lost 100 on the hand, won 100 on 50 of insurance.
    expect(g.bankroll).toBe(1000)
  })

  test('insurance is lost when the dealer has no blackjack, and play goes on', () => {
    const g = table([10, 1, 9, 7])
    g.insure(true)
    expect(g.phase).toBe('play')
    expect(g.bankroll).toBe(850)
    g.stand()
    // 19 beats 18.
    expect(g.bankroll).toBe(1050)
  })

  test('a double takes one card, sideways, at twice the stake', () => {
    const g = table([6, 10, 5, 7, 10])
    expect(g.canDouble()).toBe(true)
    g.double()
    expect(g.hands[0].cards).toHaveLength(3)
    expect(g.hands[0].cards[2].sideways).toBe(true)
    // 21 against 17.
    expect(g.bankroll).toBe(1200)
  })

  test('a split plays two hands, each with its own stake, dealt their second card in turn', () => {
    // 8, 8 against a 6 (dealer 6 + 10 = 16, draws a 10 and busts).
    const g = table([8, 6, 8, 10, 3, 2, 10])
    g.split()
    expect(g.hands).toHaveLength(2)
    expect(g.hands[0].cards.map((t) => t.card.rank)).toEqual([8, 3])
    expect(g.hands[1].cards).toHaveLength(1)
    g.stand()
    expect(g.active).toBe(1)
    expect(g.hands[1].cards.map((t) => t.card.rank)).toEqual([8, 2])
    g.stand()
    expect(g.phase).toBe('done')
    expect(g.bankroll).toBe(1200)
  })

  test('split aces take one card each, and 21 after a split pays even money', () => {
    const g = table([1, 9, 1, 8, 10, 5])
    g.split()
    expect(g.phase).toBe('done')
    expect(g.hands.map((h) => h.outcome)).toEqual(['win', 'lose'])
    expect(g.bankroll).toBe(1000)
  })

  test('the steps come in the dealer\'s order', () => {
    const g = new Blackjack({ bankroll: 1000, shoe: rigged([10, 10, 9, 7]) })
    g.addChip(25)
    g.deal()
    g.stand()
    expect(kinds(g)).toEqual(['bet', 'card', 'card', 'card', 'card', 'flip', 'settle', 'collect'])
    g.addChip(5)
    expect(kinds(g)).toEqual(['clear', 'bet'])
  })

  test('a chip taken back off the circle goes back to the player, only before the deal', () => {
    const g = new Blackjack({ bankroll: 100, shoe: rigged([10, 10, 9, 7]) })
    g.addChip(25)
    g.addChip(5)
    expect(g.removeChip(25)).toBe(true)
    expect(g.bet).toBe(5)
    expect(g.bankroll).toBe(95)
    expect(g.removeChip(25)).toBe(false)
    g.deal()
    expect(g.removeChip(5)).toBe(false)
    expect(g.bankroll).toBe(95)
  })

  test('the same bet again, or doubled, only with the chips to cover it', () => {
    const g = table([10, 10, 9, 7], 150, 100)
    g.stand()
    expect(g.bankroll).toBe(250)
    expect(g.canRebet(2)).toBe(true)
    g.rebet(2)
    expect(g.bet).toBe(200)
    expect(g.bankroll).toBe(50)
    expect(g.canRebet(4)).toBe(false)
  })

  test('money is never made or lost but by the rules: a thousand seeded rounds of basic strategy', () => {
    const g = new Blackjack({ bankroll: 1e7, rnd: seeded(42) })
    for (let i = 0; i < 1000; i++) {
      g.addChip(100)
      g.deal()
      if (g.phase === 'insurance') g.insure(false)
      let guard = 0
      while (g.phase === 'play' && guard++ < 50) {
        const h = g.hand!
        const m = advise(h.cards.map((t) => t.card), g.dealer[0].card, { double: g.canDouble(), split: g.canSplit() })
        g[m]()
      }
      expect(g.phase).toBe('done')
      g.drain()
    }
    // Basic strategy loses about half a percent: well within ±15% of 100,000 wagered.
    expect(Math.abs(g.bankroll - 1e7)).toBeLessThan(15000)
    expect(Number.isInteger(g.bankroll)).toBe(true)
  })
})

describe('all in, and chips given again', () => {
  test('all in: every chip on the circle, what is on it already counted, however many; not in a round', () => {
    const t = new Table({ shoe: rigged([10, 9, 6, 7, 8, 10]) })
    t.sit(6, 1500)
    t.addChip(6, 100)
    expect(t.allIn(6)).toBe(true)
    expect(t.bet(6)).toBe(1500)
    expect(t.seats[6]!.bankroll).toBe(0)
    expect(t.canAllIn(6)).toBe(false)
    t.sit(2, 1_000_000_700)
    expect(t.allIn(2)).toBe(true)
    expect(t.bet(2)).toBe(1_000_000_700)
    expect(t.seats[2]!.bankroll).toBe(0)
    expect(t.allIn(2)).toBe(false)
    t.deal()
    expect(t.allIn(2)).toBe(false)
  })

  test("chips given again: the seat's bankroll, as its own event (the room counts them out of the tray)", () => {
    const t = new Table({ shoe: rigged([]) })
    t.sit(6, 0)
    t.drain()
    expect(t.refill(6, 1000)).toBe(true)
    expect(t.seats[6]!.bankroll).toBe(1000)
    expect(t.drain().map((e) => e.kind)).toEqual(['refill'])
  })
})

describe('a table of several players', () => {
  /** Seats 6 (first base) and 2 at a rigged table, each betting 100. */
  function two(ranks: Rank[]) {
    const t = new Table({ shoe: rigged(ranks) })
    t.sit(6, 1000)
    t.sit(2, 1000)
    t.addChip(6, 100)
    t.addChip(2, 100)
    t.deal()
    return t
  }
  const ranks = (cards: { card: Card }[]) => cards.map((x) => x.card.rank)

  test('the cards go round from the dealer\'s left, a card each then a second each, the dealer\'s second face down', () => {
    // Seat 6, seat 2, dealer up, seat 6, seat 2, dealer hole.
    const t = two([10, 9, 6, 7, 8, 10])
    expect(ranks(t.seats[6]!.hands[0].cards)).toEqual([10, 7])
    expect(ranks(t.seats[2]!.hands[0].cards)).toEqual([9, 8])
    expect(ranks(t.dealer)).toEqual([6, 10])
    expect(t.dealer[1].up).toBe(false)
    expect(t.turn).toBe(6)
  })

  test('each seat plays in turn; out of turn is refused; then the dealer plays and pays everyone', () => {
    // Seat 6: 10 + 7 = 17; seat 2: 9 + 8 = 17; dealer 6 + 10 = 16, draws 10: bust.
    const t = two([10, 9, 6, 7, 8, 10, 10])
    expect(t.stand(2)).toBe(false)
    expect(t.stand(6)).toBe(true)
    expect(t.turn).toBe(2)
    expect(t.stand(2)).toBe(true)
    expect(t.phase).toBe('done')
    expect(t.seats[6]!.bankroll).toBe(1100)
    expect(t.seats[2]!.bankroll).toBe(1100)
  })

  test('a seat with no bet sits the round out', () => {
    const t = new Table({ shoe: rigged([10, 6, 7, 10]) })
    t.sit(6, 1000)
    t.sit(2, 1000)
    t.addChip(6, 100)
    t.deal()
    expect(t.seats[2]!.hands).toEqual([])
    expect(t.turn).toBe(6)
  })

  test('insurance waits for everyone asked; time running out declines for those still to say', () => {
    // Dealer shows an ace, no blackjack under it.
    const t = two([10, 9, 1, 7, 8, 9])
    expect(t.phase).toBe('insurance')
    expect(t.insure(6, true)).toBe(true)
    expect(t.phase).toBe('insurance')
    expect(t.declineInsurance()).toBe(true)
    expect(t.phase).toBe('play')
    expect(t.seats[6]!.bankroll).toBe(850)
    expect(t.seats[2]!.bankroll).toBe(900)
  })

  test('a seat out of time stands on every hand it has left', () => {
    const t = two([10, 9, 6, 7, 8, 10, 10])
    expect(t.standAll(6)).toBe(true)
    expect(t.turn).toBe(2)
  })

  test('a player gets up with their chips between rounds, not while theirs are in play', () => {
    const t = two([10, 9, 6, 7, 8, 10, 10])
    expect(t.leave(6)).toBe(false)
    t.stand(6)
    t.stand(2)
    expect(t.leave(6)).toBe(true)
    expect(t.seats[6]).toBeNull()
  })

  test('a player moves to an empty seat with their chips and bet, not while theirs are in play, nor to a taken seat', () => {
    const t = new Table({ shoe: rigged([10, 9, 6, 7, 8, 10, 10]) })
    t.sit(6, 1000)
    t.sit(2, 1000)
    t.addChip(6, 100)
    expect(t.move(6, 2)).toBe(false)
    expect(t.move(6, 4)).toBe(true)
    expect(t.seats[6]).toBeNull()
    expect(t.chipsOf(4)).toBe(1000)
    expect(t.bet(4)).toBe(100)
    t.addChip(2, 100)
    t.deal()
    expect(t.move(4, 5)).toBe(false)
  })

  test('players are sent the dealer\'s hole card only once it is face up', () => {
    const t = two([10, 9, 6, 7, 8, 10, 10])
    const shown = hidden(t.snap())
    expect(shown.dealer[1].card.rank).toBe(1)
    expect(shown.dealer[1].card.id).toBe(t.dealer[1].card.id)
    expect(shown.dealer[0].card.rank).toBe(6)
  })

  test('a table kept as data plays on as it would have', () => {
    const t = two([10, 9, 6, 7, 8, 10, 10])
    const again = new Table({}, JSON.parse(JSON.stringify(t.state())))
    t.stand(6)
    again.stand(6)
    t.stand(2)
    again.stand(2)
    expect(again.snap()).toEqual(t.snap())
  })

  test('a shuffled shoe numbers its cards by their place in it', () => {
    const shoe = new Shoe(6, seeded(3))
    expect(shoe.cards.map((x) => x.id)).toEqual(shoe.cards.map((_, i) => i))
  })
})
