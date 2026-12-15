// Gan deng yan (干瞪眼) with skill cards: two decks and their four jokers, and the skill cards (skills.ts)
// shuffled in with them; two to four players, five cards each and a sixth for whoever leads first. The first out
// of cards wins.
//
// The plays: a single, a pair, a straight (three or more in a row), pairs in a row (two or more), and a bomb
// (three or more of a kind: the more cards the higher, then the higher card). 3 is lowest, then up to K, A and
// 2; a 2 goes in no run. The jokers are wild, and never played alone. A play is beaten only by the same kind
// and size exactly one higher (a 6 on a 5), by a 2 (on a single or a pair), or by a bomb. Play goes round, each
// player beating the last play or passing; once the others have all passed, the trick is over: its cards are
// swept away, everyone draws a card (from whoever won it, round), and the winner leads anew, any kind.
//
// On their turn, before playing or passing, a player may cast one skill card from their hand: it counts as a
// card of the hand like any other, so casting it is a card less to be rid of. A minion comes to its player's
// side of the table (BOARD at the most), a secret lies face down there (SECRETS at the most, no two the same),
// a spell is done and gone. Whoever wins a trick strikes one minion of each other player for 1; a bomb strikes
// every minion of every other player for 1 as it is played.
//
// A deal's stake is BASE a card, doubled for every bomb played (to CAP times at the most): each loser pays it
// for every card left in their hand, twice over if they never played a card. Nobody loses more chips than they
// have. A seat whose chips are null (a robot's) has no end of them.
//
// As doudizhu/game.ts does, every move changes the table at once and logs each step with a snapshot of the table
// after it, for the room to play back one step at a time.

import { JOKERS, RANKS, SUITS, type Card } from '../deck'
import { seeded } from '../../shared/random'
import { ENERGY_MAX, PARADOXES, SKILLS, SKILL_KEYS, type SkillKey } from './skills'

export const SEATS = 4
export const HAND = 5
/** 底分: what a card left in a loser's hand costs, before the doubling. */
export const BASE = 10
/** The most the stake is multiplied by (倍数封顶), however many bombs. */
export const CAP = 64
/** The most minions, and secrets, in front of one player. */
export const BOARD = 3
export const SECRETS = 2

export type Phase = 'wait' | 'play' | 'done'

/** A skill card: which one it is. */
export type Skill = { skill: SkillKey; id: number }
/** A card of the deck: a playing card or a skill card. `id` is its place in the deck once shuffled. */
export type Piece = Card | Skill

export const isSkill = (p: Piece): p is Skill => 'skill' in p

/** A card on the table: face up or down (hidden from a player: see hidden). */
export type TableCard = { card: Piece; up: boolean }

export type Kind = 'single' | 'pair' | 'straight' | 'pairs' | 'bomb'

/** A play's kind, its highest value, how long its run is, and how many cards it is. */
export type Combo = { kind: Kind; top: number; len: number; size: number }

export const KIND_NAME: Record<Kind, string> = { single: '单张', pair: '对子', straight: '顺子', pairs: '连对', bomb: '炸弹' }

/** What a seat did last in this trick: the cards it played, or a pass. */
export type Played = { cards: Card[]; combo: Combo } | 'pass'

export type Minion = { id: number; skill: SkillKey; hp: number }

export type Result = {
  winner: number
  /** The multiple the stake came to, before CAP. */
  times: number
  /** The cards left in each seat's hand. */
  left: number[]
  /** Who never played a card (and pays twice over). */
  isShutOut: boolean[]
  /** Each seat's chips won (+) or lost (−). */
  deltas: number[]
}

/** The table as it is: what the room draws. */
export type Snap = {
  phase: Phase
  /** How many seats play (2 to SEATS): the first `size` of them. */
  size: number
  /** Each seat's hand: its playing cards, largest first, then its skill cards. */
  hands: TableCard[][]
  /** How many cards are left to draw, and how many lie discarded. */
  deck: number
  pile: number
  /** Each seat's last play this trick (null: nothing yet). */
  played: (Played | null)[]
  /** Each seat's minions, the first to come first. */
  boards: Minion[][]
  /** Each seat's secrets, face down. */
  secrets: TableCard[][]
  /** A skill card shown to all for this step: a spell as it is cast, a secret as it springs. */
  shown: { seat: number; card: Skill } | null
  /** Which way play goes round the seats. */
  dir: 1 | -1
  /** Whose move it is (-1: nobody's). */
  turn: number
  /** The seat whose play is to be beaten (-1: whoever is to move leads, any kind). */
  lead: number
  /** The player to move has cast a skill card this turn. */
  hasCast: boolean
  /** The player to move need only play higher this turn (法则崩坏). */
  hasLeeway: boolean
  /** The paradoxes in force, each till its caster's next turn. */
  paradoxes: SkillKey[]
  /** How many of its coming turns each seat misses. */
  skips: number[]
  /** Each seat's energy, to cast skill cards with: one for each playing card it played this deal, less what it spent. */
  energy: number[]
  /** How many playing cards each seat holds (skill cards not counted): what it must play out to win. */
  cardsLeft: number[]
  /** Two for each bomb so far. */
  times: number
  /** Each seat's chips (null: no end of them, a robot's). */
  chips: (number | null)[]
  base: number
  result: Result | null
}

