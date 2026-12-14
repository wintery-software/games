// The robots at a dou dizhu table (a seat nobody sits at, or a player who has gone or run out of
// time), and the 提示 button: every play a hand has that may be made now (options), and a plain
// player's choice among them (botMove). It bids on its high cards and bombs, leads its lowest cards in
// the largest groups it can, beats the other side as cheaply as it can, and leaves its partner's plays
// alone; it keeps its bombs for when the other side is nearly out.

import type { Card } from './deck'
import { beats, readAs, value, type Combo, type Kind, type Table } from './doudizhu'

/** A hand's cards by value (index: value, 3 to 17), smallest suit last. */
function byValue(hand: readonly Card[]) {
  const by: Card[][] = Array.from({ length: 18 }, () => [])
  for (const c of hand) by[value(c)].push(c)
  return by
}

/**
 * The cards to go with a trio, a run of trios or a four (`count` of them, singles or pairs, `pairs`),
 * from values other than `used`: those that break nothing first, lowest first. Null: not enough.
 */
function kickers(by: Card[][], used: Set<number>, count: number, pairs: boolean): Card[] | null {
  const pool: number[] = []
  for (let v = 3; v <= 17; v++) if (!used.has(v) && by[v].length >= (pairs ? 2 : 1)) pool.push(v)
  // Lone cards (or lone pairs) first, then the rest; the jokers and 2s last.
  const cost = (v: number) => (by[v].length === (pairs ? 2 : 1) ? 0 : 20) + (v >= 15 ? 10 : 0) + v
  pool.sort((a, b) => cost(a) - cost(b))
  const out: Card[] = []
  for (const v of pool) {
    if (out.length === count * (pairs ? 2 : 1)) break
    // (Never both jokers as a pair of wings: they are the rocket.)
    if (!pairs && v >= 16 && out.some((c) => value(c) >= 16)) continue
    out.push(...by[v].slice(0, pairs ? 2 : 1))
  }
  return out.length === count * (pairs ? 2 : 1) ? out : null
}

/** Plays of one kind and run length, lowest first. */
function ofKind(by: Card[][], kind: Kind, len: number): Card[][] {
  const out: Card[][] = []
  const run = (top: number, k: number) => {
    const cards: Card[] = []
    for (let v = top - len + 1; v <= top; v++) {
      if (by[v].length < k) return null
      cards.push(...by[v].slice(0, k))
    }
    return cards
  }
  const runRange = (min: number) => {
    const tops: number[] = []
    for (let top = 3 + len - 1; top <= 14; top++) if (len >= min) tops.push(top)
    return tops
  }
  switch (kind) {
    case 'single':
      for (let v = 3; v <= 17; v++) if (by[v].length) out.push([by[v][0]])
      break
    case 'pair':
      for (let v = 3; v <= 15; v++) if (by[v].length >= 2) out.push(by[v].slice(0, 2))
      break
    case 'trio':
    case 'trio1':
    case 'trio2':
      for (let v = 3; v <= 15; v++) {
        if (by[v].length < 3) continue
        const trio = by[v].slice(0, 3)
        if (kind === 'trio') out.push(trio)
        else {
          const k = kickers(by, new Set([v]), 1, kind === 'trio2')
          if (k) out.push([...trio, ...k])
        }
      }
      break
    case 'straight':
      for (const top of runRange(5)) {
        const r = run(top, 1)
        if (r) out.push(r)
      }
      break
    case 'pairs':
      for (const top of runRange(3)) {
        const r = run(top, 2)
        if (r) out.push(r)
      }
      break
    case 'plane':
    case 'plane1':
    case 'plane2':
      for (const top of runRange(2)) {
        const r = run(top, 3)
        if (!r) continue
        if (kind === 'plane') out.push(r)
        else {
          const used = new Set(Array.from({ length: len }, (_, i) => top - i))
          const k = kickers(by, used, len, kind === 'plane2')
          if (k) out.push([...r, ...k])
        }
      }
      break
    case 'four2':
    case 'four22':
      for (let v = 3; v <= 15; v++) {
        if (by[v].length !== 4) continue
        const k = kickers(by, new Set([v]), 2, kind === 'four22')
        if (k) out.push([...by[v], ...k])
      }
      break
    case 'bomb':
      for (let v = 3; v <= 15; v++) if (by[v].length === 4) out.push([...by[v]])
      break
    case 'rocket':
      if (by[16].length && by[17].length) out.push([by[16][0], by[17][0]])
      break
  }
  return out
}

