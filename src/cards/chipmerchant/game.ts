// The chip merchant's rules. Two to four players buy cards with chips; a card bought gives a chip of its colour for
// good, so the next costs less, and some are worth points. A turn is one of: take chips, keep a card for later (with a
// gold chip), or buy a card. The round in which someone reaches TARGET is played out, and the most points win.
//
// A game is plain data: `play` takes one and a move and answers the next game and what happened, changing nothing.

import { mulberry32 } from '@/shared/random'

import { CARDS, type Five, GOLD, NOBLE_POINTS, NOBLES, type Noble, PORTRAITS, TIERS } from './deck'

export const TARGET = 15
/** The most chips held at the end of a turn, and the most cards kept for later. */
export const HELD_MAX = 10
export const KEPT_MAX = 3
/** Cards of each tier for sale at a time. */
export const ROW = 4
export const PLAYERS = [2, 3, 4] as const
/** Chips of each colour, by how many play; gold ones always the same. */
const CHIPS: Record<number, number> = { 2: 4, 3: 5, 4: 7 }
const GOLD_CHIPS = 5
/** Two of one colour may be taken only from as many as this. */
export const PAIR_MIN = 4

export type Player = {
  /** Chips held: the five colours, then gold. */
  chips: number[]
  /** Cards bought, and cards kept for later (their ids). `hidden`: those of them no one else has seen. */
  cards: number[]
  kept: number[]
  hidden: number[]
  nobles: Noble[]
}

export type Game = {
  players: Player[]
  /** Chips in the bank: the five colours, then gold. */
  bank: number[]
  /** Each tier's pack, face down (its last card on top), and its cards for sale (null: none left to put there). */
  packs: number[][]
  rows: (number | null)[][]
  nobles: Noble[]
  turn: number
  /** Who began: a round ends before their turn. */
  first: number
  /** The player to move holds too many chips, and must give some back. */
  mustGiveBack: boolean
  /** The winner's seat, once the game is over. */
  winner: number | null
  turns: number
}

export type Move =
  | { kind: 'take'; chips: number[] }
  | { kind: 'keep'; card: number }
  /** The top card of a pack kept, unseen by the others. */
  | { kind: 'keepTop'; tier: number }
  | { kind: 'buy'; card: number }
  | { kind: 'giveBack'; chips: number[] }
  /** Only with nothing else to do. */
  | { kind: 'pass' }

/** What happened, for the table to show and say. */
export type Happening =
  | { kind: 'took' | 'gaveBack'; seat: number; chips: number[] }
  | { kind: 'kept'; seat: number; card: number; isHidden: boolean; hasGold: boolean }
  | { kind: 'bought'; seat: number; card: number; paid: number[] }
  | { kind: 'earned'; seat: number; noble: Noble }
  | { kind: 'passed'; seat: number }
  | { kind: 'won'; seat: number }

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function newGame(players: number, seed: number): Game {
  const random = mulberry32(seed)
  const packs = Array.from({ length: TIERS }, (_, tier) => shuffled(CARDS.filter((c) => c.tier === tier).map((c) => c.id), random))
  const rows = packs.map((pack) => Array.from({ length: ROW }, () => pack.pop() ?? null))
  const portraits = shuffled([...Array(PORTRAITS).keys()], random)
  const nobles = shuffled([...NOBLES.keys()], random)
    .slice(0, players + 1)
    .map((id, i) => ({ id, portrait: portraits[i], needs: NOBLES[id], points: NOBLE_POINTS }))
  const first = Math.floor(random() * players)
  return {
    players: Array.from({ length: players }, () => ({ chips: [0, 0, 0, 0, 0, 0], cards: [], kept: [], hidden: [], nobles: [] })),
    bank: [...Array<number>(5).fill(CHIPS[players]), GOLD_CHIPS],
    packs,
    rows,
    nobles,
    turn: first,
    first,
    mustGiveBack: false,
    winner: null,
    turns: 0,
  }
}

/** The cards a player has bought, counted by colour: what each card they buy costs less. */
export function bonuses(p: Player): Five {
  const five: Five = [0, 0, 0, 0, 0]
  for (const id of p.cards) five[CARDS[id].colour]++
  return five
}

export const pointsOf = (p: Player) => sum(p.cards.map((id) => CARDS[id].points)) + sum(p.nobles.map((n) => n.points))
export const heldBy = (p: Player) => sum(p.chips)

/** The chips a player pays for a card, gold making up what is short; null if they cannot. */
export function priceFor(p: Player, card: number): number[] | null {
  const have = bonuses(p)
  const paid = CARDS[card].cost.map((n, i) => Math.min(p.chips[i], Math.max(0, n - have[i])))
  const short = sum(CARDS[card].cost.map((n, i) => Math.max(0, n - have[i]) - paid[i]))
  return short <= p.chips[GOLD] ? [...paid, short] : null
}

const isForSale = (g: Game, card: number) => g.rows.some((row) => row.includes(card))

