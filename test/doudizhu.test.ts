import { describe, expect, test } from 'vitest'

import { botMove, bidFor, largestPlay, options, playBot } from '../src/cards/doudizhu/bot'
import { type Card, type Rank } from '../src/cards/deck'
import { seeded } from '../src/shared/random'
import { beats, canPlay, hidden, newDeck, readAs, readings, Table, value, valueName, type Combo, type EventKind } from '../src/cards/doudizhu/game'

/** Cards by their names: 3–10, J, Q, K, A, 2, and the jokers as w (小王) and W (大王). */
function hand(names: string, from = 0): Card[] {
  const rank: Record<string, Rank> = { J: 11, Q: 12, K: 13, A: 1, w: 14, W: 15 }
  return names
    .split(' ')
    .filter(Boolean)
    .map((n, i) => {
      const r = (rank[n] ?? Number(n)) as Rank
      return { rank: r, suit: r === 15 ? 'h' : (['s', 'h', 'c', 'd'] as const)[i % 4], id: from + i }
    })
}

const read = (names: string) => readAs(hand(names))

describe('the plays', () => {
  test('the order: 3 lowest, then up to K, A, 2, the black joker and the red', () => {
    expect(hand('3 K A 2 w W').map(value)).toEqual([3, 13, 14, 15, 16, 17])
  })

  test('every kind is read', () => {
    const cases: [string, Partial<Combo>][] = [
      ['5', { kind: 'single', top: 5 }],
      ['9 9', { kind: 'pair', top: 9 }],
      ['Q Q Q', { kind: 'trio', top: 12 }],
      ['Q Q Q 4', { kind: 'trio1', top: 12 }],
      ['Q Q Q 4 4', { kind: 'trio2', top: 12 }],
      ['3 4 5 6 7', { kind: 'straight', top: 7, len: 5 }],
      ['10 J Q K A', { kind: 'straight', top: 14, len: 5 }],
      ['5 5 6 6 7 7', { kind: 'pairs', top: 7, len: 3 }],
      ['8 8 8 9 9 9', { kind: 'plane', top: 9, len: 2 }],
      ['8 8 8 9 9 9 3 K', { kind: 'plane1', top: 9, len: 2 }],
      ['8 8 8 9 9 9 3 3 K K', { kind: 'plane2', top: 9, len: 2 }],
      ['7 7 7 7 3 K', { kind: 'four2', top: 7 }],
      ['7 7 7 7 3 3 K K', { kind: 'four22', top: 7 }],
      ['2 2 2 2', { kind: 'bomb', top: 15 }],
      ['w W', { kind: 'rocket' }],
    ]
    for (const [names, want] of cases) expect(read(names), names).toMatchObject(want)
  })

  test('what is not a play', () => {
    for (const names of ['3 4', '3 4 5 6', 'J Q K A 2', '3 3 4 4', '5 5 5 6 6 6 7', '7 7 7 7 w W', 'Q Q Q 4 5', '']) expect(read(names), names).toBeNull()
  })

  test('a play that reads two ways answers the play it is over', () => {
    const cards = hand('5 5 5 5 6 6 6 6')
    // Trios of 5 and 6 with a 5 and a 6 left over as wings, or four 5s with two pairs of 6s.
    const kinds = readings(cards).map((c) => c.kind)
    expect(kinds).toContain('plane1')
    expect(kinds).toContain('four22')
    expect(readAs(cards, read('3 3 3 3 4 4 8 8'))!.kind).toBe('four22')
  })

  test('what beats what', () => {
    expect(beats(read('6')!, read('5')!)).toBe(true)
    expect(beats(read('5')!, read('6')!)).toBe(false)
    expect(beats(read('2')!, read('A')!)).toBe(true)
    expect(beats(read('W')!, read('w')!)).toBe(true)
    // Of the same kind and length only.
    expect(beats(read('4 5 6 7 8 9')!, read('3 4 5 6 7')!)).toBe(false)
    expect(beats(read('4 5 6 7 8')!, read('3 4 5 6 7')!)).toBe(true)
    // A bomb beats anything but a higher bomb and the rocket.
    expect(beats(read('3 3 3 3')!, read('10 J Q K A')!)).toBe(true)
    expect(beats(read('3 3 3 3')!, read('4 4 4 4')!)).toBe(false)
    expect(beats(read('w W')!, read('2 2 2 2')!)).toBe(true)
    expect(beats(read('2 2 2 2')!, read('w W')!)).toBe(false)
    expect(canPlay(hand('9 9'), read('8 8'))).toBe(true)
    expect(canPlay(hand('9 9'), null)).toBe(true)
  })
})