const LEADS: [Kind, number[]][] = [
  ['single', [1]],
  ['pair', [1]],
  ['trio', [1]],
  ['trio1', [1]],
  ['trio2', [1]],
  ['straight', [5, 6, 7, 8, 9, 10, 11, 12]],
  ['pairs', [3, 4, 5, 6, 7, 8, 9, 10]],
  ['plane', [2, 3, 4, 5, 6]],
  ['plane1', [2, 3, 4, 5]],
  ['plane2', [2, 3, 4]],
  ['four2', [1]],
  ['four22', [1]],
]

/**
 * What a play breaks in the hand, worst first: 4 a bomb or the rocket; 3 a trio; 2 a 2 or a joker
 * spent; 1 a pair, or a run of five or more it takes a value out of; 0 nothing.
 */
function breaks(cards: Card[], kind: Kind, by: Card[][]) {
  if (kind === 'bomb' || kind === 'rocket') return 0
  const chain = kind === 'straight' || kind === 'pairs' || kind.startsWith('plane')
  // The values in a run of five or more (3 to A).
  const inRun = new Set<number>()
  for (let v = 3, from = 3; v <= 15; v++) {
    if (v <= 14 && by[v].length) continue
    if (v - from >= 5) for (let x = from; x < v; x++) inRun.add(x)
    from = v + 1
  }
  const used = new Map<number, number>()
  for (const c of cards) used.set(value(c), (used.get(value(c)) ?? 0) + 1)
  let worst = 0
  for (const [v, n] of used) {
    const had = by[v].length
    let b = 0
    if (v >= 16 && by[16].length && by[17].length) b = 4
    else if (n < had) b = had === 4 ? 4 : had === 3 ? 3 : 1
    else if (v >= 15) b = 2
    else if (!chain && inRun.has(v)) b = 1
    worst = Math.max(worst, b)
  }
  return worst
}

/**
 * Every play the hand can make now, as cards: over `against`, those of its kind that beat it, then the
 * bombs and the rocket; leading, every kind, the bombs and the rocket last. Within a kind, the plays
 * that break nothing in the hand first, then those that break more, lowest first at each.
 */
export function options(hand: readonly Card[], against: Combo | null): Card[][] {
  const by = byValue(hand)
  const out: Card[][] = []
  const keep = (plays: Card[][]) => {
    const ok: { cards: Card[]; key: number }[] = []
    for (const cards of plays) {
      const c = readAs(cards, against)
      if (c && (!against || beats(c, against))) ok.push({ cards, key: breaks(cards, c.kind, by) * 100 + c.top })
    }
    out.push(...ok.sort((a, b) => a.key - b.key).map((o) => o.cards))
  }
  if (against && against.kind !== 'bomb' && against.kind !== 'rocket') keep(ofKind(by, against.kind, against.len))
  if (!against) for (const [kind, lens] of LEADS) for (const len of lens) keep(ofKind(by, kind, len))
  keep(ofKind(by, 'bomb', 1))
  keep(ofKind(by, 'rocket', 1))
  return out
}

/**
 * Of cards a finger swept across, the play to choose: the one that uses the most of them, the higher at
 * a tie (a bomb over the rest), that may be made now (over `against`, one of its kind before a bomb or
 * the rocket). Null: none.
 */
export function largestPlay(cards: readonly Card[], against: Combo | null): Card[] | null {
  let best: Card[] | null = null
  let bestKey: number[] = []
  for (const p of options(cards, against)) {
    const c = readAs(p, against)!
    const key = [!against || c.kind === against.kind ? 1 : 0, p.length, c.kind === 'bomb' || c.kind === 'rocket' ? 1 : 0, c.top]
    const i = key.findIndex((k, j) => k !== bestKey[j])
    if (!best || (i >= 0 && key[i] > bestKey[i])) {
      best = p
      bestKey = key
    }
  }
  return best
}

