import { describe, expect, test } from 'vitest'

import { advise, Blackjack, chipsFor, score, type EventKind } from '../src/cards/blackjack'
import { seeded, Shoe, type Card, type Rank, type Suit } from '../src/cards/deck'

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
