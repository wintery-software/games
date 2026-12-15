// The robots at a gan deng yan table (a seat nobody sits at, or a player who has gone or run out of time), and
// the 提示 button: every play a hand has that may be made now (options), and a plain player's choice among them
// (botMove) and among its skill cards (botCast). It casts what rids it of a card and does it some good, leads
// the play that rids it of the most cards, beats a play as cheaply as it can, and keeps its jokers and bombs
// for when someone is nearly out.

import type { Card } from '../deck'
import { isSkill, isWild, readAs, value, type Combo, type Kind, type Piece, type Rule, type Skill, type Table } from './game'
import { SKILLS } from './skills'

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
 * Every play these cards hold that may be made over `against` (null: a lead; `loose`: 法则崩坏), the ones a plain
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

/** The fewest playing cards any other player holds. */
function fewestOthers(table: Table, s: number) {
  let n = Infinity
  for (let t = 0; t < table.size; t++) if (t !== s) n = Math.min(n, table.cardsLeft(t))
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

/** How much good casting this skill card now would do seat s (0 or less: none). */
function castWorth(table: Table, s: number, card: Skill) {
  const hand = table.hands[s]
  const info = SKILLS[card.skill]
  const next = table.next(s)
  const others = Array.from({ length: table.size }, (_, t) => t).filter((t) => t !== s)
  const left = table.cardsLeft(s)
  // (Handing hands on, or swapping them: only for one smaller by at least two.)
  if (card.skill === 'chaosVortex') return left - table.cardsLeft(table.prev(s)) >= 2 ? 65 : 0
  if (card.skill === 'soulSwap') return left - table.cardsLeft(next) >= 2 ? 90 : 0
  // (Throwing away its last playing cards wins.)
  if (card.skill === 'sacrifice') return left <= 2 ? 100 : 80
  const shed = 0
  if (card.skill === 'abyssLord') return 75
  if (info.kind === 'minion') return card.skill === 'scavenger' ? 60 : 50
  if (info.kind === 'secret') return 45
  const nearlyOut = table.cardsLeft(next) <= 2 ? 20 : 0
  switch (card.skill) {
    case 'overload':
      return 55 + nearlyOut
    case 'shadowShift':
      return 58 + nearlyOut
    case 'frostNova':
      return 52 + nearlyOut
    case 'rewind':
      return table.size === 2 ? 52 : 30 + nearlyOut
    case 'lawBreak': {
      // Worth it when it lets a play through that would not have gone.
      if (!table.against || table.hasLeeway) return shed
      return !playsOf(hand, table.against, table.rule).length && playsOf(hand, table.against, { ...table.rule, isLoose: true }).length ? 70 : shed
    }
    case 'arcaneBlast':
      return others.some((t) => table.boards[t].length) ? 40 : shed
    case 'trueSight':
      return others.some((t) => table.secrets[t].length) ? 40 : shed
    case 'doomsday':
      return others.reduce((n, t) => n + table.boards[t].length, 0) >= 2 ? 60 : shed
    case 'parityParadox':
    case 'countParadox':
      return table.paradoxes.includes(card.skill) ? 0 : 15
    case 'orderParadox':
    case 'allParadox': {
      // Worth it when turning the order round lets a play through that would not have gone.
      if (!table.against || table.rule.isInverted) return 0
      return !playsOf(hand, table.against, table.rule).length && playsOf(hand, table.against, { ...table.rule, isInverted: true }).length ? 70 : 0
    }
    case 'causeParadox':
      // (Leading, it is likelier to win the trick.)
      return !table.against && !table.paradoxes.includes(card.skill) ? 35 : 0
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
    const worth = castWorth(table, s, c) + SKILLS[c.skill].cost / 100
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
