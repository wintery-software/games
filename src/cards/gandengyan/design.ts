// A skill card taken apart (the card editor's): what it is, what it costs, and what it does, in the parts the
// table carries out (ability.ts). Its text is written from these, and its worth worked out: what it does in cards
// (a card an opponent draws is 1), times how likely it is to happen and how often, at a table of so many players.
// The likelihoods and how long a minion lives come from robot play (balance.ts).

import { abilityText, isRule, type Condition, type Rule, type Test, type Verb, type Who } from './ability'
import { SKILL_KEYS, SKILLS, type Rarity, type SkillCard, type SkillKey } from './skills'

/** A card as the editor holds it: a card of the deck's, but for how many copies, with the picture it borrows. */
export type Design = Omit<SkillCard, 'copies' | 'vfx'> & { picture: SkillKey }

/** The verbs worth a weight of their own, not reckoned in cards. */
export type Special = Rule | 'reverse' | 'passHands' | 'guard' | 'cancelPlay' | 'reflect'

const SPECIALS: readonly Verb[] = ['leeway', 'swapParity', 'swapCount', 'invertOrder', 'winnerDraws', 'allRules', 'reverse', 'passHands', 'guard', 'cancelPlay', 'reflect']

export const isSpecial = (v: Verb): v is Special => SPECIALS.includes(v)

/** The card's text, as its face shows it. */
export const designText = (d: Design) => abilityText(d)

/**
 * The rarity a card's doing suggests, by how unusual it is, not by its worth: one plain thing is common; with a
 * condition, or done again and again while a minion stands, rare; a rule changed, or a play or spell answered,
 * epic; the whole table changed (hands swapped or handed on, every paradox, every minion gone), legendary.
 */
export function suggestRarity(d: Pick<Design, 'verb' | 'timing' | 'condition'>): Rarity {
  if (d.verb === 'swapHands' || d.verb === 'passHands' || d.verb === 'allRules' || d.verb === 'destroy') return 'legendary'
  if (isRule(d.verb) || d.verb === 'reverse' || d.verb === 'cancelPlay' || d.verb === 'reflect') return 'epic'
  if (d.condition || d.timing === 'trickEnd' || d.timing === 'turnStart' || d.timing === 'always') return 'rare'
  return 'common'
}

// Worth.

/** What each thing is worth, in cards: an opponent's drawn card is 1. */
export type Weights = {
  /** A card an opponent draws. */
  draw: number
  /** A card fewer in your own hand (thrown away, handed on, not drawn). */
  shed: number
  /** A card more in your own hand. */
  burden: number
  /** A turn an opponent misses. */
  skip: number
  /** A point of damage to an opponent's minions. */
  damage: number
  /** An opponent's minions destroyed. */
  destroy: number
  /** An opponent's traps taken away. */
  removeTraps: number
  /** Hands swapped. */
  swapHands: number
  /** A point of a minion's health: a body that takes a strike. */
  health: number
  /** Energy a point of worth costs. */
  energy: number
  /** The special effects', each its own. */
  special: Record<Special, number>
}

export const WEIGHTS: Weights = {
  draw: 1,
  shed: 1.4,
  burden: 1.4,
  skip: 1.5,
  damage: 0.4,
  destroy: 1.2,
  removeTraps: 0.8,
  swapHands: 2.5,
  health: 0.3,
  energy: 1,
  special: {
    reverse: 0.8,
    leeway: 1.5,
    passHands: 2,
    guard: 1.5,
    cancelPlay: 4,
    reflect: 3,
    swapParity: 0.8,
    swapCount: 0.8,
    invertOrder: 2.5,
    winnerDraws: 3,
    allRules: 5,
  },
}

/** What robot play measured at one size of table (balance.ts). */
export type Measures = {
  size: number
  deals: number
  /** How often a play passes this test (a turn, for a pass). */
  rate: Record<Test, number>
  /** By a minion's health: its player's turns it lives, the tricks it lives, how likely it dies before the deal ends. */
  life: Record<number, { turns: number; tricks: number; dies: number }>
  /** A trap's player's turns from setting it till the deal ends. */
  trapTurns: number
  /** Each card as the robots played it: casts a deal, and how often its caster won that deal. */
  cards: Partial<Record<SkillKey, { casts: number; wins: number }>>
}