/**
 * What happened: a seat's chips changed (`seat`), how many play (`size`), the cards gathered up (`clear`) and
 * dealt (`deal`); a spell cast or a minion called (`cast`), a secret set down (`hide`) or sprung (`reveal`), a
 * skill's doing that moves no card (`effect`); a play, a pass, a turn missed (`skip`); cards drawn (`draw`),
 * handed on (`give`) or thrown away (`discard`); a minion struck (`hit`) or gone (`die`); the trick's cards
 * swept away (`sweep`), the discards shuffled to draw from again (`shuffle`), and the end (`settle`).
 */
export type EventKind = 'seat' | 'size' | 'clear' | 'deal' | 'cast' | 'hide' | 'reveal' | 'effect' | 'play' | 'pass' | 'skip' | 'draw' | 'give' | 'discard' | 'hit' | 'die' | 'sweep' | 'shuffle' | 'turn' | 'settle'

/** Whom a step happened to (`seat`), the skill card behind it, whose card that was (`by`), and how many cards. */
export type Note = { seat: number; skill?: SkillKey; by?: number; n?: number }

export type TableEvent = { kind: EventKind; snap: Snap; note?: Note }

// Cards.

/** A card's place in the order: 3 to K as they are, then A 14 and 2 15; a joker (wild) 16. */
export function value(c: Pick<Card, 'rank'>) {
  return c.rank === 1 ? 14 : c.rank === 2 ? 15 : c.rank >= 14 ? 16 : c.rank
}

export const isWild = (c: Pick<Card, 'rank'>) => c.rank >= 14

/** The name of a value, as the players say it. */
export function valueName(v: number) {
  return v === 16 ? '王' : v === 14 ? 'A' : v === 15 ? '2' : v === 11 ? 'J' : v === 12 ? 'Q' : v === 13 ? 'K' : String(v)
}

/** Whether a value's card shows an odd number (A is 1, J 11 and K 13). */
export const isOdd = (v: number) => (v === 14 ? true : v === 15 ? false : v % 2 === 1)

const SUIT_ORDER = { s: 3, h: 2, c: 1, d: 0 }

/** Playing cards, largest first, then by suit. */
export function sortCards<T extends Card>(cards: T[]): T[] {
  return [...cards].sort((a, b) => value(b) - value(a) || b.rank - a.rank || SUIT_ORDER[b.suit] - SUIT_ORDER[a.suit] || a.id - b.id)
}

/** A hand as it is held: its playing cards, largest first, then its skill cards, in the order of skills.ts. */
export function sortHand(hand: Piece[]): Piece[] {
  const cards = sortCards(hand.filter((p): p is Card => !isSkill(p)))
  const skills = hand.filter(isSkill).sort((a, b) => SKILL_KEYS.indexOf(a.skill) - SKILL_KEYS.indexOf(b.skill) || a.id - b.id)
  return [...cards, ...skills]
}

function shuffle<T>(cards: T[], rnd: () => number) {
  for (let i = cards.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1))
    ;[cards[i], cards[k]] = [cards[k], cards[i]]
  }
  return cards
}

/** Two decks, their four jokers and the skill cards, shuffled, the first to be drawn first: each card's id its place. */
export function newDeck(rnd: () => number): Piece[] {
  const cards: Piece[] = []
  for (let d = 0; d < 2; d++) {
    for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit, id: 0 })
    for (const j of JOKERS) cards.push({ ...j, id: 0 })
  }
  for (const skill of SKILL_KEYS) for (let i = 0; i < SKILLS[skill].copies; i++) cards.push({ skill, id: 0 })
  shuffle(cards, rnd)
  cards.forEach((c, i) => (c.id = i))
  return cards
}

/** How many cards the deck holds. */
export const DECK_SIZE = 108 + SKILL_KEYS.reduce((t, k) => t + SKILLS[k].copies, 0)

// Plays.

/**
 * Every way the cards can be read as a play, the strongest first (none: they are not one). A joker stands for
 * any card from 3 to 2, so two 5s and two jokers are four 5s, or 4 4 5 5, or 5 5 6 6: whichever the play they
 * answer is (see readAs), and the first when they lead.
 */
export function readings(cards: readonly Pick<Card, 'rank'>[]): Combo[] {
  const size = cards.length
  const natural = cards.filter((c) => !isWild(c)).map(value)
  if (!size || !natural.length) return []
  const hi = Math.max(...natural)
  const lo = Math.min(...natural)
  const distinct = new Set(natural).size
  const out: Combo[] = []
  if (distinct === 1) out.push({ kind: size === 1 ? 'single' : size === 2 ? 'pair' : 'bomb', top: hi, len: 1, size })
  // The runs (none with a 2): every top the natural cards allow, the highest first.
  if (hi <= 14) {
    if (size >= 3 && distinct === natural.length) {
      for (let top = Math.min(14, lo + size - 1); top >= Math.max(hi, size + 2); top--) out.push({ kind: 'straight', top, len: size, size })
    }
    const len = size / 2
    const most = Math.max(...natural.map((v) => natural.filter((x) => x === v).length))
    if (size >= 4 && size % 2 === 0 && most <= 2) {
      for (let top = Math.min(14, lo + len - 1); top >= Math.max(hi, len + 2); top--) out.push({ kind: 'pairs', top, len, size })
    }
  }
  return out
}

