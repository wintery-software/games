// The chip merchant's rules (src/cards/chipmerchant/game.ts), and its robots playing by them.

import { describe, expect, test } from 'vitest'

import { botMove } from '@/cards/chipmerchant/bot'
import { CARDS, GOLD } from '@/cards/chipmerchant/deck'
import { type Game, HELD_MAX, bonuses, canTake, heldBy, isLegal, newGame, play, pointsOf, priceFor, TARGET } from '@/cards/chipmerchant/game'

/** Every chip and every card, wherever they are. */
const count = (g: Game) => ({
  chips: g.bank.map((n, i) => n + g.players.reduce((a, p) => a + p.chips[i], 0)),
  cards: [...g.packs.flat(), ...g.rows.flat().filter((c) => c !== null), ...g.players.flatMap((p) => [...p.cards, ...p.kept])].sort((a, b) => a! - b!),
})

describe('the cards', () => {
  test('as many of each colour in every tier, and each costs something', () => {
    for (const tier of [0, 1, 2]) {
      const of = [0, 1, 2, 3, 4].map((colour) => CARDS.filter((c) => c.tier === tier && c.colour === colour).length)
      expect(new Set(of).size).toBe(1)
    }
    for (const c of CARDS) expect(c.cost.reduce((a, b) => a + b)).toBeGreaterThan(2)
  })
})

describe('the rules', () => {
  test('a table is laid for two, three and four', () => {
    for (const [n, chips] of [[2, 4], [3, 5], [4, 7]]) {
      const g = newGame(n, 1)
      expect(g.bank).toEqual([chips, chips, chips, chips, chips, 5])
      expect(g.nobles.length).toBe(n + 1)
      expect(g.rows.every((r) => r.length === 4 && r.every((c) => c !== null))).toBe(true)
    }
  })

  test('chips are taken three of different colours, or two of one from a high pile', () => {
    const g = newGame(4, 1)
    expect(canTake(g, [0, 1, 2])).toBe(true)
    expect(canTake(g, [0, 0])).toBe(true)
    expect(canTake(g, [0, 0, 1])).toBe(false)
    expect(canTake(g, [GOLD])).toBe(false)
    expect(canTake(g, [])).toBe(false)
    g.bank[0] = 3
    expect(canTake(g, [0, 0])).toBe(false)
    g.bank[1] = 0
    expect(canTake(g, [0, 1, 2])).toBe(false)
  })

  test('a card costs less by the cards bought, and gold makes up what is short', () => {
    const g = newGame(2, 3)
    const card = g.rows[0][0]!
    const p = g.players[g.turn]
    expect(priceFor(p, card)).toBeNull()
    p.chips = [...CARDS[card].cost, 0]
    expect(priceFor(p, card)).toEqual(p.chips)
    const at = CARDS[card].cost.findIndex(Boolean)
    p.chips[at]--
    expect(priceFor(p, card)).toBeNull()
    p.chips[GOLD] = 1
    expect(priceFor(p, card)![GOLD]).toBe(1)
    p.chips[GOLD] = 0
    p.cards.push(CARDS.find((c) => c.colour === at)!.id)
    expect(priceFor(p, card)![GOLD]).toBe(0)
  })

  test('a card kept brings a gold chip, and is replaced; three at the most', () => {
    let g = newGame(2, 5)
    const seat = g.turn
    const card = g.rows[2][1]!
    g = play(g, { kind: 'keep', card }).game
    expect(g.players[seat].kept).toEqual([card])
    expect(g.players[seat].chips[GOLD]).toBe(1)
    expect(g.rows[2][1]).not.toBe(card)
    g.turn = seat
    g = play(g, { kind: 'keepTop', tier: 0 }).game
    expect(g.players[seat].hidden.length).toBe(1)
    g.turn = seat
    g = play(g, { kind: 'keepTop', tier: 1 }).game
    g.turn = seat
    expect(isLegal(g, { kind: 'keepTop', tier: 1 })).toBe(false)
  })

  test('more than ten chips: some go back before the turn passes', () => {
    let g = newGame(4, 7)
    const seat = g.turn
    g.players[seat].chips = [2, 2, 2, 2, 1, 0]
    g = play(g, { kind: 'take', chips: [0, 1, 2] }).game
    expect(g.turn).toBe(seat)
    expect(isLegal(g, { kind: 'take', chips: [3] })).toBe(false)
    expect(isLegal(g, { kind: 'giveBack', chips: [1, 0, 0, 0, 0, 0] })).toBe(false)
    g = play(g, { kind: 'giveBack', chips: [1, 1, 0, 0, 0, 0] }).game
    expect(heldBy(g.players[seat])).toBe(HELD_MAX)
    expect(g.turn).not.toBe(seat)
  })

  test('a noble comes to the first who has the cards, one a turn', () => {
    const g = newGame(4, 9)
    const p = g.players[g.turn]
    for (const c of CARDS) if (bonuses(p)[c.colour] < 5) p.cards.push(c.id)
    const { game, happened } = play(g, { kind: 'take', chips: [0] })
    expect(happened.filter((h) => h.kind === 'earned').length).toBe(1)
    expect(game.nobles.length).toBe(4)
  })
})

describe('the robots', () => {
  test('play whole games by the rules, no chip or card lost, and end with a winner in good time', () => {
    const lengths: number[] = []
    for (let seed = 1; seed <= 60; seed++) {
      let g = newGame(2 + (seed % 3), seed)
      const all = count(g)
      let moves = 0
      while (g.winner === null) {
        g = play(g, botMove(g)).game
        expect(count(g)).toEqual(all)
        if (++moves > 600) throw new Error(`No end to game ${seed}`)
      }
      const points = g.players.map(pointsOf)
      expect(points[g.winner]).toBe(Math.max(...points))
      expect(points[g.winner]).toBeGreaterThanOrEqual(TARGET)
      expect(g.turn).toBe(g.first)
      lengths.push(g.turns / g.players.length)
    }
    const mean = lengths.reduce((a, b) => a + b) / lengths.length
    console.log(`rounds: ${mean.toFixed(1)} (${Math.min(...lengths)} to ${Math.max(...lengths)})`)
    expect(mean).toBeLessThan(45)
  })
})