/** Whether these may be taken from the bank: up to three, each another colour, or two of one from a pile high enough. */
export function canTake(g: Game, chips: readonly number[]) {
  if (!chips.length || chips.length > 3 || chips.some((i) => !(i >= 0 && i < GOLD) || !g.bank[i])) return false
  if (new Set(chips).size === chips.length) return true
  return chips.length === 2 && g.bank[chips[0]] >= PAIR_MIN
}

const canBuy = (g: Game, card: number) => (isForSale(g, card) || g.players[g.turn].kept.includes(card)) && !!priceFor(g.players[g.turn], card)
export const canKeep = (g: Game) => g.players[g.turn].kept.length < KEPT_MAX

/** Whether the player to move has anything to do but pass. */
function hasMove(g: Game) {
  const cards = [...g.rows.flat(), ...g.players[g.turn].kept]
  return g.bank.slice(0, GOLD).some(Boolean) || (canKeep(g) && (g.rows.flat().some((c) => c !== null) || g.packs.some((p) => p.length))) || cards.some((c) => c !== null && canBuy(g, c))
}

export function isLegal(g: Game, m: Move): boolean {
  if (g.winner !== null) return false
  const p = g.players[g.turn]
  if (g.mustGiveBack !== (m.kind === 'giveBack')) return false
  switch (m.kind) {
    case 'take':
      return canTake(g, m.chips)
    case 'keep':
      return canKeep(g) && isForSale(g, m.card)
    case 'keepTop':
      return canKeep(g) && !!g.packs[m.tier]?.length
    case 'buy':
      return canBuy(g, m.card)
    case 'giveBack':
      return sum(m.chips) === heldBy(p) - HELD_MAX && m.chips.length === 6 && m.chips.every((n, i) => Number.isInteger(n) && n >= 0 && n <= p.chips[i])
    case 'pass':
      return !hasMove(g)
  }
}

/** The game after a move by the player whose turn it is, and what happened. Throws on a move not allowed. */
export function play(before: Game, m: Move): { game: Game; happened: Happening[] } {
  if (!isLegal(before, m)) throw new Error(`Not allowed: ${JSON.stringify(m)}`)
  const g: Game = structuredClone(before)
  const seat = g.turn
  const p = g.players[seat]
  const happened: Happening[] = []
  const fill = (card: number) => {
    for (const [tier, row] of g.rows.entries()) {
      const at = row.indexOf(card)
      if (at >= 0) row[at] = g.packs[tier].pop() ?? null
    }
  }
  const keep = (card: number, isHidden: boolean) => {
    const hasGold = g.bank[GOLD] > 0
    if (hasGold) {
      g.bank[GOLD]--
      p.chips[GOLD]++
    }
    p.kept.push(card)
    if (isHidden) p.hidden.push(card)
    happened.push({ kind: 'kept', seat, card, isHidden, hasGold })
  }
  switch (m.kind) {
    case 'take':
      for (const i of m.chips) {
        g.bank[i]--
        p.chips[i]++
      }
      happened.push({ kind: 'took', seat, chips: [...m.chips].sort() })
      break
    case 'keep':
      fill(m.card)
      keep(m.card, false)
      break
    case 'keepTop':
      keep(g.packs[m.tier].pop()!, true)
      break
    case 'buy': {
      const paid = priceFor(p, m.card)!
      paid.forEach((n, i) => {
        p.chips[i] -= n
        g.bank[i] += n
      })
      fill(m.card)
      p.kept = p.kept.filter((c) => c !== m.card)
      p.hidden = p.hidden.filter((c) => c !== m.card)
      p.cards.push(m.card)
      happened.push({ kind: 'bought', seat, card: m.card, paid })
      break
    }
    case 'giveBack':
      m.chips.forEach((n, i) => {
        p.chips[i] -= n
        g.bank[i] += n
      })
      happened.push({ kind: 'gaveBack', seat, chips: m.chips.flatMap((n, i) => Array<number>(n).fill(i)) })
      break
    case 'pass':
      happened.push({ kind: 'passed', seat })
  }
  g.mustGiveBack = heldBy(p) > HELD_MAX
  if (g.mustGiveBack) return { game: g, happened }
  // One noble a turn: the first who will come.
  const have = bonuses(p)
  const noble = g.nobles.find((n) => n.needs.every((x, i) => have[i] >= x))
  if (noble) {
    g.nobles = g.nobles.filter((n) => n !== noble)
    p.nobles.push(noble)
    happened.push({ kind: 'earned', seat, noble })
  }
  g.turns++
  g.turn = (seat + 1) % g.players.length
  if (g.turn === g.first && g.players.some((q) => pointsOf(q) >= TARGET)) {
    // (As many points: the one with fewer cards.)
    g.winner = [...g.players.keys()].sort((a, b) => pointsOf(g.players[b]) - pointsOf(g.players[a]) || g.players[a].cards.length - g.players[b].cards.length)[0]
    happened.push({ kind: 'won', seat: g.winner })
  }
  return { game: g, happened }
}