/** Whether play `a` beats play `b` (`loose`: any higher play of its kind and size does, 法则崩坏). */
/** What a play must be to beat another now: any higher one of its kind (法则崩坏), or one lower, not higher (大小悖论). */
export type Rule = { isLoose?: boolean; isInverted?: boolean }

/** The rule in force at a table, from its state or a snap of it. */
export function ruleOf(t: { hasLeeway: boolean; paradoxes?: readonly SkillKey[] }): Rule {
  const p = t.paradoxes ?? []
  return { isLoose: t.hasLeeway, isInverted: p.includes('orderParadox') || p.includes('allParadox') }
}

export function beats(a: Combo, b: Combo, rule: Rule = {}) {
  if (a.kind === 'bomb') return b.kind !== 'bomb' || a.size > b.size || (a.size === b.size && a.top > b.top)
  if (b.kind === 'bomb' || a.kind !== b.kind || a.size !== b.size) return false
  if (rule.isInverted) return rule.isLoose ? a.top < b.top : a.top === b.top - 1
  if (rule.isLoose) return a.top > b.top
  return a.top === b.top + 1 || ((a.kind === 'single' || a.kind === 'pair') && a.top === 15 && b.top < 15)
}

/** A play's points as its highest card says: A is 1, the 2 is 2, J 11, Q 12, K 13. */
export const pointsOf = (v: number) => (v === 14 ? 1 : v === 15 ? 2 : v)
const PRIMES = new Set([2, 3, 5, 7, 11, 13])
const COMPOSITES = new Set([4, 6, 8, 9, 10, 12])

/**
 * The cards as a play made now over `against` (null: a lead): the reading of its kind that beats it, else the
 * bomb that does; leading, the strongest reading. Null: not a play that may be made.
 */
export function readAs(cards: readonly Pick<Card, 'rank'>[], against?: Combo | null, rule: Rule = {}): Combo | null {
  const all = readings(cards)
  if (!against) return all[0] ?? null
  return all.find((c) => c.kind === against.kind && beats(c, against, rule)) ?? all.find((c) => beats(c, against, rule)) ?? null
}

/**
 * A play's cards as they lie on the table, highest first, each joker where the card it stands for would be: so
 * a 5, a 6 and a joker read as 7 6 5 show the joker first.
 */
export function inOrder<T extends Pick<Card, 'rank'>>(cards: readonly T[], combo: Combo): T[] {
  const natural = cards.filter((c) => !isWild(c)).sort((a, b) => value(b) - value(a))
  const wild = cards.filter(isWild)
  if (combo.kind !== 'straight' && combo.kind !== 'pairs') return [...natural, ...wild]
  const each = combo.kind === 'pairs' ? 2 : 1
  const out: T[] = []
  for (let v = combo.top; v > combo.top - combo.len; v--) {
    const have = natural.filter((c) => value(c) === v)
    out.push(...have, ...wild.splice(0, each - have.length))
  }
  return out
}

// The table.

export type TableState = {
  phase: Phase
  size: number
  hands: Piece[][]
  /** The cards to draw, the next one last. */
  deck: Piece[]
  pile: Piece[]
  played: (Played | null)[]
  boards: Minion[][]
  secrets: Skill[][]
  dir: 1 | -1
  turn: number
  lead: number
  hasCast: boolean
  hasLeeway: boolean
  paradoxes: SkillKey[]
  /** Who cast each paradox, in the same order. */
  paradoxCasters: number[]
  skips: number[]
  energy: number[]
  times: number
  chips: (number | null)[]
  result: Result | null
  /** Who leads the next deal (the last one's winner; -1: drawn at random). */
  first: number
  /** How many plays each seat made this deal. */
  plays: number[]
  /** How many leads in a row were handed on with nothing drawn. */
  stall: number
  /** The id the next card shuffled back into the deck is given. */
  nextId: number
}

export type TableOptions = {
  rnd?: () => number
  /** A deck of the engine's own making, for tests (the first to be drawn first): called for each deal. */
  deck?: () => Piece[]
}

const each = <T>(make: () => T): T[] => Array.from({ length: SEATS }, make)

/**
 * A gan deng yan table of up to four seats. Every move names its seat; one the rules do not allow then is
 * refused (false) and changes nothing.
 */
