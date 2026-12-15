// A skill card taken apart (the card editor's): when it acts, on what condition, what it does, to whom and how
// many times. From these its text is written, in the terms of skills.ts, and its worth worked out: what it does
// in cards (a card an opponent draws is 1), times how likely it is to happen and how often, at a table of so
// many players. The likelihoods and how long a minion lives come from robot play (balance.ts).

import { SKILL_KEYS, SKILLS, type Rarity, type SkillKey, type SkillKind } from './skills'

/** When it acts: cast (a spell), each trick's end, its player's turn's start, as it dies, or when a condition holds. */
export type Timing = 'cast' | 'trickEnd' | 'turnStart' | 'lastWords' | 'when'

/** Whom: 下家, 上家, 任一对手 (in a condition), 所有对手, 所有玩家, 你, 其 (the player in the condition). */
export type Who = 'next' | 'prev' | 'anyOpponent' | 'allOpponents' | 'allPlayers' | 'you' | 'them'

/** What a condition tests of a play (or of a turn: a pass). */
export type Test =
  | 'single' | 'pair' | 'straight' | 'pairs' | 'bomb' | 'run'
  | 'odd' | 'even' | 'prime' | 'composite' | 'royal'
  | 'oddCount' | 'evenCount'
  | 'pass' | 'lastOne'

export type Condition = { who: 'next' | 'prev' | 'anyOpponent' | 'you'; test: Test }

/** What it does. The last ones are a card's own and written as it is (SPECIALS). */
export type Verb =
  | 'draw' | 'discardLowest' | 'skip' | 'give' | 'damage' | 'destroy' | 'removeTraps' | 'swapHands' | 'noDraw'
  | Special

export type Special =
  | 'reverse' | 'leeway' | 'passHands' | 'guard' | 'nullifyBomb' | 'reflect'
  | 'parityParadox' | 'countParadox' | 'orderParadox' | 'causeParadox' | 'allParadox'

export type Design = {
  name: string
  kind: SkillKind
  rarity: Rarity
  cost: number
  hp?: number
  timing: Timing
  condition?: Condition
  verb: Verb
  who: Who
  n: number
  /** A spell's: till its caster's next turn. */
  isLasting?: boolean
  picture: SkillKey
}

export const TIMING_NAME: Record<Timing, string> = { cast: '施放时', trickEnd: '每轮结束时', turnStart: '你的回合开始时', lastWords: '遗言', when: '条件满足时' }

export const WHO_NAME: Record<Who, string> = { next: '下家', prev: '上家', anyOpponent: '任一对手', allOpponents: '所有对手', allPlayers: '所有玩家', you: '你', them: '其' }

export const TEST_NAME: Record<Test, string> = {
  single: '牌型为单张', pair: '牌型为对子', straight: '牌型为顺子', pairs: '牌型为连对', bomb: '牌型为炸弹', run: '牌型为顺子或连对',
  odd: '点数为奇数', even: '点数为偶数', prime: '点数为质数', composite: '点数为合数', royal: '最大牌为 J、Q 或 K',
  oddCount: '张数为单数', evenCount: '张数为双数',
  pass: '过牌', lastOne: '出牌后仅剩 1 张扑克牌',
}

/** The tests of a play's own (written 你的…); the others are of what a player does (你过牌). */
const OF_PLAY = new Set<Test>(['single', 'pair', 'straight', 'pairs', 'bomb', 'run', 'odd', 'even', 'prime', 'composite', 'royal', 'oddCount', 'evenCount'])

export const VERB_NAME: Record<Verb, string> = {
  draw: '摸牌', discardLowest: '弃置最小的扑克牌', skip: '跳过下回合', give: '交出随机手牌', damage: '伤害召唤物', destroy: '消灭召唤物',
  removeTraps: '移除陷阱', swapHands: '交换手牌', noDraw: '不摸牌',
  reverse: '反转出牌顺序', leeway: '跟牌只需更大', passHands: '手牌交予下家', guard: '代替承受伤害', nullifyBomb: '炸弹无效',
  reflect: '技能反射', parityParadox: '奇偶互换', countParadox: '单双互换', orderParadox: '跟牌须小一级', causeParadox: '仅赢家摸牌', allParadox: '所有悖论',
}

/** The verbs that take a number (of cards, of damage). */
export const COUNTED = new Set<Verb>(['draw', 'discardLowest', 'give', 'damage'])

