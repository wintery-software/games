// A robot at the chip merchant's table. It weighs every card it could come to buy by what the card is worth to it
// (points, a chip for good, a step towards a noble) against the turns it would take to pay for it, then buys, or takes
// the chips that bring the best of them nearest. It sees only what a player in its seat sees.

import { CARDS, GOLD } from './deck'
import { type Game, HELD_MAX, type Move, TARGET, bonuses, canKeep, canTake, heldBy, isLegal, pointsOf, priceFor } from './game'

/** How it weighs things up, found by playing robots against one another (points, but for the last two). */
export const WEIGHTS = {
  /** What a chip for good is worth: much as the game begins, little as it ends. */
  engine: 2.1,
  /** What a card's step towards a noble is worth when it is the last; less the more are missing. */
  noble: 3.3,
  /** What keeping a card costs, and each one kept already. */
  keep: 0.35,
  /** How much a card's worth falls with each turn it is away. */
  wait: 0.7,
  /** How much of what is in prospect counts, if nothing is bought now. */
  later: 0.8,
}
type Weights = typeof WEIGHTS

type Chips = readonly number[]

/** The chips missing for a card (by colour), gold not counted. */
function missing(g: Game, seat: number, card: number, chips: Chips) {
  const have = bonuses(g.players[seat])
  return CARDS[card].cost.map((n, i) => Math.max(0, n - have[i] - chips[i]))
}

/** How many turns of taking chips a card is away: three colours a turn at the best, and a pair of one. */
function turnsAway(short: number[], gold: number) {
  const left = [...short].sort((a, b) => b - a)
  for (let i = 0; i < gold; i++) {
    left.sort((a, b) => b - a)
    if (left[0] > 0) left[0]--
  }
  const total = left.reduce((a, b) => a + b, 0)
  return Math.max(Math.ceil(total / 3), Math.ceil(Math.max(...left) / 1.5))
}

function worth(g: Game, seat: number, card: number, w: Weights) {
  const p = g.players[seat]
  const have = bonuses(p)
  const { colour, points } = CARDS[card]
  const progress = pointsOf(p) / TARGET
  let value = points * (1 + progress) + w.engine * (1 - progress) / (1 + have[colour] * 0.25)
  // A colour wanted by the cards now for sale.
  for (const c of g.rows.flat()) if (c !== null && CARDS[c].cost[colour] > have[colour]) value += 0.06 * (1 + CARDS[c].points)
  for (const n of g.nobles) if (n.needs[colour] > have[colour]) value += w.noble / n.needs.reduce((a, x, i) => a + Math.max(0, x - have[i]), 0)
  if (pointsOf(p) + points >= TARGET) value += 20
  return value
}

const inSight = (g: Game, seat: number) => [...g.rows.flat().filter((c) => c !== null), ...g.players[seat].kept]

/** How good it is to hold `chips`: the best of the cards in sight, the nearest first. */
function prospect(g: Game, seat: number, chips: Chips, worths: Map<number, number>, w: Weights) {
  const scores = [...worths].map(([card, value]) => value * w.wait ** turnsAway(missing(g, seat, card, chips), chips[GOLD])).sort((a, b) => b - a)
  return (scores[0] ?? 0) + 0.45 * (scores[1] ?? 0) + 0.2 * (scores[2] ?? 0)
}

/** Every way to take chips. */
function takes(g: Game): number[][] {
  const some = [0, 1, 2, 3, 4].filter((i) => g.bank[i])
  const all: number[][] = some.map((i) => [i, i])
  for (const a of some) {
    all.push([a])
    for (const b of some) if (b > a) {
      all.push([a, b])
      for (const c of some) if (c > b) all.push([a, b, c])
    }
  }
  return all.filter((chips) => canTake(g, chips))
}

/** The chips to give back of `chips`: one at a time, each the one missed least. */
function spare(g: Game, seat: number, chips: Chips, worths: Map<number, number>, w: Weights) {
  const left = [...chips]
  const back = [0, 0, 0, 0, 0, 0]
  while (left.reduce((a, b) => a + b, 0) > HELD_MAX) {
    let best = -1
    let most = -Infinity
    for (let i = 0; i < 6; i++) {
      if (!left[i]) continue
      left[i]--
      const score = prospect(g, seat, left, worths, w) + left[i] * 0.001 - (i === GOLD ? 1 : 0)
      left[i]++
      if (score > most) [best, most] = [i, score]
    }
    left[best]--
    back[best]++
  }
  return { left, back }
}

/** The move a robot makes in the seat whose turn it is. */
export function botMove(g: Game, w: Weights = WEIGHTS): Move {
  const seat = g.turn
  const p = g.players[seat]
  const worths = new Map(inSight(g, seat).map((card) => [card, worth(g, seat, card, w)]))
  if (g.mustGiveBack) return { kind: 'giveBack', chips: spare(g, seat, p.chips, worths, w).back }

  let best: Move = { kind: 'pass' }
  let most = -Infinity
  const weigh = (move: Move, score: number) => {
    if (score > most && isLegal(g, move)) [best, most] = [move, score]
  }
  for (const [card, value] of worths) {
    const paid = priceFor(p, card)
    if (!paid) continue
    // Bought now it is worth all it is, and what is left still counts towards the next.
    const rest = new Map([...worths].filter(([c]) => c !== card))
    weigh({ kind: 'buy', card }, value + prospect(g, seat, p.chips.map((n, i) => n - paid[i]), rest, w) - paid[GOLD] * 0.15)
  }
  const held = heldBy(p)
  for (const chips of takes(g)) {
    const after = [...p.chips]
    for (const i of chips) after[i]++
    const { left } = held + chips.length > HELD_MAX ? spare(g, seat, after, worths, w) : { left: after }
    weigh({ kind: 'take', chips }, w.later * prospect(g, seat, left, worths, w) + 0.04 * (left.reduce((a, b) => a + b, 0) - held))
  }
  if (canKeep(g)) {
    for (const card of g.rows.flat()) {
      if (card === null) continue
      const after = [...p.chips]
      if (g.bank[GOLD] && held < HELD_MAX) after[GOLD]++
      // Worth it for a good card, the more so if the next player could buy it.
      const next = g.players[(seat + 1) % g.players.length]
      const isWanted = !!priceFor(next, card) && CARDS[card].points >= 2
      weigh({ kind: 'keep', card }, w.later * prospect(g, seat, after, worths, w) - w.keep - w.keep * p.kept.length + (isWanted ? 0.4 : 0))
    }
  }
  return best
}