export class Table {
  phase: Phase = 'wait'
  size = 3
  hands: Piece[][] = each(() => [])
  deck: Piece[] = []
  pile: Piece[] = []
  played: (Played | null)[] = each(() => null)
  boards: Minion[][] = each(() => [])
  secrets: Skill[][] = each(() => [])
  dir: 1 | -1 = 1
  turn = -1
  lead = -1
  hasCast = false
  hasLeeway = false
  paradoxes: SkillKey[] = []
  paradoxCasters: number[] = []
  skips: number[] = each(() => 0)
  energy: number[] = each(() => 0)
  times = 1
  chips: (number | null)[] = each(() => null)
  result: Result | null = null
  first = -1
  plays: number[] = each(() => 0)
  stall = 0
  nextId = 0
  private shown: Snap['shown'] = null
  private log: TableEvent[] = []
  private rnd: () => number
  private makeDeck: () => Piece[]

  constructor(o: TableOptions = {}, state?: TableState) {
    this.rnd = o.rnd ?? seeded(Date.now())
    this.makeDeck = o.deck ?? (() => newDeck(this.rnd))
    if (state) Object.assign(this, structuredClone(state))
    // (A table kept from before there was energy.)
    this.energy ??= each(() => 0)
    this.paradoxes ??= []
    this.paradoxCasters ??= this.paradoxes.map(() => -1)
  }

  state(): TableState {
    const { phase, size, hands, deck, pile, played, boards, secrets, dir, turn, lead, hasCast, hasLeeway, paradoxes, paradoxCasters, skips, energy, times, chips, result, first, plays, stall, nextId } = this
    return structuredClone({ phase, size, hands, deck, pile, played, boards, secrets, dir, turn, lead, hasCast, hasLeeway, paradoxes, paradoxCasters, skips, energy, times, chips, result, first, plays, stall, nextId })
  }

  snap(): Snap {
    return structuredClone({
      phase: this.phase,
      size: this.size,
      hands: this.hands.map((h) => h.map((card) => ({ card, up: true }))),
      deck: this.deck.length,
      pile: this.pile.length,
      played: this.played,
      boards: this.boards,
      secrets: this.secrets.map((list) => list.map((card) => ({ card, up: false }))),
      shown: this.shown,
      dir: this.dir,
      turn: this.turn,
      lead: this.lead,
      hasCast: this.hasCast,
      hasLeeway: this.hasLeeway,
      paradoxes: this.paradoxes,
      skips: this.skips,
      energy: this.energy,
      cardsLeft: this.hands.map((_, s) => this.cardsLeft(s)),
      times: this.times,
      chips: this.chips,
      base: BASE,
      result: this.result,
    })
  }

  drain(): TableEvent[] {
    const out = this.log
    this.log = []
    return out
  }

  private emit(kind: EventKind, note?: Note) {
    this.log.push(note ? { kind, snap: this.snap(), note } : { kind, snap: this.snap() })
  }

  /** In a deal: cards out, the seats' chips riding on it. */
  get live() {
    return this.phase === 'play'
  }

  /** The seat after s, the way play goes; and the one before it. */
  next(s: number) {
    return (s + this.dir + this.size) % this.size
  }

  prev(s: number) {
    return (s - this.dir + this.size) % this.size
  }

  /** The seats that play, from s round the way play goes. */
  private from(s: number) {
    return Array.from({ length: this.size }, (_, k) => (s + k * this.dir + this.size * SEATS) % this.size)
  }

  /** The others, from the one after s round. */
  private others(s: number) {
    return this.from(s).slice(1)
  }

  /** The play to beat now, if any. */
  /** What a play must be to beat the one before now. */
  get rule(): Rule {
    return ruleOf(this)
  }

  get against(): Combo | null {
    const p = this.lead >= 0 && this.lead !== this.turn ? this.played[this.lead] : null
    return p && p !== 'pass' ? p.combo : null
  }

  /** The stake a card now. */
  get stake() {
    return BASE * Math.min(this.times, CAP)
  }

  /** The fewest chips seat s is to be left with by hand (the dev panel): in a deal, what it would cost them were it lost now. */
  floor(s: number) {
    if (!this.live) return 0
    return this.stake * this.cardsLeft(s) * (this.plays[s] ? 1 : 2)
  }

  /** A player's chips set by hand (the dev panel), in a deal too: it is settled on what they have when it ends. */
  changeChips(s: number, chips: number) {
    if (s < 0 || s >= SEATS || this.chips[s] === null) return false
    this.chips[s] = Math.max(0, Math.floor(chips))
    this.emit('seat')
    return true
  }

  /** A seat's chips set (sitting down, getting up, given more): null for no end of them. Not in a deal. */
  setChips(s: number, chips: number | null) {
    if (s < 0 || s >= SEATS || this.live) return false
    this.chips[s] = chips === null ? null : Math.max(0, Math.floor(chips))
    this.emit('seat')
    return true
  }

  /** How many seats play, between deals. */
  setSize(n: number) {
    if (this.live || !Number.isInteger(n) || n < 2 || n > SEATS || n === this.size) return false
    if (this.phase === 'done') this.clear()
    this.size = n
    this.emit('size')
    return true
  }

  /** The last deal's cards gathered up. */
  clear() {
    if (this.phase !== 'done') return false
    this.reset()
    this.phase = 'wait'
    this.emit('clear')
    return true
  }

