// The robots' levels at dou dizhu, named as the pool table's (src/billiards/ai.ts):
// - easy: a beginner: passes often, plays small cards at random, counts nothing.
// - normal: the plain robot of ddzBot (botMove).
// - insane: plans its hand as the fewest plays it can make (最少手数), counts the cards gone (which high cards and
//   bombs are still out), leaves its partner's plays alone and feeds a partner about to go out, and plays out an
//   ending nobody can stop.
// - unbeatable: insane, and before each play it deals the cards it cannot see in many ways the table allows, plays
//   each of its best few moves out to the end of the deal under each, and makes the one that wins most (a
//   determinized Monte Carlo search). Only what its seat may know: its own hand, the cards played, how many each
//   holds, and the three shown cards the landlord has not played yet.

import type { Level } from '../../billiards/ai'
import type { Card, Rank } from '../deck'
import { beats, readAs, value, type Combo, type Phase, type Played } from './game'
import { bidFor, botMove, options, strength, type BotMove } from './bot'

export type DdzLevel = Level

/** The levels, easiest first (as the pool table's LEVELS, kept here so the server needs none of pool's code). */
export const DDZ_LEVELS: DdzLevel[] = ['easy', 'normal', 'insane', 'unbeatable']

/** What a robot reads of the table: a Table, or a deal played out in the search (Sim). */
export interface Game {
  phase: Phase
  hands: Card[][]
  high: number
  against: Combo | null
  lead: number
  landlord: number
  turn: number
  pile: Card[]
  played: (Played | null)[]
  three: Card[]
  allies(s: number, t: number): boolean
}

/** A game the robot can play on: a Table, or a Sim. */
export interface Playable extends Game {
  bid(s: number, n: number): boolean
  play(s: number, ids: readonly number[]): boolean
  pass(s: number): boolean
  canPass(s: number): boolean
}

const SEATS = 3
const next = (s: number) => (s + 1) % SEATS
const ids = (cards: Card[]): BotMove => ({ play: cards.map((c) => c.id) })
const isBomb = (c: Combo) => c.kind === 'bomb' || c.kind === 'rocket'

// ── Counting ──────────────────────────────────────────────────────────────────

/** Cards by value (3 to 17): how many of each. */
function counts(cards: readonly Card[]) {
  const c = new Array<number>(18).fill(0)
  for (const x of cards) c[value(x)]++
  return c
}

/** The cards played so far: on the pile and still on the table. */
function gone(g: Game) {
  const out = [...g.pile]
  for (const p of g.played) if (p && p !== 'pass') out.push(...p.cards)
  return out
}

/** The cards seat s cannot see: all but its own and those played. */
function unseen(g: Game, s: number) {
  const c = new Array<number>(18).fill(0)
  for (let v = 3; v <= 17; v++) c[v] = v >= 16 ? 1 : 4
  for (const x of g.hands[s]) c[value(x)]--
  for (const x of gone(g)) c[value(x)]--
  return c
}

// ── The fewest plays a hand needs ───────────────────────────────────────────

/** Without runs: each bomb (and the rocket) one play, each trio one with a single or a pair taken along, the rest one each. */
function rest(c: number[], wings: number) {
  let s = 0
  let p = 0
  let t = 0
  let f = 0
  for (let v = 3; v <= 15; v++) {
    const n = c[v]
    if (n === 1) s++
    else if (n === 2) p++
    else if (n === 3) t++
    else if (n === 4) f++
  }
  if (c[16] && c[17]) f++
  else s += c[16] + c[17]
  return f + t + Math.max(0, s + p - t - wings)
}

const memo = new Map<string, number>()

/** The fewest plays the hand (by value) can be played out in: runs taken out every way, the rest as above. `wings`: singles or pairs a plane already taken out carries. */
export function fewestPlays(c: number[], wings = 0): number {
  const key = `${c.slice(3).join('')}/${wings}`
  const known = memo.get(key)
  if (known !== undefined) return known
  let best = rest(c, wings)
  const runs = (k: number, min: number, carries: number) => {
    for (let start = 3; start <= 15 - min; start++) {
      let len = 0
      for (let v = start; v <= 14 && c[v] >= k; v++) {
        len++
        if (len < min) continue
        for (let x = start; x < start + len; x++) c[x] -= k
        best = Math.min(best, 1 + fewestPlays(c, wings + carries * len))
        for (let x = start; x < start + len; x++) c[x] += k
      }
    }
  }
  runs(1, 5, 0)
  runs(2, 3, 0)
  runs(3, 2, 1)
  if (memo.size > 400_000) memo.clear()
  memo.set(key, best)
  return best
}