/** A table whose decks are these cards first (each seat dealt one in turn), then the rest of a deck. */
function rigged(seats: [string, string, string], bottom: string) {
  return () => {
    const deck = newDeck(seeded(4))
    const want = [hand(seats[0]), hand(seats[1]), hand(seats[2])]
    const picked: Card[] = []
    const take = (c: Card) => {
      const i = deck.findIndex((d) => d.rank === c.rank && (c.rank >= 14 || d.suit === c.suit) && !picked.includes(d))
      const found = i >= 0 ? deck[i] : deck.find((d) => d.rank === c.rank && !picked.includes(d))!
      picked.push(found)
      return found
    }
    const order: Card[] = []
    const hands = want.map((h) => h.map(take))
    const bot = hand(bottom).map(take)
    const rest = deck.filter((d) => !picked.includes(d))
    for (let i = 0; i < 17; i++) for (let s = 0; s < 3; s++) order.push(hands[s][i] ?? rest.shift()!)
    order.push(...bot)
    while (order.length < 54) order.push(rest.shift()!)
    order.forEach((c, i) => (c.id = i))
    return order
  }
}

const kinds = (t: Table) => t.drain().map((e) => e.kind) as EventKind[]

describe('a deal', () => {
  test('17 cards each and three in the middle, every card once', () => {
    const t = new Table({ rnd: seeded(2) })
    expect(t.deal()).toBe(true)
    expect(t.hands.map((h) => h.length)).toEqual([17, 17, 17])
    expect(t.bottom).toHaveLength(3)
    const ids = [...t.hands.flat(), ...t.bottom].map((c) => c.id).sort((a, b) => a - b)
    expect(ids).toEqual(Array.from({ length: 54 }, (_, i) => i))
    expect(t.phase).toBe('bid')
    expect(kinds(t)).toEqual(['deal'])
  })

  test('the bidding: each once, higher each time; the highest is the landlord and takes the three', () => {
    const t = new Table({ rnd: seeded(2) })
    t.deal()
    const a = t.turn
    const b = (a + 1) % 3
    const c = (a + 2) % 3
    expect(t.bid(b, 1)).toBe(false)
    expect(t.bid(a, 1)).toBe(true)
    expect(t.bid(b, 1)).toBe(false)
    expect(t.bid(b, 0)).toBe(true)
    expect(t.bid(c, 2)).toBe(true)
    expect(t.landlord).toBe(c)
    expect(t.hands[c]).toHaveLength(20)
    expect(t.times).toBe(2)
    expect(t.phase).toBe('play')
    expect(t.turn).toBe(c)
    expect(kinds(t)).toEqual(['deal', 'bid', 'bid', 'bid', 'reveal', 'take'])
    expect(t.snap().shown).toHaveLength(3)
  })

  test('every step shows whose turn it is after it', () => {
    for (let g = 0; g < 20; g++) {
      const t = new Table({ rnd: seeded(300 + g) })
      t.deal()
      t.drain()
      while (t.phase !== 'done') {
        playBot(t, t.turn)
        const steps = t.drain()
        expect(steps[steps.length - 1].snap.turn).toBe(t.turn)
      }
    }
  })

  test('a 3 ends the bidding; nobody bidding deals again', () => {
    const t = new Table({ rnd: seeded(3) })
    t.deal()
    const first = t.turn
    expect(t.bid(first, 3)).toBe(true)
    expect(t.landlord).toBe(first)
    const u = new Table({ rnd: seeded(3) })
    u.deal()
    const f = u.turn
    for (let i = 0; i < 3; i++) u.bid((f + i) % 3, 0)
    expect(kinds(u)).toEqual(['deal', 'bid', 'bid', 'bid', 'redeal', 'deal'])
    expect(u.phase).toBe('bid')
    expect(u.turn).toBe((f + 1) % 3)
  })

  test('play: beat the last play or pass; two passes and the last to play leads again', () => {
    const t = new Table({ deck: rigged(['3 4 5 9', '6 7 8 10', 'J Q K 2'], 'A A A'), rnd: () => 0 })
    t.deal()
    expect(t.turn).toBe(0)
    t.bid(0, 3)
    expect(t.landlord).toBe(0)
    const id = (s: number, rank: Rank) => t.hands[s].find((c) => c.rank === rank)!.id
    expect(t.canPass(0)).toBe(false)
    expect(t.play(0, [id(0, 5)])).toBe(true)
    expect(t.play(1, [id(1, 4 as Rank)])).toBe(false)
    expect(t.play(1, [id(1, 8)])).toBe(true)
    expect(t.pass(2)).toBe(true)
    expect(t.pass(0)).toBe(true)
    // Round to seat 1, who played last: a new lead.
    expect(t.turn).toBe(1)
    expect(t.lead).toBe(-1)
    expect(t.canPass(1)).toBe(false)
    expect(t.play(1, [id(1, 6)])).toBe(true)
    // The 5 and the 8 went to the pile as their seats moved again.
    expect(t.pile.map((c) => c.rank).sort()).toEqual([5, 8])
  })

  test('a bomb doubles; a spring doubles; the farmers pay the landlord', () => {
    // The landlord holds a bomb and goes out without the farmers playing a card.
    const t = new Table({ deck: rigged(['3 3 3 3 4 4 4 4 5 5 5 6 6 6 7 7 7', '8', '9'], '10 10 10'), rnd: () => 0 })
    t.chips = [1000, 1000, 1000]
    // 底分 thrown: 25 and 5.
    t.throwChip(25)
    t.throwChip(5)
    const BASE = 30
    t.deal()
    t.bid(0, 1)
    t.bid(1, 0)
    t.bid(2, 0)
    expect(t.landlord).toBe(0)
    const picked: number[] = []
    const ids = (ranks: number[]) =>
      ranks.map((r) => {
        const id = t.hands[0].find((c) => c.rank === r && !picked.includes(c.id))!.id
        picked.push(id)
        return id
      })
    expect(t.play(0, ids([3, 3, 3, 3]))).toBe(true)
    expect(t.times).toBe(2)
    t.pass(1)
    t.pass(2)
    expect(t.play(0, ids([5, 5, 5, 6, 6, 6, 7, 7, 7, 10, 10, 10]))).toBe(true)
    t.pass(1)
    t.pass(2)
    expect(t.play(0, ids([4, 4, 4, 4]))).toBe(true)
    expect(t.phase).toBe('done')
    // 1 × bomb × bomb × spring.
    expect(t.result).toMatchObject({ landlordWins: true, times: 8, spring: 'spring' })
    expect(t.result!.deltas).toEqual([160, -80, -80].map((x) => (x / 80) * 8 * BASE))
    expect(t.chips).toEqual([1000 + 16 * BASE, 1000 - 8 * BASE, 1000 - 8 * BASE])
  })

  test('nobody loses more than they have; a robot has no end of chips', () => {
    const t = new Table({ rnd: seeded(9) })
    t.chips = [5, null, 30]
    t.throwChip(10)
    t.deal()
    t.bid(t.turn, 3)
    for (let guard = 0; t.phase === 'play' && guard < 500; guard++) playBot(t, t.turn)
    expect(t.phase).toBe('done')
    const d = t.result!.deltas
    expect(t.chips[0]).toBeGreaterThanOrEqual(0)
    expect(t.chips[2]).toBeGreaterThanOrEqual(0)
    expect(t.chips[1]).toBeNull()
    expect(d[0] + d[1] + d[2]).toBe(0)
  })

  test('底分 is the chips thrown, between deals only; a bid of x is x times it', () => {
    // The landlord bids 3 and wins with no bomb and no spring: each farmer pays 3 × 底分.
    const t = new Table({ deck: rigged(['3 3 3 3 4 4 4 4 5 5 5 6 6 6 7 7 7', '8', '9'], '10 10 10'), rnd: () => 0 })
    t.chips = [1000, 1000, 1000]
    expect(t.base).toBe(0)
    expect(t.throwChip(100)).toBe(true)
    expect(t.throwChip(5)).toBe(true)
    expect(t.throwChip(0)).toBe(false)
    expect(t.throwChip(2.5)).toBe(false)
    expect(t.drain().map((e) => [e.kind, e.snap.base, e.snap.pot])).toEqual([
      ['bet', 100, [100]],
      ['bet', 105, [100, 5]],
    ])
    // The last thrown taken back off the top; all taken back.
    expect(t.takeChip()).toBe(true)
    expect(t.pot).toEqual([100])
    expect(t.clearPot()).toBe(true)
    expect(t.takeChip()).toBe(false)
    expect(t.base).toBe(0)
    // Made to fit the fewest chips at the table: the last thrown off the top till it does.
    for (const c of [100, 25, 5, 5]) t.throwChip(c)
    expect(t.fitPot(130)).toBe(true)
    expect(t.pot).toEqual([100, 25, 5])
    expect(t.fitPot(130)).toBe(false)
    t.clearPot()
    t.throwChip(10)
    t.deal()
    // Never changed under a deal on.
    expect(t.throwChip(5)).toBe(false)
    expect(t.takeChip()).toBe(false)
    expect(t.fitPot(1)).toBe(false)
    t.bid(0, 3)
    expect(t.times).toBe(3)
    for (let guard = 0; t.phase === 'play' && guard < 500; guard++) playBot(t, t.turn)
    const { landlordWins, times, deltas } = t.result!
    expect(deltas[0]).toBe((landlordWins ? 2 : -2) * 10 * Math.min(times, 64))
    expect(deltas.reduce((a, b) => a + b, 0)).toBe(0)
    // Kept for the next deal.
    expect(t.base).toBe(10)
  })

  test('a player sees their own hand, the backs of the others, and every hand at the end', () => {
    const t = new Table({ rnd: seeded(5) })
    t.deal()
    const v = hidden(t.snap(), 1)
    expect(v.hands[1].every((c) => c.up)).toBe(true)
    expect(v.hands[0].every((c) => !c.up && c.card.rank === 1)).toBe(true)
    expect(v.bottom.every((c) => !c.up && c.card.rank === 1)).toBe(true)
    // The others' cards in an order that tells nothing.
    expect(v.hands[0].map((c) => c.card.id)).toEqual([...v.hands[0].map((c) => c.card.id)].sort((a, b) => a - b))
  })

  test('a table kept and made again goes on as it was', () => {
    const t = new Table({ rnd: seeded(6) })
    t.deal()
    t.bid(t.turn, 2)
    const u = new Table({ rnd: seeded(7) }, JSON.parse(JSON.stringify(t.state())))
    expect(u.snap()).toEqual(t.snap())
    expect(playBot(u, u.turn)).toBe(true)
  })
})