  private reset() {
    this.hands = each(() => [])
    this.deck = []
    this.pile = []
    this.played = each(() => null)
    this.boards = each(() => [])
    this.secrets = each(() => [])
    this.dir = 1
    this.turn = -1
    this.lead = -1
    this.hasCast = false
    this.hasLeeway = false
    this.paradoxes = []
    this.paradoxCasters = []
    this.skips = each(() => 0)
    this.energy = each(() => 0)
    this.times = 1
    this.result = null
    this.plays = each(() => 0)
    this.stall = 0
  }

  /** Shuffles and deals: five each, one at a time, and a sixth to whoever leads (the last deal's winner; at random the first time). */
  deal() {
    if (this.phase === 'done') this.clear()
    if (this.phase !== 'wait') return false
    const deck = this.makeDeck()
    this.nextId = Math.max(-1, ...deck.map((c) => c.id)) + 1
    this.deck = deck.reverse()
    this.first = this.first < 0 || this.first >= this.size ? Math.floor(this.rnd() * this.size) : this.first
    const seats = this.from(this.first)
    for (let i = 0; i < HAND; i++) for (const s of seats) this.hands[s].push(this.deck.pop()!)
    this.hands[this.first].push(this.deck.pop()!)
    this.hands = this.hands.map(sortHand)
    this.turn = this.first
    this.phase = 'play'
    this.emit('deal')
    return true
  }

  // A turn: a skill card cast, if any, then a play or a pass.

  /** The skill card of seat s's hand with this id. */
  private skillOf(s: number, id: number) {
    const p = this.hands[s]?.find((c) => c.id === id)
    return p && isSkill(p) ? p : null
  }

  canCast(s: number, id: number) {
    if (this.phase !== 'play' || this.turn !== s) return false
    const card = this.skillOf(s, id)
    if (!card || SKILLS[card.skill].cost > this.energy[s]) return false
    const kind = SKILLS[card.skill].kind
    if (kind === 'minion') return this.boards[s].length < BOARD
    if (kind === 'secret') return this.secrets[s].length < SECRETS && !this.has(s, card.skill)
    return true
  }

  /** Seat s casts the skill card with this id. */
  cast(s: number, id: number) {
    if (!this.canCast(s, id)) return false
    const card = this.skillOf(s, id)!
    const info = SKILLS[card.skill]
    this.hands[s] = this.hands[s].filter((c) => c.id !== id)
    this.hasCast = true
    this.energy[s] -= info.cost
    if (info.kind === 'minion') {
      this.boards[s].push({ id, skill: card.skill, hp: info.hp ?? 1 })
      this.emit('cast', { seat: s, skill: card.skill })
    } else if (info.kind === 'secret') {
      this.secrets[s].push(card)
      this.emit('hide', { seat: s, skill: card.skill })
    } else {
      this.shown = { seat: s, card }
      this.emit('cast', { seat: s, skill: card.skill })
      this.shown = null
      this.pile.push(card)
      this.resolve(s, card.skill)
    }
    this.outs(s)
    return true
  }

  /** A spell's doing. */
  private resolve(s: number, skill: SkillKey) {
    if (skill === 'overload' || skill === 'shadowShift' || skill === 'frostNova' || skill === 'soulSwap') {
      // At the next player; a 镜像反射 of theirs turns it on its caster.
      let from = s
      let to = this.next(s)
      if (this.has(to, 'mirror')) {
        this.spring(to, 'mirror')
        ;[from, to] = [to, from]
      }
      if (skill === 'overload') this.draw(to, 2, { skill, by: from })
      else if (skill === 'shadowShift') this.give(from, to, skill)
      else if (skill === 'soulSwap') {
        ;[this.hands[from], this.hands[to]] = [this.hands[to], this.hands[from]]
        this.emit('give', { seat: to, skill, by: from })
      } else {
        this.skips[to]++
        this.emit('effect', { seat: to, skill, by: from })
      }
    } else if (skill === 'rewind') {
      if (this.size === 2) this.skips[this.next(s)]++
      else this.dir = this.dir === 1 ? -1 : 1
      this.emit('effect', { seat: s, skill })
    } else if (skill === 'lawBreak') {
      this.hasLeeway = true
      this.emit('effect', { seat: s, skill })
    } else if (PARADOXES.includes(skill)) {
      // Cast again while in force, it lasts till this caster's next turn instead.
      const at = this.paradoxes.indexOf(skill)
      if (at >= 0) this.paradoxCasters[at] = s
      else {
        this.paradoxes.push(skill)
        this.paradoxCasters.push(s)
      }
      this.emit('effect', { seat: s, skill })
    } else if (skill === 'arcaneBlast') {
      for (const o of this.others(s)) for (const m of [...this.boards[o]]) this.hit(o, m.id, { skill, by: s })
    } else if (skill === 'trueSight') {
      for (const o of this.others(s)) for (const c of [...this.secrets[o]]) this.spring(o, c.skill, s)
    } else if (skill === 'doomsday') {
      for (const o of this.others(s)) for (const m of [...this.boards[o]]) this.hit(o, m.id, { skill, by: s }, m.hp)
    } else if (skill === 'sacrifice') {
      this.discardLowest(s, 2, skill)
    } else if (skill === 'chaosVortex') {
      const seats = this.from(s)
      const held = seats.map((t) => this.hands[t])
      seats.forEach((t, k) => (this.hands[this.next(t)] = sortHand(held[k])))
      this.emit('give', { seat: s, skill })
    }
  }