/** Cards standing for the counts (suits and ids made up): to ask options() what they could play. */
function cardsOf(c: number[]): Card[] {
  const out: Card[] = []
  let id = 1000
  for (let v = 3; v <= 17; v++) {
    const rank = (v === 14 ? 1 : v === 15 ? 2 : v >= 16 ? v - 2 : v) as Rank
    for (let i = 0; i < c[v]; i++) out.push({ rank, suit: (['s', 'h', 'd', 'c'] as const)[i], id: id++ })
  }
  return out
}

/** Whether nobody can beat this play: no cards unseen make anything over it that a hand of `most` cards could hold. */
function unbeatable(combo: Combo, hidden: number[], most: number) {
  if (combo.kind === 'rocket') return true
  return !options(cardsOf(hidden), combo).some((o) => o.length <= most)
}

// ── easy ──────────────────────────────────────────────────────────────────────

function easyMove(g: Game, s: number, rnd: () => number): BotMove {
  const hand = g.hands[s]
  if (g.phase === 'bid') return { bid: rnd() < 0.5 ? bidFor(hand, g.high) : 0 }
  const against = g.against
  const opts = options(hand, against)
  const plain = opts.filter((o) => !isBomb(readAs(o, against)!))
  if (against) {
    if (rnd() < 0.4 || !opts.length) return { pass: true }
    if (plain.length) return ids(plain[Math.floor(rnd() * Math.min(3, plain.length))])
    return rnd() < 0.3 ? ids(opts[0]) : { pass: true }
  }
  // Leading: one of the few smallest singles or pairs.
  const small = plain.filter((o) => o.length <= 2).sort((a, b) => readAs(a)!.top - readAs(b)!.top)
  const from = small.length ? small : plain.length ? plain : opts
  return ids(from[Math.floor(rnd() * Math.min(3, from.length))])
}

// ── insane ────────────────────────────────────────────────────────────────────

/** The insane robot's bid: its high cards and bombs, and how few plays its hand needs. */
export function insaneBid(hand: readonly Card[], high: number) {
  const s = strength(hand) - (fewestPlays(counts(hand)) - 7) * 1.5
  const want = s >= 14 ? 3 : s >= 10 ? 2 : s >= 7 ? 1 : 0
  return want > high ? want : 0
}

/** What a play costs: the plays the hand then needs, and the high cards and bombs it spends. Lower is better. */
function price(play: Card[], combo: Combo, mine: number[]) {
  const c = mine.slice()
  for (const x of play) c[value(x)]--
  let k = fewestPlays(c) * 10 + (combo.top - 3) * 0.3 - play.length * 0.15
  if (isBomb(combo)) k += 14
  else {
    // A 2 or a joker spent: kept, while it may yet win a round.
    for (let v = 15; v <= 17; v++) if (c[v] < mine[v]) k += 3 * (mine[v] - c[v])
  }
  return { k, left: c }
}