/** How strong a hand is to bid on: its jokers, 2s, aces and bombs. */
export function strength(hand: readonly Card[]) {
  const by = byValue(hand)
  let s = 0
  if (by[16].length && by[17].length) s += 8
  else s += by[17].length * 4 + by[16].length * 3
  s += by[15].length * 2 + by[14].length * 0.5
  for (let v = 3; v <= 15; v++) if (by[v].length === 4) s += 6
  return s
}

/** The bid for a hand, over the highest so far (0: none). */
export function bidFor(hand: readonly Card[], high: number) {
  const s = strength(hand)
  const want = s >= 15 ? 3 : s >= 11 ? 2 : s >= 7 ? 1 : 0
  return want > high ? want : 0
}

/** What a play costs the hand: high cards spent, groups broken; a long play of low cards costs least. */
function cost(cards: Card[], by: Card[][]) {
  const c = readAs(cards)!
  const used = new Map<number, number>()
  for (const card of cards) used.set(value(card), (used.get(value(card)) ?? 0) + 1)
  let k = c.top - cards.length * 1.2
  for (const [v, n] of used) {
    const had = by[v].length
    // Breaking a bomb, or a pair or a trio, costs.
    if (had === 4 && n < 4) k += 20
    else if (n < had) k += 3
    if (v >= 15) k += 4
  }
  return k
}

export type BotMove = { bid: number } | { play: number[] } | { pass: true }

/** The robot's move for seat s, whose turn it is. */
export function botMove(t: Pick<Table, 'phase' | 'hands' | 'high' | 'against' | 'lead' | 'allies'>, s: number): BotMove {
  const hand = t.hands[s]
  if (t.phase === 'bid') return { bid: bidFor(hand, t.high) }
  const against = t.against
  const ids = (cards: Card[]) => ({ play: cards.map((c) => c.id) })
  // All of it in one play: out.
  const all = readAs(hand, against)
  if (all && (!against || beats(all, against))) return ids([...hand])
  const by = byValue(hand)
  const enemies = [0, 1, 2].filter((x) => !t.allies(s, x))
  const fewest = Math.min(...enemies.map((x) => t.hands[x].length))
  const isBomb = (cards: Card[]) => {
    const k = readAs(cards)?.kind
    return k === 'bomb' || k === 'rocket'
  }
  const opts = options(hand, against)
  if (!against) {
    let plain = opts.filter((o) => !isBomb(o))
    if (!plain.length) return ids(opts[0])
    // The other side about to go out on a single (or a pair): lead something else, or the highest.
    for (const [left, kind] of [[1, 'single'], [2, 'pair']] as const) {
      if (fewest !== left) continue
      const other = plain.filter((o) => readAs(o)!.kind !== kind)
      if (other.length) plain = other
      else return ids(plain.reduce((a, b) => (readAs(b)!.top > readAs(a)!.top ? b : a)))
    }
    plain.sort((a, b) => cost(a, by) - cost(b, by))
    return ids(plain[0])
  }
  // A partner's play is left to win.
  if (t.allies(s, t.lead)) return { pass: true }
  const plain = opts.filter((o) => !isBomb(o)).sort((a, b) => cost(a, by) - cost(b, by))
  if (plain.length) return ids(plain[0])
  const bombs = opts.filter(isBomb)
  // A bomb only when the other side is nearly out, or it nearly wins.
  if (bombs.length && (fewest <= 6 || hand.length - bombs[0].length <= 4)) return ids(bombs[0])
  return { pass: true }
}

/** Plays the robot's move for seat s on the table. */
export function playBot(t: Table, s: number) {
  const m = botMove(t, s)
  if ('bid' in m) return t.bid(s, m.bid)
  if ('play' in m && t.play(s, m.play)) return true
  if (t.canPass(s)) return t.pass(s)
  // (Never so: but a lead must be made, and the lowest card always may be.)
  const low = t.hands[s][t.hands[s].length - 1]
  return !!low && t.play(s, [low.id])
}