  /** The playing cards of seat s's hand with these ids, if it has them all (and no id twice). */
  private take(s: number, ids: readonly number[]) {
    const hand = this.hands[s]
    if (new Set(ids).size !== ids.length) return null
    const cards = ids.map((id) => hand.find((c) => c.id === id))
    return cards.every((c) => c && !isSkill(c)) ? (cards as Card[]) : null
  }

  canPlay(s: number, ids: readonly number[]) {
    if (this.phase !== 'play' || this.turn !== s || !ids.length) return false
    const cards = this.take(s, ids)
    return !!cards && !!readAs(cards, this.against, this.rule)
  }

  /** Seat s plays the cards with these ids. */
  play(s: number, ids: readonly number[]) {
    if (!this.canPlay(s, ids)) return false
    const taken = sortCards(this.take(s, ids)!)
    const combo = readAs(taken, this.against, this.rule)!
    const cards = inOrder(taken, combo)
    if (combo.kind === 'bomb') {
      // 绝对防御: the bomb comes to nothing, its cards kept, and the turn is a pass.
      const o = this.holder('absoluteDefense', s)
      if (o >= 0) {
        this.spring(o, 'absoluteDefense')
        this.giveWay(s)
        return true
      }
      this.times *= 2
    }
    this.clearPlayed(s)
    this.hands[s] = this.hands[s].filter((c) => !ids.includes(c.id))
    this.played[s] = { cards, combo }
    this.energy[s] = Math.min(ENERGY_MAX, this.energy[s] + cards.length)
    this.lead = s
    this.plays[s]++
    this.stall = 0
    this.emit('play', { seat: s })
    // A bomb strikes every minion of every other player.
    if (combo.kind === 'bomb') for (const o of this.others(s)) for (const m of [...this.boards[o]]) this.hit(o, m.id, { by: s })
    // 回声魔像.
    if (combo.kind === 'pair') for (const m of [...this.boards[s]]) if (m.skill === 'echoGolem' && this.next(s) !== s) this.draw(this.next(s), 1, { skill: 'echoGolem', by: s })
    // The secrets of the player before: 致命狙击 and the curses on the play's points and its number of cards.
    const before = this.prev(s)
    const points = pointsOf(combo.top)
    const isOddPoints = isOdd(combo.top) !== this.paradox('parityParadox')
    const isOddCount = cards.length % 2 === 1 !== this.paradox('countParadox')
    if (before !== s) {
      const traps: [SkillKey, boolean, number][] = [
        ['snipe', combo.kind === 'single', 2],
        ['oddCurse', isOddPoints, 1],
        ['evenCurse', !isOddPoints, 1],
        ['singleCurse', isOddCount, 1],
        ['doubleCurse', !isOddCount, 2],
        ['primeCurse', PRIMES.has(points), 2],
        ['compositeCurse', COMPOSITES.has(points), 2],
      ]
      for (const [skill, isHit, n] of traps)
        if (isHit && this.has(before, skill)) {
          this.spring(before, skill)
          this.draw(s, n, { skill, by: before })
        }
    }
    // The curses any other player may hold: 人头诅咒, 连号诅咒.
    const curses: [SkillKey, boolean, number][] = [
      ['royalCurse', points >= 11 && points <= 13, 2],
      ['runCurse', combo.kind === 'straight' || combo.kind === 'pairs', 3],
    ]
    for (const [skill, isHit, n] of curses) {
      const o = isHit ? this.holder(skill, s) : -1
      if (o >= 0) {
        this.spring(o, skill)
        this.draw(s, n, { skill, by: o })
      }
    }
    // 绝命陷阱.
    if (this.cardsLeft(s) === 1) {
      const o = this.holder('deathTrap', s)
      if (o >= 0) {
        this.spring(o, 'deathTrap')
        this.draw(s, 2, { skill: 'deathTrap', by: o })
      }
    }
    if (this.outs(s)) return true
    this.turn = this.next(s)
    this.arrive()
    return true
  }

  /** Whether seat s has a playing card to lead with (a joker alone is none). */
  canLead(s: number) {
    return this.hands[s].some((c) => !isSkill(c) && !isWild(c))
  }

  /** A pass: over a play, or of the lead itself by a player with no card to lead with (who draws one). */
  canPass(s: number) {
    return this.phase === 'play' && this.turn === s && (this.lead >= 0 ? this.lead !== s : !this.canLead(s))
  }

  pass(s: number) {
    if (!this.canPass(s)) return false
    if (this.lead < 0) {
      this.stall = this.draw(s, 1) ? 0 : this.stall + 1
      // Nobody has a card to lead with, and none are left to draw: whoever holds the fewest wins.
      if (this.stall >= this.size) {
        const seats = this.from(s)
        this.finish(seats.reduce((a, b) => (this.cardsLeft(b) < this.cardsLeft(a) ? b : a)))
        return true
      }
    }
    this.giveWay(s)
    return true
  }