describe('the robots', () => {
  test('bid on strong hands, not on weak ones', () => {
    expect(bidFor(hand('w W 2 2 2 2 A A 3 4 5 6 7 8 9 10 J'), 0)).toBe(3)
    expect(bidFor(hand('3 4 5 6 7 8 9 10 J 3 4 5 6 8 9 10 J'), 0)).toBe(0)
    expect(bidFor(hand('w W 2 2 2 2 A A 3 4 5 6 7 8 9 10 J'), 3)).toBe(0)
  })

  test('the hints over a play: every one beats it, a bomb not broken before the rest, bombs last', () => {
    const h = hand('3 3 5 5 9 9 K K 7 7 7 7 w W')
    const opts = options(h, read('4 4'))
    for (const o of opts) expect(canPlay(o, read('4 4'))).toBe(true)
    expect(opts.map((o) => readAs(o)!.top)).toEqual([5, 9, 13, 7, 7, 17])
    expect(opts.map((o) => readAs(o)!.kind)).toEqual(['pair', 'pair', 'pair', 'pair', 'bomb', 'rocket'])
  })

  const hints = (names: string, against: string | null) =>
    options(hand(names), against ? read(against) : null).map((o) => o.map((c) => valueName(value(c))).join(' '))
  test('the hints: a lone card before one out of a pair', () => {
    expect(hints('6 6 9', '5')).toEqual(['9', '6'])
  })
  test('the hints: a pair before one out of a trio, a trio before one out of a bomb', () => {
    expect(hints('8 8 8 J J', '6 6')).toEqual(['J J', '8 8'])
    expect(hints('7 7 7 7 Q Q Q', '5 5 5')).toEqual(['Q Q Q', '7 7 7', '7 7 7 7'])
  })
  test('the hints: a 2 or a joker after the plainer cards, the rocket kept whole', () => {
    expect(hints('2 9 9 w W', '8')).toEqual(['9', '2', '小王', '大王', '小王 大王'])
  })
  test('the hints: a card out of a run of five after a lone one', () => {
    expect(hints('3 4 5 6 7 J', '3')).toEqual(['J', '4', '5', '6', '7'])
  })

  test('a partner’s play is left alone', () => {
    const t = new Table({ deck: rigged(['3 4 5', '6 7 8', '9 10 J'], 'A A A'), rnd: () => 0 })
    t.deal()
    t.bid(0, 3)
    t.play(0, [t.hands[0].find((c) => c.rank === 3)!.id])
    t.play(1, [t.hands[1].find((c) => c.rank === 6)!.id])
    expect(botMove(t, 2)).toEqual({ pass: true })
  })

  test('play whole games: every move allowed, every game over, the chips adding up', () => {
    for (let g = 0; g < 300; g++) {
      const t = new Table({ rnd: seeded(100 + g) })
      t.chips = [1000, 1000, 1000]
      t.throwChip(10)
      t.deal()
      let moves = 0
      while (t.phase !== 'done') {
        expect(playBot(t, t.turn), `game ${g}, move ${moves}`).toBe(true)
        expect(++moves).toBeLessThan(400)
      }
      expect(t.chips.reduce((a, b) => a! + b!, 0)).toBe(3000)
      expect(t.hands.some((h) => h.length === 0)).toBe(true)
    }
  })
})

