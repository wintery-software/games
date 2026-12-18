// The robots at a gan deng yan table (a seat nobody sits at, or a player who has gone or run out of time), and
// what a hand may play: every play it has that may be made now (options), and a plain player's choice among them
// (botMove) and among its skill cards (botCast). It casts what rids it of a card and does it some good, leads
// the play that rids it of the most cards, beats a play as cheaply as it can, and keeps its jokers and bombs
// for when someone is nearly out.

import type { Card } from '../deck'
import { isSkill, isWild, readAs, value, type Combo, type Kind, type Piece, type Rule, type Skill, type Table } from './game'
import { isRule } from './ability'

/** A hand's playing cards: the natural ones by value (index: value, 3 to 15), and its jokers. */
type Held = { by: Card[][]; wild: Card[] }

function held(hand: readonly Piece[]): Held {
  const by: Card[][] = Array.from({ length: 16 }, () => [])
  const wild: Card[] = []
  for (const c of hand) {
    if (isSkill(c)) continue
    if (isWild(c)) wild.push(c)
    else by[value(c)].push(c)
  }
  return { by, wild }
}

/**
 * The cards of a play of this kind, top and size out of the hand: its natural cards, and jokers (`wilds` at the
 * most) where it has none. Null: it has not got them.
 */
function make(h: Held, kind: Kind, top: number, size: number, wilds: number): Card[] | null {
  const out: Card[] = []
  let used = 0
  let natural = 0
  const need = (v: number, k: number) => {
    const have = h.by[v].slice(0, k)
    natural += have.length
    out.push(...have)
    for (let i = have.length; i < k; i++) {
      if (used >= wilds) return false
      out.push(h.wild[used++])
    }
    return true
  }
  if (kind === 'single' || kind === 'pair' || kind === 'bomb') return need(top, size) && natural ? out : null
  const each = kind === 'pairs' ? 2 : 1
  const len = size / each
  if (top > 14 || top - len + 1 < 3) return null
  for (let v = top; v > top - len; v--) if (!need(v, each)) return null
  return natural ? out : null
}

/**
 * Every play these cards hold that may be made over `against` (null: a lead) under these rules, the ones a plain
 * player would think of first first: beating a play, its own kind before the bombs, each without jokers before
 * with; leading, the plays of the most cards first.
 */
export function playsOf(hand: readonly Piece[], against: Combo | null, rule: Rule = {}): Card[][] {
  const h = held(hand)
  const out: Card[][] = []
  const seen = new Set<string>()
  const add = (cards: Card[] | null) => {
    if (!cards || !readAs(cards, against, rule)) return
    const key = cards
      .map((c) => c.id)
      .sort((a, b) => a - b)
      .join()
    if (seen.has(key)) return
    seen.add(key)
    out.push(cards)
  }
  const both = (kind: Kind, top: number, size: number) => {
    add(make(h, kind, top, size, 0))
    for (let w = 1; w <= h.wild.length; w++) add(make(h, kind, top, size, w))
  }
  const bombs = () => {
    for (let size = 3; size <= 12; size++) for (let v = 3; v <= 15; v++) both('bomb', v, size)
  }
  if (against) {
    if (against.kind !== 'bomb') for (let top = against.top + 1; top <= 15; top++) both(against.kind, top, against.size)
    bombs()
    return out
  }
  for (const [kind, each] of [['straight', 1], ['pairs', 2]] as const) {
    for (let len = 12; len >= (kind === 'straight' ? 3 : 2); len--) for (let top = len + 2; top <= 14; top++) both(kind, top, len * each)
  }
  for (let v = 3; v <= 15; v++) both('pair', v, 2)
  for (let v = 3; v <= 15; v++) both('single', v, 1)
  bombs()
  return out
}

/** Every play seat s may make now (see playsOf). */
export function options(table: Table, s: number): Card[][] {
  if (table.phase !== 'play' || table.turn !== s) return []
  return playsOf(table.hands[s], table.against, table.rule)
}

const wildsIn = (cards: readonly Card[]) => cards.filter(isWild).length

/** How many cards another's hand holds, all a player may know of it (not how many are playing cards). */
const heldBy = (table: Table, t: number) => table.hands[t].length

/** The fewest cards any other player holds. */
function fewestOthers(table: Table, s: number) {
  let n = Infinity
  for (let t = 0; t < table.size; t++) if (t !== s) n = Math.min(n, heldBy(table, t))
  return n
}

/** A plain player's play for seat s now (null: a pass). */
export function botMove(table: Table, s: number): Card[] | null {
  const all = options(table, s)
  if (!all.length) return null
  const hand = table.hands[s].filter((c) => !isSkill(c))
  const against = table.against
  const read = (cards: Card[]) => readAs(cards, against, table.rule) as Combo
  // Out with it, if it is every playing card left.
  const out = all.find((cards) => cards.length === hand.length)
  if (out) return out
  const pressed = fewestOthers(table, s) <= 2
  const left = (cards: Card[]) => hand.length - cards.length
  if (against) {
    // As cheaply as it can: its own kind without jokers, the lowest; with jokers or a bomb only when pressed, or nearly out itself.
    const plain = all.filter((cards) => read(cards).kind !== 'bomb' || against.kind === 'bomb')
    const cheap = plain.filter((cards) => !wildsIn(cards) && read(cards).kind !== 'bomb').sort((a, b) => read(a).top - read(b).top)[0]
    if (cheap) return cheap
    const dear = all.filter((cards) => pressed || left(cards) <= 2).sort((a, b) => Number(read(a).kind === 'bomb') - Number(read(b).kind === 'bomb') || wildsIn(a) - wildsIn(b) || a.length - b.length || read(a).top - read(b).top)[0]
    return dear ?? null
  }
  // Leading: the most cards gone, the lowest of them, the jokers and the bombs kept while there is anything else.
  const score = (cards: Card[]) => {
    const c = read(cards)
    return cards.length * 10 - wildsIn(cards) * 12 - (c.kind === 'bomb' && !pressed ? 25 : 0) - c.top / 2
  }
  return [...all].sort((a, b) => score(b) - score(a))[0]
}