function insaneMove(g: Game, s: number): BotMove {
  const hand = g.hands[s]
  if (g.phase === 'bid') return { bid: insaneBid(hand, g.high) }
  const against = g.against
  // All of it in one play: out.
  const all = readAs(hand, against)
  if (all && (!against || beats(all, against))) return ids([...hand])
  const mine = counts(hand)
  const hidden = unseen(g, s)
  const enemies = [0, 1, 2].filter((x) => !g.allies(s, x))
  const partner = [0, 1, 2].find((x) => x !== s && g.allies(s, x))
  const fewest = Math.min(...enemies.map((x) => g.hands[x].length))
  const most = Math.max(...enemies.map((x) => g.hands[x].length))
  const opts = options(hand, against)
  const scored = opts.map((p) => {
    const combo = readAs(p, against)!
    const { k, left } = price(p, combo, mine)
    return { p, combo, k, left, boss: unbeatable(combo, hidden, most) }
  })

  if (!against) {
    // A partner next, about to go out on a single or a pair: the lowest one, for them to go out on.
    if (partner !== undefined && next(s) === partner && g.hands[partner].length <= 2) {
      const n = g.hands[partner].length
      const feed = scored.filter((o) => o.combo.kind === (n === 2 ? 'pair' : 'single')).sort((a, b) => a.combo.top - b.combo.top)
      const low = feed[0] ?? scored.filter((o) => o.combo.kind === 'single').sort((a, b) => a.combo.top - b.combo.top)[0]
      if (low) return ids(low.p)
    }
    for (const o of scored) {
      const after = fewestPlays(o.left)
      // The ending: a play nobody can beat, and one play left (or none): out next time round.
      if (o.boss && after <= 1) o.k -= 60
      else if (o.boss && after <= 2) o.k -= 15
      // The other side about to go out on a single (or a pair): not one they can beat.
      if (fewest === 1 && o.combo.kind === 'single' && !o.boss) o.k += 40
      if (fewest === 2 && o.combo.kind === 'pair' && !o.boss) o.k += 40
    }
    scored.sort((a, b) => a.k - b.k)
    return ids(scored[0].p)
  }

  // Following. A partner's play is left to win, unless the other side is about to go out after it and it is low.
  const fromPartner = g.allies(s, g.lead)
  if (fromPartner) return { pass: true }
  const now = fewestPlays(mine)
  const plain = scored.filter((o) => !isBomb(o.combo)).sort((a, b) => a.k - b.k)
  const bombs = scored.filter((o) => isBomb(o.combo)).sort((a, b) => a.k - b.k)
  const urgent = fewest <= 4 || g.hands[g.lead].length <= 4
  if (plain.length) {
    const best = plain[0]
    const breaks = fewestPlays(best.left) - (now - 1)
    // Not worth breaking the hand for, while the other side has a long way to go: let it pass.
    if (!urgent && breaks >= 2) return { pass: true }
    if (!urgent && (best.combo.top >= 15 || best.k - plain[0].k > 0) && breaks >= 1 && g.hands[g.lead].length > 10) return { pass: true }
    return ids(best.p)
  }
  // A bomb: when the other side is nearly out, or the bomb leaves a hand that goes out.
  if (bombs.length) {
    const b = bombs[0]
    if (fewest <= 6 || fewestPlays(b.left) <= 1 || (b.boss && fewestPlays(b.left) <= 2)) return ids(b.p)
  }
  return { pass: true }
}

// ── unbeatable: the search ───────────────────────────────────────────────────

/** A deal played out in the search: only what the robots read and do. */
export class Sim implements Playable {
  phase: Phase = 'play'
  high = 0
  pile: Card[] = []
  played: (Played | null)[]
  lead: number
  turn: number
  winner = -1
  constructor(
    public hands: Card[][],
    public landlord: number,
    public three: Card[],
    played: (Played | null)[],
    lead: number,
    turn: number,
  ) {
    this.played = played.slice()
    this.lead = lead
    this.turn = turn
  }
  get against(): Combo | null {
    const p = this.lead >= 0 && this.lead !== this.turn ? this.played[this.lead] : null
    return p && p !== 'pass' ? p.combo : null
  }
  allies(s: number, t: number) {
    return s === t || (s !== this.landlord && t !== this.landlord)
  }
  bid() {
    return false
  }
  canPass(s: number) {
    return this.turn === s && this.lead >= 0 && this.lead !== s
  }
  play(s: number, idList: readonly number[]) {
    const hand = this.hands[s]
    const cards = hand.filter((c) => idList.includes(c.id))
    if (cards.length !== idList.length) return false
    const combo = readAs(cards, this.against)
    if (!combo || (this.against && !beats(combo, this.against))) return false
    this.hands[s] = hand.filter((c) => !idList.includes(c.id))
    this.played[s] = { cards, combo }
    this.lead = s
    if (!this.hands[s].length) {
      this.winner = s
      this.phase = 'done'
      return true
    }
    this.turn = next(s)
    return true
  }
  pass(s: number) {
    if (!this.canPass(s)) return false
    this.played[s] = 'pass'
    this.turn = next(s)
    if (this.turn === this.lead) {
      this.lead = -1
      this.played = [null, null, null]
    }
    return true
  }
}

