// Gan deng yan (干瞪眼) with skill cards: two decks and their four jokers, and the skill cards (skills.ts)
// shuffled in with them; or the classic game (isClassic), the two decks alone. Two to four players, five cards each and a sixth for whoever leads first. The first out
// of cards wins.
//
// The plays: a single, a pair, a straight (three or more in a row), pairs in a row (two or more), and a bomb
// (three or more of a kind: the more cards the higher, then the higher card). 3 is lowest, then up to K, A and
// 2; a 2 goes in no run. The jokers are wild, and never played alone. A play is beaten only by the same kind
// and size exactly one higher (a 6 on a 5), by a 2 (on a single or a pair), or by a bomb. Play goes round, each
// player beating the last play or passing, and drawing a card as they pass; once the others have all passed, the
// trick is over: its cards are swept away, and the winner draws a card and leads anew, any kind.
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
// What a skill card does is data (skills.ts, in the parts of ability.ts), and the table carries out the parts:
// when they act (cast, before a turn, after a turn, a minion's death, a play or a pass that meets a condition),
// whom they reach and what they do. No card has a line of its own here; a new effect is a new verb, done for
// every card that names it.
//
// As doudizhu/game.ts does, every move changes the table at once and logs each step with a snapshot of the table
// after it, for the room to play back one step at a time.

import { JOKERS, RANKS, SUITS, type Card } from '../deck'
import { seeded } from '../../shared/random'
import { ALL_RULES, ALL_RULES_DRAW, ANSWERS, isAimed, isRule, type Condition, type Test, type Timing, type Verb, type Who } from './ability'
import { currentSkills, ENERGY_MAX, skillInfos, SKILLS, SKILL_KEYS, type SkillInfo, type SkillKey, type SkillSet } from './skills'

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

/** A skill card played: whose, which card (its id), and its number among the deal's. */
export type Recent = { n: number; seat: number; id: number; skill: SkillKey }
/** How many of them are told. */
export const RECENT = 5

/** The table as it is: what the room draws. */
export type Snap = {
  phase: Phase
  /** How many seats play (2 to SEATS): the first `size` of them. */
  size: number
  /** Each seat's hand: its playing cards, largest first, then its skill cards. */
  hands: TableCard[][]
  /** How many cards are left to draw. */
  deck: number
  /** The cards discarded, face up, the last on top. */
  pile: Piece[]
  /** Each seat's last play this trick (null: nothing yet). */
  played: (Played | null)[]
  /** Each seat's minions, the first to come first. */
  boards: Minion[][]
  /** Each seat's secrets, face down. */
  secrets: TableCard[][]
  /** A skill card shown to all for this step: a spell as it is cast, a secret as it springs. */
  shown: { seat: number; card: Skill } | null
  /** A play on its way out of its player's hand, that a trap has been sprung by: on the table once the trap has had its say, or back in the hand. */
  thrown?: { seat: number; cards: Card[] } | null
  /** The skill cards played last this deal (spells, minions, traps sprung), the newest first. */
  recent: Recent[]
  /** Which way play goes round the seats. */
  dir: 1 | -1
  /** Whose move it is (-1: nobody's). */
  turn: number
  /** The seat whose play is to be beaten (-1: whoever is to move leads, any kind). */
  lead: number
  /** The player to move has cast a skill card this turn. */
  hasCast: boolean
  /** The cards whose rules are in force: for the turn they were cast in, or till their caster's next. */
  inForce: SkillKey[]
  /** Who cast each of them (as inForce). */
  inForceCasters?: number[]
  /** How many of its coming turns each seat misses; and the card that each of them is missed for, the next first. */
  skips: number[]
  skippedBy?: SkillKey[][]
  /** Each seat's energy, to cast skill cards with: one for each play it made this deal and one for each card it drew, less what it spent. */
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
 * swept away (`sweep`), a card's rule or reversal over (`expire`), the discards shuffled to draw from again
 * (`shuffle`), and the end (`settle`).
 */
export type EventKind = 'seat' | 'size' | 'clear' | 'deal' | 'cast' | 'hide' | 'reveal' | 'effect' | 'expire' | 'throw' | 'play' | 'pass' | 'skip' | 'draw' | 'give' | 'discard' | 'hit' | 'die' | 'sweep' | 'shuffle' | 'turn' | 'settle'

/** Whom a step happened to (`seat`), the skill card behind it (`skill`, and its id, `card`), whose card that was (`by`), and how many cards. */
export type Note = { seat: number; skill?: SkillKey; card?: number; by?: number; n?: number }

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

/** Two decks, their four jokers and the skill cards (none in the classic game), shuffled, the first to be drawn first: each card's id its place. */
export function newDeck(rnd: () => number, isClassic = false): Piece[] {
  const cards: Piece[] = []
  for (let d = 0; d < 2; d++) {
    for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit, id: 0 })
    for (const j of JOKERS) cards.push({ ...j, id: 0 })
  }
  if (!isClassic) for (const skill of SKILL_KEYS) for (let i = 0; i < SKILLS[skill].copies; i++) cards.push({ skill, id: 0 })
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