  /** Seat s's turn goes by with nothing played. */
  private giveWay(s: number) {
    if (this.lead >= 0) {
      this.clearPlayed(s)
      this.played[s] = 'pass'
    }
    this.emit('pass', { seat: s })
    // 追猎者, of the player before.
    const before = this.prev(s)
    if (this.lead >= 0 && before !== s) for (const m of [...this.boards[before]]) if (m.skill === 'stalker') this.draw(s, 1, { skill: 'stalker', by: before })
    if (this.outs(s)) return
    this.turn = this.next(s)
    this.arrive()
  }

  /** The turn has come to a seat: the trick is over if it is round to whoever played last, and a turn to be missed is. */
  private arrive() {
    for (let guard = 0; guard < 64 && this.phase === 'play'; guard++) {
      const s = this.turn
      this.hasCast = false
      this.hasLeeway = false
      if (this.lead === s) {
        this.endTrick(s)
        if (this.phase !== 'play') return
      }
      // The paradoxes its player cast end as their turn comes round again.
      if (this.paradoxCasters.includes(s)) {
        this.paradoxes = this.paradoxes.filter((_, i) => this.paradoxCasters[i] !== s)
        this.paradoxCasters = this.paradoxCasters.filter((c) => c !== s)
      }
      if (!this.skips[s]) {
        // 深渊领主: each of them, as its player's turn begins, has the others draw.
        for (const m of [...this.boards[s]]) if (m.skill === 'abyssLord') for (const o of this.others(s)) this.draw(o, 1, { skill: m.skill, by: s })
        // Whose move it is now, told last: every step before it was taken with the turn still where it was.
        this.emit('turn', { seat: s })
        return
      }
      this.skips[s]--
      if (this.lead >= 0) {
        this.clearPlayed(s)
        this.played[s] = 'pass'
      }
      this.emit('skip', { seat: s })
      this.turn = this.next(s)
    }
  }

  /** The trick's cards swept away; its winner strikes a minion of each other player; everyone draws a card, from the winner round. */
  private endTrick(winner: number) {
    for (let t = 0; t < SEATS; t++) this.clearPlayed(t)
    this.lead = -1
    const isCause = this.paradox('causeParadox')
    this.emit('sweep', { seat: winner })
    for (const o of this.others(winner)) this.strike(o, { by: winner })
    // 清道夫: each still standing throws away its player's lowest playing card.
    for (const t of this.from(winner)) for (const m of [...this.boards[t]]) if (m.skill === 'scavenger') this.discardLowest(t, 1, m.skill)
    if (this.outs(winner)) return
    // 因果悖论: two for the winner, none for the rest.
    if (isCause) {
      this.draw(winner, 2, { skill: 'causeParadox' })
      return
    }
    // (幽影行者: none for its player.)
    for (const t of this.from(winner)) if (!this.boards[t].some((m) => m.skill === 'shadowWalker')) this.draw(t, 1)
  }

  /** Whether this paradox is in force (万象悖论: every one is). */
  private paradox(skill: SkillKey) {
    return this.paradoxes.includes(skill) || this.paradoxes.includes('allParadox')
  }

  /** A seat's last play goes to the discards as it moves again. */
  private clearPlayed(s: number) {
    const p = this.played[s]
    if (p && p !== 'pass') this.pile.push(...p.cards)
    this.played[s] = null
  }

  // What the skill cards do.

  private has(s: number, skill: SkillKey) {
    return this.secrets[s].some((c) => c.skill === skill)
  }

  /** The first of the others after s to hold this secret (-1: none). */
  private holder(skill: SkillKey, s: number) {
    return this.others(s).find((o) => this.has(o, skill)) ?? -1
  }

  /** Seat o's secret turned up and gone (`by`: taken away by another's 真视之眼, else sprung). */
  private spring(o: number, skill: SkillKey, by?: number) {
    const card = this.secrets[o].find((c) => c.skill === skill)
    if (!card) return
    this.secrets[o] = this.secrets[o].filter((c) => c !== card)
    this.shown = { seat: o, card }
    this.emit('reveal', by === undefined ? { seat: o, skill } : { seat: o, skill, by })
    this.shown = null
    this.pile.push(card)
  }

  /** Seat s draws up to n cards (the discards shuffled to draw from once the deck is out): how many it drew. */
  private draw(s: number, n: number, why: Omit<Note, 'seat' | 'n'> = {}) {
    let drew = 0
    for (; drew < n; drew++) {
      if (!this.deck.length && !this.reshuffle()) break
      this.hands[s].push(this.deck.pop()!)
    }
    if (!drew) return 0
    this.hands[s] = sortHand(this.hands[s])
    this.emit('draw', { ...why, seat: s, n: drew })
    return drew
  }

  /** The discards shuffled, to draw from: each card a new id, so nobody knows it by the one it was played with. */
  private reshuffle() {
    if (!this.pile.length) return false
    this.deck = shuffle(this.pile, this.rnd)
    this.pile = []
    for (const c of this.deck) c.id = this.nextId++
    this.emit('shuffle')
    return true
  }