/** The special verbs' own words (without the closing stop). */
const SPECIAL_TEXT: Record<Special, string> = {
  reverse: '反转出牌顺序。双人对局时，下家跳过下回合',
  leeway: '本回合跟牌只需同牌型且更大',
  passHands: '所有玩家将手牌交予下家',
  guard: '代替己方其他召唤物承受伤害',
  nullifyBomb: '该手牌无效并退回其手中，视为过牌',
  reflect: '改为对其自身生效',
  parityParadox: '点数的奇数与偶数互换',
  countParadox: '张数的单数与双数互换',
  orderParadox: '跟牌须为同牌型且小一级',
  causeParadox: '每轮结束时，本轮赢家摸 2 张牌，其他玩家不摸牌',
  allParadox: '所有悖论同时生效',
}

export const isSpecial = (v: Verb): v is Special => v in SPECIAL_TEXT

/** A condition in words: 下家牌型为单张, 你的牌型为对子, 下家过牌. */
export function conditionText(c: Condition) {
  const who = c.who === 'you' ? (OF_PLAY.has(c.test) ? '你的' : '你') : WHO_NAME[c.who]
  return who + TEST_NAME[c.test]
}

/** What it does, in words. */
export function effectText(d: Pick<Design, 'verb' | 'who' | 'n'>) {
  const { verb, who, n } = d
  if (isSpecial(verb)) return SPECIAL_TEXT[verb]
  const many = who === 'allOpponents' || who === 'allPlayers'
  const whom = WHO_NAME[who]
  switch (verb) {
    case 'draw':
      return `${whom}${many ? '各' : ''}摸 ${n} 张牌`
    case 'discardLowest':
      return `弃置最小的 ${n} 张扑克牌`
    case 'skip':
      return `${whom}跳过下回合`
    case 'give':
      return `将随机 ${n} 张手牌交予${whom}`
    case 'damage':
      return who === 'allPlayers' ? `对所有召唤物造成 ${n} 点伤害` : `对${whom}的召唤物造成 ${n} 点伤害`
    case 'destroy':
      return who === 'allPlayers' ? '消灭所有召唤物' : `消灭${whom}的召唤物`
    case 'removeTraps':
      return `移除${whom}的陷阱`
    case 'swapHands':
      return `与${whom}交换手牌`
    case 'noDraw':
      return `${whom}不摸牌`
  }
}

/** The card's text, as its face shows it. */
export function designText(d: Design) {
  const effect = effectText(d)
  if (d.verb === 'reflect') return `上家的技能牌以你为目标时，${effect}。`
  switch (d.timing) {
    case 'cast':
      return d.isLasting ? `直到你的下一回合，${effect}。` : `${effect}。`
    case 'trickEnd':
      return `每轮结束时，${effect}。`
    case 'turnStart':
      return `你的回合开始时，${effect}。`
    case 'lastWords':
      return `遗言 ${effect}。`
    case 'when': {
      // (A lasting effect with no condition: 铁壁守卫.)
      if (!d.condition) return `${effect}。`
      const c = conditionText(d.condition)
      // A Latin letter at its end keeps a space before 时 (… J、Q 或 K 时).
      return `${c}${/[A-Z0-9]$/.test(c) ? ' ' : ''}时，${effect}。`
    }
  }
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
    nullifyBomb: 4,
    reflect: 3,
    parityParadox: 0.8,
    countParadox: 0.8,
    orderParadox: 2.5,
    causeParadox: 3,
    allParadox: 5,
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
      return w.special[d.verb]
  }
}

/** How likely a condition is met at a chance: the test's own rate, over all the players it watches. */
function chances(c: Condition, size: number) {
  return c.who === 'anyOpponent' ? size - 1 : 1
}