/** A minion's life at a health no robot played: the nearest measured, stretched by health. */
export function lifeOf(m: Measures, hp: number) {
  const known = Object.keys(m.life).map(Number).sort((a, b) => a - b)
  if (!known.length) return { turns: 1 + hp, tricks: 1 + hp * 0.7, dies: 0.6 }
  if (m.life[hp]) return m.life[hp]
  const near = known.reduce((a, b) => (Math.abs(b - hp) < Math.abs(a - hp) ? b : a))
  const k = hp / near
  const at = m.life[near]
  return { turns: at.turns * k, tricks: at.tricks * k, dies: Math.max(0.05, at.dies / k) }
}

/** How many players an effect lands on, and on how many of them for good (an opponent) and for ill (you). */
function landing(who: Who, size: number) {
  if (who === 'allOpponents') return { foes: size - 1, self: 0 }
  if (who === 'allPlayers') return { foes: size - 1, self: 1 }
  if (who === 'you') return { foes: 0, self: 1 }
  return { foes: 1, self: 0 }
}

/** What it does once, in cards. */
export function effectWorth(d: Pick<Design, 'verb' | 'who' | 'n'>, w: Weights, size: number) {
  const { foes, self } = landing(d.who, size)
  switch (d.verb) {
    case 'draw':
      return d.n * (foes * w.draw - self * w.burden)
    case 'discardLowest':
      return d.n * w.shed
    case 'noDraw':
      return w.shed
    case 'skip':
      return foes * w.skip - self * w.skip
    case 'give':
      return d.n * (w.shed + foes * w.draw * 0.5)
    case 'damage':
      return d.n * (foes - self) * w.damage
    case 'destroy':
      return (foes - self) * w.destroy
    case 'removeTraps':
      return foes * w.removeTraps
    case 'swapHands':
      return w.swapHands
    default:
      return isSpecial(d.verb) ? w.special[d.verb] : 0
  }
}

/** How likely a condition is met at a chance: the test's own rate, over all the players it watches. */
function chances(c: Condition, size: number) {
  return c.who === 'anyOpponent' ? size - 1 : 1
}

/** How likely a player's turn passes the test: a pass, or a play (a turn not passed) that passes it. */
export function chanceOf(test: Test, m: Measures) {
  const pass = m.rate.pass ?? 0
  if (test === 'pass' || test === 'targeted') return m.rate[test] ?? 0
  return (m.rate[test] ?? 0) * (1 - pass)
}

/** How many times it acts, as expected. */
export function times(d: Design, m: Measures) {
  const life = lifeOf(m, d.hp ?? 1)
  const p = d.condition ? chanceOf(d.condition.test, m) : 1
  const k = d.condition ? chances(d.condition, m.size) : 1
  switch (d.timing) {
    case 'cast':
      return 1
    case 'trickEnd':
      return life.tricks
    case 'turnStart':
      return life.turns
    case 'lastWords':
      return life.dies
    case 'always':
      return 1
    case 'when':
      if (!d.condition) return 1
      // A trap once, if it ever comes; a minion each time.
      return d.kind === 'secret' ? 1 - (1 - p) ** (k * m.trapTurns) : life.turns * k * p
  }
}

export type Worth = { once: number; times: number; body: number; total: number; cost: number }

/** Its worth in cards, and the cost that is fair for it. */
export function worth(d: Design, w: Weights, m: Measures): Worth {
  const once = effectWorth(d, w, m.size)
  const t = times(d, m)
  const body = d.kind === 'minion' ? (d.hp ?? 0) * w.health : 0
  const total = once * t + body
  return { once, times: t, body, total, cost: Math.max(0, Math.min(10, Math.round(total * w.energy))) }
}

// The cards there are, as the editor holds them.

export const DESIGNS = Object.fromEntries(
  SKILL_KEYS.map((k) => {
    const { copies: _, text: __, vfx: ___, ...card } = SKILLS[k]
    return [k, { ...card, picture: k }]
  }),
) as Record<SkillKey, Design>

/** A new card to start from. */
export const BLANK: Design = { name: '新卡牌', kind: 'spell', rarity: 'common', cost: 2, timing: 'cast', verb: 'draw', who: 'next', n: 1, picture: SKILL_KEYS[0] }