/**
 * How much good casting this skill card now would do seat s (0 or less: none), from what it does (ability.ts)
 * and how things stand: a minion or a trap is good to have down, the dearer the better; a spell by its verb.
 */
function castWorth(table: Table, s: number, card: Skill) {
  const a = table.card(card.skill)
  if (a.kind !== 'spell') return 40 + 5 * a.cost
  const hand = table.hands[s]
  const left = table.cardsLeft(s)
  const seats = table.targets(s, a.who)
  const foes = seats.filter((t) => t !== s)
  const isSelf = seats.includes(s)
  /** One it reaches is nearly out. */
  const pressing = foes.some((t) => heldBy(table, t) <= 2) ? 20 : 0
  const count = (of: (t: number) => number, among: readonly number[]) => among.reduce((n, t) => n + of(t), 0)
  const minions = count((t) => table.boards[t].length, foes) - (isSelf ? table.boards[s].length : 0)
  /** It lets a play through, under rules this way, that would not have gone. */
  const opens = (r: Rule) => !!table.against && !playsOf(hand, table.against, table.rule).length && playsOf(hand, table.against, { ...table.rule, ...r }).length > 0
  if (isRule(a.verb) && table.inForce.some((e) => e.skill === card.skill)) return 0
  switch (a.verb) {
    case 'draw':
      return isSelf ? 20 * (foes.length - 1) : foes.length ? 45 + 5 * a.n * foes.length + pressing : 0
    case 'give':
      return foes.length ? 58 + pressing : 0
    case 'skip':
      // (Worth more the more players it stops.)
      return foes.length ? 40 + 12 * foes.length + pressing : 0
    case 'discardLowest':
      // (Throwing away its last playing cards wins.)
      return isSelf ? (left <= a.n ? 100 : 80) : 0
    case 'damage':
      return minions > 0 ? 40 : 0
    case 'destroy':
      return minions >= 2 ? 60 : 0
    case 'removeTraps':
      return count((t) => table.secrets[t].length, foes) ? 40 : 0
    case 'swapHands':
      // (Only for a hand smaller by at least two.)
      return foes.some((t) => left - heldBy(table, t) >= 2) ? 90 : 0
    case 'passHands':
      // (Its hand comes from the player before.)
      return left - heldBy(table, table.prev(s)) >= 2 ? 65 : 0
    case 'noDraw':
      return isSelf ? 30 : 0
    case 'reverse':
      return table.size === 2 ? 52 : 30 + (heldBy(table, table.next(s)) <= 2 ? 20 : 0)
    case 'leeway':
      return opens({ isLoose: true }) ? 70 : 0
    case 'invertOrder':
    case 'allRules':
      return opens({ isInverted: true }) ? 70 : 0
    case 'swapParity':
    case 'swapCount':
      return 15
    case 'winnerDraws':
      // (Leading, it is likelier to win the trick.)
      return table.against ? 0 : 35
    default:
      return 0
  }
}

/** The skill card a plain player in seat s would cast now (null: none): the best its energy allows. */
export function botCast(table: Table, s: number): Skill | null {
  if (table.phase !== 'play' || table.turn !== s) return null
  let best: Skill | null = null
  let most = 0
  for (const c of table.hands[s]) {
    if (!isSkill(c) || !table.canCast(s, c.id)) continue
    // (Of two as good, the dearer: the cheap one may still be cast after it.)
    const worth = castWorth(table, s, c) + table.card(c.skill).cost / 100
    if (worth > most) {
      most = worth
      best = c
    }
  }
  return most >= 1 ? best : null
}

/** How many skill cards a robot casts in a turn at most. */
const CASTS = 3

/** Seat s's turn, played by the robot: a skill card cast if it would, then a play or a pass. False: not its turn. */
export function playBot(table: Table, s: number) {
  if (table.phase !== 'play' || table.turn !== s) return false
  for (let n = 0; n < CASTS; n++) {
    const card = botCast(table, s)
    if (!card) break
    table.cast(s, card.id)
    // (The cast may have ended the deal.)
    if (table.phase !== 'play' || table.turn !== s) return true
  }
  const cards = botMove(table, s)
  if (cards && table.play(s, cards.map((c) => c.id))) return true
  if (table.pass(s)) return true
  // To lead, with nothing chosen: its lowest card.
  const low = table.hands[s].filter((c): c is Card => !isSkill(c) && !isWild(c)).sort((a, b) => value(a) - value(b))[0]
  return !!low && table.play(s, [low.id])
}

/** The largest play among these cards that may be made over `against`: the most cards, then the highest (null: none). */
export function largestPlay(among: readonly Card[], against: Combo | null, rule: Rule = {}): Card[] | null {
  const top = (cards: Card[]) => readAs(cards, against, rule)?.top ?? 0
  return playsOf(among, against, rule).sort((a, b) => b.length - a.length || top(b) - top(a))[0] ?? null
}