/** The moves the search weighs: the insane robot's own, and its best few others. */
function candidates(g: Game, s: number): BotMove[] {
  const out: BotMove[] = [insaneMove(g, s)]
  const against = g.against
  const mine = counts(g.hands[s])
  const ranked = options(g.hands[s], against)
    .map((p) => ({ p, k: price(p, readAs(p, against)!, mine).k }))
    .sort((a, b) => a.k - b.k)
  const key = (m: BotMove) => ('play' in m ? [...m.play].sort((a, b) => a - b).join(',') : 'pass')
  const seen = new Set(out.map(key))
  for (const { p } of ranked) {
    if (out.length >= 5) break
    const m = ids(p)
    if (!seen.has(key(m))) {
      seen.add(key(m))
      out.push(m)
    }
  }
  if (against && !seen.has('pass')) out.push({ pass: true })
  return out
}

/** The others' cards dealt one way the table allows: the landlord keeps the shown cards they have not played. */
function deal(g: Game, s: number, rnd: () => number): Card[][] {
  const out = [0, 1, 2].map((x) => (x === s ? [...g.hands[s]] : [] as Card[]))
  const mineIds = new Set(g.hands[s].map((c) => c.id))
  const goneIds = new Set(gone(g).map((c) => c.id))
  const known = g.landlord !== s ? g.three.filter((c) => !goneIds.has(c.id) && !mineIds.has(c.id)) : []
  const knownIds = new Set(known.map((c) => c.id))
  // The cards in the others' hands, as far as this seat knows them: all their cards, less the shown ones.
  const pool = [0, 1, 2].filter((x) => x !== s).flatMap((x) => g.hands[x]).filter((c) => !knownIds.has(c.id))
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  for (const x of [0, 1, 2]) {
    if (x === s) continue
    const n = g.hands[x].length
    if (x === g.landlord) out[x].push(...known)
    while (out[x].length < n) out[x].push(pool.pop()!)
  }
  return out
}

/** Plays a Sim out with the insane robot in every seat: the seat that went out. */
function playOut(sim: Sim) {
  for (let guard = 0; sim.phase !== 'done' && guard < 200; guard++) {
    const s = sim.turn
    const m = insaneMove(sim, s)
    if ('play' in m && sim.play(s, m.play)) continue
    if (sim.canPass(s)) sim.pass(s)
    else sim.play(s, [sim.hands[s][sim.hands[s].length - 1].id])
  }
  return sim.winner
}

/** How many deals the search plays out for each move it weighs (each about a millisecond or two). */
export const SEARCH_DEALS = 24

function unbeatableMove(g: Game, s: number, rnd: () => number): BotMove {
  if (g.phase === 'bid') return { bid: insaneBid(g.hands[s], g.high) }
  const moves = candidates(g, s)
  if (moves.length === 1) return moves[0]
  // One play that goes out wins outright.
  const first = moves[0]
  if ('play' in first && first.play.length === g.hands[s].length) return first
  const wins = moves.map(() => 0)
  for (let d = 0; d < SEARCH_DEALS; d++) {
    const hands = deal(g, s, rnd)
    moves.forEach((m, i) => {
      const sim = new Sim(
        hands.map((h) => [...h]),
        g.landlord,
        g.three,
        g.played,
        g.lead,
        s,
      )
      const ok = 'play' in m ? sim.play(s, m.play) : sim.pass(s)
      if (!ok) return
      const w = sim.phase === 'done' ? sim.winner : playOut(sim)
      if (w >= 0 && sim.allies(s, w)) wins[i]++
    })
  }
  // The most wins; at a tie, the insane robot's own choice (it comes first).
  let best = 0
  for (let i = 1; i < moves.length; i++) if (wins[i] > wins[best]) best = i
  return moves[best]
}

// ── The levels ────────────────────────────────────────────────────────────────

/** The move for seat s, whose turn it is, at a level. */
export function levelMove(g: Game, s: number, level: DdzLevel = 'normal', rnd: () => number = Math.random): BotMove {
  switch (level) {
    case 'easy':
      return easyMove(g, s, rnd)
    case 'insane':
      return insaneMove(g, s)
    case 'unbeatable':
      return unbeatableMove(g, s, rnd)
    default:
      return botMove(g, s)
  }
}

/** Plays seat s's move at a level on the table (or a Sim). */
export function playAt(t: Playable, s: number, level: DdzLevel = 'normal', rnd: () => number = Math.random) {
  const m = levelMove(t, s, level, rnd)
  if ('bid' in m) return t.bid(s, m.bid)
  if ('play' in m && t.play(s, m.play)) return true
  if (t.canPass(s)) return t.pass(s)
  const low = t.hands[s][t.hands[s].length - 1]
  return !!low && t.play(s, [low.id])
}