/** How likely a player's turn passes the test: a pass, or a play (a turn not passed) that passes it. */
export function chanceOf(test: Test, m: Measures) {
  const pass = m.rate.pass ?? 0
  return test === 'pass' ? pass : (m.rate[test] ?? 0) * (1 - pass)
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
    case 'when':
      // (With no condition, it stands as long as it is there: once.)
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

// The cards there are, taken apart the same way.

const card = (picture: SkillKey, d: Omit<Design, 'name' | 'kind' | 'rarity' | 'cost' | 'hp' | 'picture' | 'n'> & { n?: number }): Design => {
  const s = SKILLS[picture]
  return { name: s.name, kind: s.kind, rarity: s.rarity, cost: s.cost, ...(s.hp ? { hp: s.hp } : {}), picture, n: 1, ...d }
}

export const DESIGNS: Record<SkillKey, Design> = {
  overload: card('overload', { timing: 'cast', verb: 'draw', who: 'next', n: 2 }),
  shadowShift: card('shadowShift', { timing: 'cast', verb: 'give', who: 'next' }),
  rewind: card('rewind', { timing: 'cast', verb: 'reverse', who: 'you' }),
  frostNova: card('frostNova', { timing: 'cast', verb: 'skip', who: 'next' }),
  lawBreak: card('lawBreak', { timing: 'cast', verb: 'leeway', who: 'you' }),
  arcaneBlast: card('arcaneBlast', { timing: 'cast', verb: 'damage', who: 'allOpponents' }),
  trueSight: card('trueSight', { timing: 'cast', verb: 'removeTraps', who: 'allOpponents' }),
  chaosVortex: card('chaosVortex', { timing: 'cast', verb: 'passHands', who: 'allPlayers' }),
  sacrifice: card('sacrifice', { timing: 'cast', verb: 'discardLowest', who: 'you', n: 2 }),
  doomsday: card('doomsday', { timing: 'cast', verb: 'destroy', who: 'allOpponents' }),
  soulSwap: card('soulSwap', { timing: 'cast', verb: 'swapHands', who: 'next' }),
  wraith: card('wraith', { timing: 'lastWords', verb: 'draw', who: 'allPlayers' }),
  ironGuard: card('ironGuard', { timing: 'when', verb: 'guard', who: 'you' }),
  stalker: card('stalker', { timing: 'when', condition: { who: 'next', test: 'pass' }, verb: 'draw', who: 'them' }),
  echoGolem: card('echoGolem', { timing: 'when', condition: { who: 'you', test: 'pair' }, verb: 'draw', who: 'next' }),
  scavenger: card('scavenger', { timing: 'trickEnd', verb: 'discardLowest', who: 'you' }),
  shadowWalker: card('shadowWalker', { timing: 'trickEnd', verb: 'noDraw', who: 'you' }),
  selfDestructMech: card('selfDestructMech', { timing: 'lastWords', verb: 'damage', who: 'allPlayers' }),
  cursedPuppet: card('cursedPuppet', { timing: 'lastWords', verb: 'give', who: 'next' }),
  abyssLord: card('abyssLord', { timing: 'turnStart', verb: 'draw', who: 'allOpponents' }),
  snipe: card('snipe', { timing: 'when', condition: { who: 'next', test: 'single' }, verb: 'draw', who: 'them', n: 2 }),
  oddCurse: card('oddCurse', { timing: 'when', condition: { who: 'next', test: 'odd' }, verb: 'draw', who: 'them' }),
  absoluteDefense: card('absoluteDefense', { timing: 'when', condition: { who: 'anyOpponent', test: 'bomb' }, verb: 'nullifyBomb', who: 'them' }),
  mirror: card('mirror', { timing: 'when', verb: 'reflect', who: 'prev' }),
  deathTrap: card('deathTrap', { timing: 'when', condition: { who: 'anyOpponent', test: 'lastOne' }, verb: 'draw', who: 'them', n: 2 }),
  evenCurse: card('evenCurse', { timing: 'when', condition: { who: 'next', test: 'even' }, verb: 'draw', who: 'them' }),
  singleCurse: card('singleCurse', { timing: 'when', condition: { who: 'next', test: 'oddCount' }, verb: 'draw', who: 'them' }),
  doubleCurse: card('doubleCurse', { timing: 'when', condition: { who: 'next', test: 'evenCount' }, verb: 'draw', who: 'them', n: 2 }),
  primeCurse: card('primeCurse', { timing: 'when', condition: { who: 'next', test: 'prime' }, verb: 'draw', who: 'them', n: 2 }),
  compositeCurse: card('compositeCurse', { timing: 'when', condition: { who: 'next', test: 'composite' }, verb: 'draw', who: 'them', n: 2 }),
  royalCurse: card('royalCurse', { timing: 'when', condition: { who: 'anyOpponent', test: 'royal' }, verb: 'draw', who: 'them', n: 2 }),
  runCurse: card('runCurse', { timing: 'when', condition: { who: 'anyOpponent', test: 'run' }, verb: 'draw', who: 'them', n: 3 }),
  parityParadox: card('parityParadox', { timing: 'cast', isLasting: true, verb: 'parityParadox', who: 'allPlayers' }),
  countParadox: card('countParadox', { timing: 'cast', isLasting: true, verb: 'countParadox', who: 'allPlayers' }),
  orderParadox: card('orderParadox', { timing: 'cast', isLasting: true, verb: 'orderParadox', who: 'allPlayers' }),
  causeParadox: card('causeParadox', { timing: 'cast', isLasting: true, verb: 'causeParadox', who: 'allPlayers' }),
  allParadox: card('allParadox', { timing: 'cast', isLasting: true, verb: 'allParadox', who: 'allPlayers' }),
}

/** A new card to start from. */
export const BLANK: Design = { name: '新卡牌', kind: 'spell', rarity: 'common', cost: 2, timing: 'cast', verb: 'draw', who: 'next', n: 1, picture: SKILL_KEYS[0] }