  /** A card of `from`'s hand, any one, handed to `to`. */
  private give(from: number, to: number, skill: SkillKey) {
    const hand = this.hands[from]
    if (!hand.length || from === to) return
    const card = hand[Math.floor(this.rnd() * hand.length)]
    this.hands[from] = hand.filter((c) => c !== card)
    this.hands[to] = sortHand([...this.hands[to], card])
    this.emit('give', { seat: to, skill, by: from, n: 1 })
  }

  /** Seat s's n lowest playing cards thrown away (a joker only if it has nothing else). */
  private discardLowest(s: number, n: number, skill: SkillKey) {
    const cards = sortCards(this.hands[s].filter((c): c is Card => !isSkill(c))).slice(-n)
    if (!cards.length) return
    this.hands[s] = this.hands[s].filter((c) => !cards.includes(c as Card))
    this.pile.push(...cards)
    this.emit('discard', { seat: s, skill, n: cards.length })
  }

  /** One minion of seat o struck for 1: its 铁壁守卫 first, else the one that came first. */
  private strike(o: number, why: Omit<Note, 'seat' | 'n'> = {}) {
    const m = this.boards[o].find((x) => x.skill === 'ironGuard') ?? this.boards[o][0]
    if (m) this.hit(o, m.id, why)
  }

  /** Seat o's minion with this id struck for `damage`; out of health, it goes, and does what it does going (遗言). */
  private hit(o: number, id: number, why: Omit<Note, 'seat' | 'n'> = {}, damage = 1) {
    const m = this.boards[o].find((x) => x.id === id)
    if (!m || this.phase !== 'play') return
    m.hp = Math.max(0, m.hp - damage)
    this.emit('hit', { ...why, seat: o, skill: why.skill ?? m.skill })
    if (m.hp > 0) return
    this.boards[o] = this.boards[o].filter((x) => x !== m)
    this.pile.push({ skill: m.skill, id: m.id })
    this.emit('die', { seat: o, skill: m.skill })
    if (m.skill === 'wraith') for (const t of this.others(o)) this.draw(t, 1, { skill: m.skill, by: o })
    else if (m.skill === 'selfDestructMech') {
      const all = this.from(o).flatMap((t) => this.boards[t].map((x) => [t, x.id] as const))
      for (const [t, x] of all) this.hit(t, x, { skill: m.skill, by: o })
    } else if (m.skill === 'cursedPuppet') this.give(o, this.next(o), m.skill)
  }

  // The end.

  /** The playing cards seat s holds: what it must play out to win, and pays for if it loses (skill cards do not count). */
  cardsLeft(s: number) {
    return this.hands[s].filter((c) => !isSkill(c)).length
  }

  /** A hand has no playing cards left: its player wins (the first from seat s round, if more than one has). True if the deal is over. */
  private outs(s: number) {
    if (this.phase !== 'play') return true
    const winner = this.from(s).find((t) => !this.cardsLeft(t))
    if (winner === undefined) return false
    this.finish(winner)
    return true
  }

  private finish(winner: number) {
    const left = this.hands.map((_, s) => this.cardsLeft(s))
    const isShutOut = this.hands.map((_, s) => s < this.size && s !== winner && !this.plays[s])
    const deltas = each(() => 0)
    for (const s of this.others(winner)) {
      const owed = this.stake * left[s] * (isShutOut[s] ? 2 : 1)
      const paid = Math.min(owed, this.chips[s] ?? Infinity)
      deltas[s] -= paid
      deltas[winner] += paid
    }
    this.chips = this.chips.map((c, s) => (c === null ? null : c + deltas[s]))
    this.result = { winner, times: this.times, left, isShutOut, deltas }
    this.phase = 'done'
    this.turn = -1
    this.hasCast = false
    this.hasLeeway = false
    this.first = winner
    this.emit('settle')
  }
}

/** A card face down: nothing of it but which it is on the table. */
const mask = (t: TableCard): TableCard => ({ card: { rank: 1, suit: 's', id: t.card.id }, up: false })

/**
 * The table as player `me` sees it (-1: someone watching): the other hands face down and in an order of their
 * own (by id, which tells nothing), the others' secrets unknown. Once the deal is over every hand is shown.
 */
export function hidden(snap: Snap, me: number): Snap {
  const open = snap.phase === 'done'
  return {
    ...snap,
    hands: snap.hands.map((h, s) => (s === me || open ? h : h.map(mask).sort((a, b) => a.card.id - b.card.id))),
    secrets: snap.secrets.map((list, s) => (s === me ? list : list.map(mask))),
  }
}

/** A step as player `me` sees it: which secret another set down is not said. */
export function hiddenEvent(e: TableEvent, me: number): TableEvent {
  const snap = hidden(e.snap, me)
  if (e.kind === 'hide' && e.note && e.note.seat !== me) return { kind: e.kind, snap, note: { seat: e.note.seat } }
  return e.note ? { kind: e.kind, snap, note: e.note } : { kind: e.kind, snap }
}