/**
 * The rules in force: a play beats another by being any higher one of its kind (`isLoose`), or one lower, not
 * higher (`isInverted`); a play's points read odd for even (`isParitySwapped`), its number of cards odd for even
 * (`isCountSwapped`); only a trick's winner draws, so many, in their next 摸牌阶段 (`winnerDraws`).
 */
export type Rule = { isLoose?: boolean; isInverted?: boolean; isParitySwapped?: boolean; isCountSwapped?: boolean; winnerDraws?: number }

/** A seat's hand is frozen over: a turn it is to miss is missed for a card of ice. */
export const isFrozen = (t: Pick<Snap, 'phase' | 'skippedBy'>, s: number) => t.phase === 'play' && !!t.skippedBy?.[s]?.some((k) => SKILLS[k].vfx.kind === 'frost')

/** The rules the cards in force make, at a table or in a snap of it. */
export function ruleOf(t: { inForce?: readonly SkillKey[] }, skills: Record<SkillKey, SkillInfo> = SKILLS): Rule {
  const rule: Rule = {}
  for (const k of t.inForce ?? []) {
    const { verb, n } = skills[k]
    for (const v of verb === 'allRules' ? ALL_RULES : [verb]) {
      if (v === 'leeway') rule.isLoose = true
      else if (v === 'swapParity') rule.isParitySwapped = true
      else if (v === 'swapCount') rule.isCountSwapped = true
      else if (v === 'invertOrder') rule.isInverted = true
      else if (v === 'winnerDraws') rule.winnerDraws = Math.max(rule.winnerDraws ?? 0, verb === 'allRules' ? ALL_RULES_DRAW : n)
    }
  }
  return rule
}

/** Whether play `a` beats play `b` under these rules. */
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

/** What a player just did, for a card's condition to test: a play (and the playing cards it left them), a pass, or a spell they aimed at someone. */
export type Act = { seat: number; play?: { combo: Combo; count: number; left: number }; isPass?: boolean; isAiming?: boolean }

/** Whether an act passes a condition's test, under these rules. */
export function passes(test: Test, act: Act, rule: Rule = {}) {
  if (test === 'pass') return !!act.isPass
  if (test === 'targeted') return !!act.isAiming
  const p = act.play
  if (!p) return false
  const points = pointsOf(p.combo.top)
  const isOddPoints = isOdd(p.combo.top) !== !!rule.isParitySwapped
  const isOddCount = p.count % 2 === 1 !== !!rule.isCountSwapped
  switch (test) {
    case 'run':
      return p.combo.kind === 'straight' || p.combo.kind === 'pairs'
    case 'odd':
      return isOddPoints
    case 'even':
      return !isOddPoints
    case 'prime':
      return PRIMES.has(points)
    case 'composite':
      return COMPOSITES.has(points)
    case 'royal':
      return points >= 11 && points <= 13
    case 'oddCount':
      return isOddCount
    case 'evenCount':
      return !isOddCount
    case 'lastOne':
      return p.left === 1
    default:
      return p.combo.kind === test
  }
}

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
  inForce: InForce[]
  /** The seats that draw nothing in their next 摸牌阶段. */
  spared: number[]
  /** The cards each seat draws in its next 摸牌阶段: one for each turn it did not play over a play. */
  owed?: number[]
  skips: number[]
  skippedBy: SkillKey[][]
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
  recent: Recent[]
  /** The id the next card shuffled back into the deck is given. */
  nextId: number
  /** The skill cards as this deal plays them, held from its deal on (see SkillSet; none kept by a table from before). */
  skills?: SkillSet
  /** The classic game: no skill cards in the deck. */
  isClassic?: boolean
}