describe('largestPlay: of the cards a finger swept, the largest play', () => {
  const pick = (names: string, against: Combo | null = null) =>
    largestPlay(hand(names), against)
      ?.map((c) => valueName(value(c)))
      .join(' ') ?? null
  test('the longest straight, one card of each value', () => {
    expect(pick('K Q Q J J 10 10 9 9 8 7 7 6 5')).toBe('5 6 7 8 9 10 J Q K')
  })
  test('a chain of pairs over the straight it holds', () => {
    expect(pick('5 5 6 6 7 7 8')).toBe('5 5 6 6 7 7')
  })
  test('a plane with its wings', () => {
    expect(pick('3 3 3 4 4 4 9 J')).toBe('3 3 3 4 4 4 9 J')
  })
  test('a bomb over a trio with one', () => {
    expect(pick('9 9 9 9 K')).toBe('9 9 9 9')
  })
  test('at a tie of size, the higher', () => {
    expect(pick('5 5 8 8')).toBe('8 8')
  })
  test('following: a play of its kind that beats it, before a bomb', () => {
    expect(pick('4 4 4 4 9 9 6 6', read('5 5'))).toBe('9 9')
    expect(pick('4 4 4 4 3 3', read('5 5'))).toBe('4 4 4 4')
  })
  test('nothing that may be played: none', () => {
    expect(pick('3 3 4 4', read('K K'))).toBe(null)
  })
})