/** A card's rule in force, and till when: the end of the turn it was cast in, or, lasting, its caster's next turn. */
export type InForce = {
  skill: SkillKey
  caster: number
  isLasting: boolean
}

export type TableOptions = {
  rnd?: () => number
  /** A deck of the engine's own making, for tests (the first to be drawn first): called for each deal. */
  deck?: () => Piece[]
  /** The classic game: no skill cards in the deck. */
  isClassic?: boolean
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
  inForce: InForce[] = []
  spared: number[] = []
  owed: number[] = each(() => 0)
  skips: number[] = each(() => 0)
  skippedBy: SkillKey[][] = each(() => [])
  energy: number[] = each(() => 0)
  times = 1
  chips: (number | null)[] = each(() => null)
  result: Result | null = null
  first = -1
  plays: number[] = each(() => 0)
  stall = 0
  nextId = 0
  recent: Recent[] = []
  private shown: Snap['shown'] = null
  private thrown: { seat: number; cards: Card[] } | null = null
  private log: TableEvent[] = []
  private rnd: () => number
  private makeDeck: () => Piece[]
  skills?: SkillSet
  isClassic = false
  /** Those cards with their text (as SKILLS). */
  private info: Record<SkillKey, SkillInfo> = SKILLS

  constructor(o: TableOptions = {}, state?: TableState) {
    this.rnd = o.rnd ?? seeded(Date.now())
    this.isClassic = !!o.isClassic
    this.makeDeck = o.deck ?? (() => newDeck(this.rnd, this.isClassic))
    if (state) Object.assign(this, structuredClone(state))
    // (A table kept from before there was energy.)
    this.energy ??= each(() => 0)
    this.inForce ??= []
    this.spared ??= []
    this.owed ??= each(() => 0)
    this.skippedBy ??= each(() => [])
    this.recent ??= []
    // (A table kept from before the timings were named for the 阶段: turnStart, turnEnd.)
    const was: Record<string, Timing> = { turnStart: 'beforeDraw', turnEnd: 'afterPlay' }
    for (const c of Object.values(this.skills ?? {})) c.timing = was[c.timing] ?? c.timing
    this.info = skillInfos(this.skills)
  }

  /** This deal played with these cards instead (the card manager's preview, its stand-ins made plain). */
  setSkills(set: SkillSet) {
    this.skills = set
    this.info = skillInfos(set)
  }

  /** A skill card as this deal plays it. */
  card(k: SkillKey): SkillInfo {
    return this.info[k]
  }

  state(): TableState {
    const { phase, size, hands, deck, pile, played, boards, secrets, dir, turn, lead, hasCast, inForce, spared, owed, skips, skippedBy, energy, times, chips, result, first, plays, stall, nextId, skills, recent, isClassic } = this
    return structuredClone({ phase, size, hands, deck, pile, played, boards, secrets, dir, turn, lead, hasCast, inForce, spared, owed, skips, skippedBy, energy, times, chips, result, first, plays, stall, nextId, skills, recent, isClassic })
  }

  snap(): Snap {
    return structuredClone({
      phase: this.phase,
      size: this.size,
      hands: this.hands.map((h) => h.map((card) => ({ card, up: true }))),
      deck: this.deck.length,
      pile: this.pile,
      played: this.played,
      boards: this.boards,
      secrets: this.secrets.map((list) => list.map((card) => ({ card, up: false }))),
      shown: this.shown,
      recent: this.recent,
      thrown: this.thrown,
      dir: this.dir,
      turn: this.turn,
      lead: this.lead,
      hasCast: this.hasCast,
      inForce: this.inForce.map((e) => e.skill),
      inForceCasters: this.inForce.map((e) => e.caster),
      skips: this.skips,
      skippedBy: this.skippedBy,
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

  /** The rules in force now. */
  get rule(): Rule {
    return ruleOf({ inForce: this.inForce.map((e) => e.skill) }, this.info)
  }

  /** The play to beat now, if any. */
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
    this.inForce = []
    this.spared = []
    this.owed = each(() => 0)
    this.skips = each(() => 0)
    this.skippedBy = each(() => [])
    this.energy = each(() => 0)
    this.times = 1
    this.result = null
    this.plays = each(() => 0)
    this.stall = 0
    this.recent = []
  }

  /** A skill card played, for all to know. */
  private told(seat: number, { id, skill }: Skill) {
    this.recent = [{ n: (this.recent[0]?.n ?? 0) + 1, seat, id, skill }, ...this.recent].slice(0, RECENT)
  }

  /**
   * Shuffles and deals: five each, one at a time, and a sixth to whoever leads (the last deal's winner; at random the
   * first time). Only playing cards are dealt: the skill cards met on the way are set aside and shuffled back into
   * what is left, to be drawn (a hand dealt all skill cards would have nothing to play).
   */
  deal() {
    if (this.phase === 'done') this.clear()
    if (this.phase !== 'wait') return false
    // The skill cards as they stand now, for the whole of this deal (none in the classic game).
    this.skills = this.isClassic ? undefined : currentSkills()
    this.info = skillInfos(this.skills)
    const deck = this.makeDeck()
    this.nextId = Math.max(-1, ...deck.map((c) => c.id)) + 1
    this.deck = deck.reverse()
    this.first = this.first < 0 || this.first >= this.size ? Math.floor(this.rnd() * this.size) : this.first
    const seats = this.from(this.first)
    const aside: Piece[] = []
    const next = () => {
      for (;;) {
        const c = this.deck.pop()!
        if (!isSkill(c)) return c
        aside.push(c)
      }
    }
    for (let i = 0; i < HAND; i++) for (const s of seats) this.hands[s].push(next())
    this.hands[this.first].push(next())
    for (const c of aside) this.deck.splice(Math.floor(this.rnd() * (this.deck.length + 1)), 0, c)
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
    if (!card || this.info[card.skill].cost > this.energy[s]) return false
    const kind = this.info[card.skill].kind
    if (kind === 'minion') return this.boards[s].length < BOARD
    if (kind === 'secret') return this.secrets[s].length < SECRETS && !this.has(s, card.skill)
    return true
  }

  /** Seat s casts the skill card with this id. */
  cast(s: number, id: number) {
    if (!this.canCast(s, id)) return false
    const card = this.skillOf(s, id)!
    const info = this.info[card.skill]
    this.hands[s] = this.hands[s].filter((c) => c.id !== id)
    this.hasCast = true
    this.energy[s] -= info.cost
    if (info.kind !== 'secret') this.told(s, card)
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
      this.act(card.skill, s, -1, card.id)
    }
    this.outs(s)
    return true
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
    const act: Act = { seat: s, play: { combo, count: cards.length, left: this.cardsLeft(s) - cards.length } }
    // Each trap it springs does so while the cards are on their way.
    const traps = this.from(s).flatMap((h) => this.secrets[h].filter((c) => this.holds(c.skill, h, act)).map((c) => ({ h, ...c })))
    const stop = traps.find((c) => this.info[c.skill].verb === 'cancelPlay')
    const sprung = stop ? [stop] : traps.filter((c) => !ANSWERS.includes(this.info[c.skill].verb))
    const hand = this.hands[s]
    this.hands[s] = hand.filter((c) => !ids.includes(c.id))
    if (sprung.length) {
      this.thrown = { seat: s, cards }
      this.emit('throw', { seat: s })
      for (const c of sprung) this.spring(c.h, c.skill)
      this.thrown = null
    }
    // One that has the play come to nothing: its cards kept, and the turn a pass.
    if (stop) {
      this.hands[s] = hand
      this.giveWay(s)
      return true
    }
    if (combo.kind === 'bomb') this.times *= 2
    this.clearPlayed(s)
    this.played[s] = { cards, combo }
    // A play is one energy, however many cards (a long run does not snowball).
    this.gain(s, 1)
    this.lead = s
    this.plays[s]++
    this.stall = 0
    this.emit('play', { seat: s })
    // A bomb strikes every minion of every other player.
    if (combo.kind === 'bomb') for (const o of this.others(s)) for (const m of [...this.boards[o]]) this.hit(o, m.id, { by: s })
    this.react(act, sprung)
    this.endTurn(s)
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
    // (A lead handed on, for want of a card to lead with, is no pass a card watches for.)
    if (this.lead >= 0) {
      this.react({ seat: s, isPass: true })
      // Not playing over a play is a card to draw in this seat's next 摸牌阶段 (none under a rule that only the winner draws).
      if (this.phase === 'play' && !this.rule.winnerDraws) this.owed[s]++
    }
    this.endTurn(s)
    if (this.outs(s)) return
    this.turn = this.next(s)
    this.arrive()
  }

  /** Seat s skips its next n 出牌阶段 more, for this card. */
  private miss(s: number, n: number, skill: SkillKey) {
    this.skips[s] += n
    for (let i = 0; i < n; i++) this.skippedBy[s].push(skill)
  }

  /**
   * The turn has come to a seat. A turn is four 阶段: 准备阶段 (the trick swept if it is round to whoever played
   * last, the rules its player cast ended, its minions' acts), 摸牌阶段 (what it is owed), 出牌阶段 (its move, told
   * by `turn`), 结束阶段 (endTurn). A skip (跳过出牌阶段) misses only the 出牌阶段: the seat draws, and its minions
   * act, as in any turn.
   */
  private arrive() {
    for (let guard = 0; guard < 64 && this.phase === 'play'; guard++) {
      const s = this.turn
      this.hasCast = false
      // The rules cast for a turn end with it.
      this.expire((e) => !e.isLasting)
      let bonus: { n: number; skill?: SkillKey } | null = null
      if (this.lead === s) {
        this.endTrick(s)
        if (this.phase !== 'play') return
        // Under a rule that only the winner draws: so many, in this turn's 摸牌阶段.
        const n = this.rule.winnerDraws
        const by = this.inForce.find((e) => this.info[e.skill].verb === 'winnerDraws' || this.info[e.skill].verb === 'allRules')
        if (n) bonus = { n, skill: by?.skill }
      }
      // The lasting rules its player cast end as their 准备阶段 comes round again.
      this.expire((e) => e.caster === s)
      // 准备阶段: what its minions do.
      for (const m of [...this.boards[s]]) if (this.info[m.skill].timing === 'beforeDraw') this.act(m.skill, s, -1, m.id)
      if (this.phase !== 'play') return
      this.drawPhase(s, bonus)
      if (this.phase !== 'play') return
      if (!this.skips[s]) {
        // 出牌阶段: whose move it is now, told last: every step before it was taken with the turn still where it was.
        this.emit('turn', { seat: s })
        return
      }
      // 出牌阶段 skipped; then its 结束阶段.
      this.skips[s]--
      this.skippedBy[s].shift()
      if (this.lead >= 0) {
        this.clearPlayed(s)
        this.played[s] = 'pass'
      }
      this.emit('skip', { seat: s })
      this.endTurn(s)
      if (this.outs(s)) return
      this.turn = this.next(s)
    }
  }

  /** Seat s's 摸牌阶段: the cards it is owed, and a winner's under a rule that only the winner draws; none at all if it is spared (跳过摸牌阶段). */
  private drawPhase(s: number, bonus: { n: number; skill?: SkillKey } | null) {
    const n = this.owed[s]
    this.owed[s] = 0
    if (this.spared.includes(s)) {
      this.spared = this.spared.filter((t) => t !== s)
      return
    }
    if (n) this.draw(s, n)
    if (bonus) this.draw(s, bonus.n, bonus.skill ? { skill: bonus.skill } : {})
  }

  /** Seat s's 结束阶段: what its minions do. */
  private endTurn(s: number) {
    if (this.phase !== 'play') return
    for (const m of [...this.boards[s]]) if (this.info[m.skill].timing === 'afterPlay') this.act(m.skill, s, -1, m.id)
  }

  /** The trick's cards swept away, and its winner strikes a minion of each other player, as the winner's turn starts. Nothing else happens at a trick's end. */
  private endTrick(winner: number) {
    for (let t = 0; t < SEATS; t++) this.clearPlayed(t)
    this.lead = -1
    this.emit('sweep', { seat: winner })
    for (const o of this.others(winner)) this.strike(o, { by: winner })
    this.outs(winner)
  }

  /** A seat's last play goes to the discards as it moves again. */
  private clearPlayed(s: number) {
    const p = this.played[s]
    if (p && p !== 'pass') this.pile.push(...p.cards)
    this.played[s] = null
  }

  // What the skill cards do: their parts (ability.ts), carried out.

  private has(s: number, skill: SkillKey) {
    return this.secrets[s].some((c) => c.skill === skill)
  }

  /** The cards in force that `isOver` picks taken out, each told (`expire`). */
  private expire(isOver: (e: InForce) => boolean) {
    const over = this.inForce.filter(isOver)
    if (!over.length) return
    this.inForce = this.inForce.filter((e) => !isOver(e))
    // A reversal of the order of play over: it goes the usual way again.
    if (over.some((e) => this.info[e.skill].verb === 'reverse')) this.dir = 1
    for (const e of over) this.emit('expire', { seat: e.caster, skill: e.skill })
  }

  /** Whether seat `actor` is whom a card of seat h's condition watches. */
  private watches(c: Condition, h: number, actor: number) {
    if (c.who === 'you') return actor === h
    if (actor === h) return false
    return c.who === 'next' ? actor === this.next(h) : c.who === 'prev' ? actor === this.prev(h) : true
  }

  /** Whether seat h's card's condition holds for this act. */
  private holds(skill: SkillKey, h: number, act: Act) {
    const { condition } = this.info[skill]
    return !!condition && this.watches(condition, h, act.seat) && passes(condition.test, act, this.rule)
  }

  /** The seats a card of seat o's reaches (`them`: the player its condition named). */
  targets(o: number, who: Who, them = -1): number[] {
    switch (who) {
      case 'next':
        return [this.next(o)]
      case 'prev':
        return [this.prev(o)]
      case 'allOpponents':
        return this.others(o)
      case 'allPlayers':
        return this.from(o)
      case 'you':
        return [o]
      case 'them':
        return them >= 0 ? [them] : []
      default:
        return []
    }
  }

  /** A trap of seat h's that answers this act with this verb, sprung: whether there was one. */
  private answer(h: number, act: Act, verb: Verb) {
    const trap = this.secrets[h].find((c) => this.info[c.skill].verb === verb && this.holds(c.skill, h, act))
    if (!trap) return false
    this.spring(h, trap.skill)
    return true
  }

  /** What the cards on the table do on a play or a pass: every minion whose condition it meets, and the traps it has `sprung`, from its player round. */
  private react(act: Act, sprung: readonly { h: number; id: number; skill: SkillKey }[] = []) {
    for (const h of this.from(act.seat)) {
      if (this.phase !== 'play') return
      for (const m of [...this.boards[h]]) if (this.info[m.skill].timing === 'when' && this.holds(m.skill, h, act)) this.act(m.skill, h, act.seat, m.id)
      for (const c of sprung) if (c.h === h) this.act(c.skill, h, act.seat, c.id)
    }
  }

  /** Seat o's card does what it does (`them`: the player its condition named; `card`: its id). */
  private act(skill: SkillKey, o: number, them = -1, card?: number) {
    if (this.phase !== 'play') return
    const a = this.info[skill]
    if (isRule(a.verb)) {
      // Each rule it makes is in force as the card that makes it alone would put it (all of them: the cards of each
      // rule it holds); cast again while in force, a rule lasts from this casting instead.
      const made = a.verb === 'allRules' ? SKILL_KEYS.filter((k) => this.info[k].isLasting && (ALL_RULES as readonly Verb[]).includes(this.info[k].verb)) : [skill]
      // (One after another, a step each: the page tells each as it comes.)
      for (const k of made) {
        this.inForce = [...this.inForce.filter((e) => e.skill !== k), { skill: k, caster: o, isLasting: !!this.info[k].isLasting }]
        this.emit('effect', { seat: o, skill, card })
      }
      return
    }
    switch (a.verb) {
      case 'reverse':
        // Till its caster's next turn. (Two at the table: the other misses a turn instead.)
        if (this.size === 2) this.miss(this.next(o), 1, skill)
        else {
          this.dir = this.dir === 1 ? -1 : 1
          this.inForce = [...this.inForce.filter((e) => e.skill !== skill), { skill, caster: o, isLasting: true }]
        }
        this.emit('effect', { seat: o, skill, card })
        // Turned round twice, it goes the usual way again.
        if (this.dir === 1) this.expire((e) => this.info[e.skill].verb === 'reverse')
        return
      case 'passHands': {
        // Each hand to the next of these players, the way play goes.
        const seats = this.targets(o, a.who, them)
        const held = seats.map((t) => this.hands[t])
        seats.forEach((t, k) => (this.hands[seats[(k + 1) % seats.length]] = sortHand(held[k])))
        this.emit('give', { seat: o, skill, card })
        return
      }
      case 'guard':
      case 'cancelPlay':
      case 'reflect':
        // (Done where they stand or answer: strike, play, and a spell aimed below.)
        return
    }
    for (const t of this.targets(o, a.who, them)) {
      let from = o
      let to = t
      // A spell aimed at one player may be turned back on its caster by a trap of theirs.
      if (isAimed(a) && to !== o && this.answer(to, { seat: o, isAiming: true }, 'reflect')) [from, to] = [to, from]
      const why = { skill, card, by: from }
      switch (a.verb) {
        case 'draw':
          this.draw(to, a.n, why)
          break
        case 'discardLowest':
          this.discardLowest(to, a.n, why)
          break
        case 'skip':
          this.miss(to, a.n, skill)
          this.emit('effect', { ...why, seat: to })
          break
        case 'give':
          this.give(from, to, a.n, why)
          break
        case 'damage':
          for (const m of [...this.boards[to]]) this.hit(to, m.id, why, a.n)
          break
        case 'destroy':
          for (const m of [...this.boards[to]]) this.hit(to, m.id, why, m.hp)
          break
        case 'removeTraps':
          for (const c of [...this.secrets[to]]) this.spring(to, c.skill, from)
          break
        case 'swapHands':
          if (from === to) break
          ;[this.hands[from], this.hands[to]] = [this.hands[to], this.hands[from]]
          this.emit('give', { ...why, seat: to })
          break
        case 'noDraw':
          if (!this.spared.includes(to)) this.spared.push(to)
          this.emit('effect', { ...why, seat: to })
          break
      }
    }
  }

  /** Seat o's secret turned up and gone (`by`: turned up by another's card, else sprung). */
  private spring(o: number, skill: SkillKey, by?: number) {
    const card = this.secrets[o].find((c) => c.skill === skill)
    if (!card) return
    this.secrets[o] = this.secrets[o].filter((c) => c !== card)
    if (by === undefined) this.told(o, card)
    this.shown = { seat: o, card }
    this.emit('reveal', by === undefined ? { seat: o, skill, card: card.id } : { seat: o, skill, card: card.id, by })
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
    // Each card drawn is one energy: whoever is made to draw has the more to answer with.
    this.gain(s, drew)
    this.emit('draw', { ...why, seat: s, n: drew })
    return drew
  }

  /** Seat s gains energy, up to ENERGY_MAX. */
  private gain(s: number, n: number) {
    // (The classic game has no skill cards to spend it on.)
    if (this.isClassic) return
    this.energy[s] = Math.min(ENERGY_MAX, this.energy[s] + n)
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

  /** n cards of `from`'s hand, any of them, handed to `to`. */
  private give(from: number, to: number, n: number, why: Omit<Note, 'seat' | 'n'>) {
    if (from === to) return
    const cards: Piece[] = []
    for (let k = 0; k < n && this.hands[from].length; k++) {
      const hand = this.hands[from]
      const card = hand[Math.floor(this.rnd() * hand.length)]
      this.hands[from] = hand.filter((c) => c !== card)
      cards.push(card)
    }
    if (!cards.length) return
    this.hands[to] = sortHand([...this.hands[to], ...cards])
    this.emit('give', { ...why, seat: to, by: from, n: cards.length })
  }

  /** Seat s's n lowest playing cards thrown away (a joker only if it has nothing else). */
  private discardLowest(s: number, n: number, why: Omit<Note, 'seat' | 'n'>) {
    const cards = sortCards(this.hands[s].filter((c): c is Card => !isSkill(c))).slice(-n)
    if (!cards.length) return
    this.hands[s] = this.hands[s].filter((c) => !cards.includes(c as Card))
    this.pile.push(...cards)
    this.emit('discard', { ...why, seat: s, n: cards.length })
  }

  /** One minion of seat o struck for 1: one that guards the others first, else the one that came first. */
  private strike(o: number, why: Omit<Note, 'seat' | 'n'> = {}) {
    const m = this.boards[o].find((x) => this.info[x.skill].verb === 'guard') ?? this.boards[o][0]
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
    if (this.info[m.skill].timing === 'lastWords') this.act(m.skill, o, -1, m.id)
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
    this.inForce = []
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
/**
 * The turns left to the i-th rule in force (as snap.inForce) that lasts till its caster's next turn, this one
 * counted: the turn it was cast in, every seat's (the whole round); the seat before its caster's, one; its caster's
 * come round again, none. Null: one that lasts only the turn it was cast in.
 */
export function turnsLeft(snap: Snap, i: number): number | null {
  const caster = snap.inForceCasters?.[i]
  const skill = snap.inForce[i]
  if (caster === undefined || !skill || !SKILLS[skill].isLasting || snap.turn < 0) return null
  const away = (((caster - snap.turn) * snap.dir) % snap.size + snap.size) % snap.size
  return away || (snap.hasCast ? snap.size : 0)
}

export function hidden(snap: Snap, me: number): Snap {
  const open = snap.phase === 'done'
  return {
    ...snap,
    hands: snap.hands.map((h, s) => (s === me || open ? h : h.map(mask).sort((a, b) => a.card.id - b.card.id))),
    secrets: snap.secrets.map((list, s) => (s === me ? list : list.map(mask))),
    // How many of another's cards are playing cards is theirs to know: only how many they hold.
    cardsLeft: snap.cardsLeft.map((n, s) => (s === me || open ? n : snap.hands[s].length)),
  }
}

/** A step as player `me` sees it: which secret another set down is not said. */
export function hiddenEvent(e: TableEvent, me: number): TableEvent {
  const snap = hidden(e.snap, me)
  if (e.kind === 'hide' && e.note && e.note.seat !== me) return { kind: e.kind, snap, note: { seat: e.note.seat } }
  return e.note ? { kind: e.kind, snap, note: e.note } : { kind: e.kind, snap }
}
