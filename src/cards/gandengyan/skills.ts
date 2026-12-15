// The skill cards shuffled into gan deng yan's deck (game.ts), each nothing but data: what it does is written in
// the parts of ability.ts, which the table carries out and its text is written from. A spell (技能) does
// its thing once and is gone; a minion (召唤物) stays in front of its player till its health runs out, with what it
// does while it stands, or as it goes (遗言); a secret (陷阱) lies face down in front of its
// player till what it waits for happens.
//
// Each costs energy (能量) to cast: a player gains one for each play they make and one for each card they draw. The better a card, the more
// it costs, and the rarer it is in the deck.
//
// The words a card's text uses, each for one thing only:
// - 扑克牌, 技能牌; 手牌 is both. 出牌: a play of playing cards (一手牌). 领出 leads, 跟牌 follows, 过牌 passes.
// - 牌型: 单张, 对子, 顺子, 连对, 炸弹. 张数: how many cards a play holds; 单数 / 双数 of it.
// - 大小: 3 lowest, then up to K, A, and 2 highest. 小一级 / 大一级: the next lower or higher. 最小的: by 大小.
// - 最大牌: a play's highest card by 大小. 点数: its 最大牌's number, A 1, J 11, Q 12, K 13, 2 2; 奇数 / 偶数 and
//   质数 / 合数 of it (1 is neither).
// - A player's 牌型, 张数, 最大牌 and 点数, with nothing more said, are those of the play they have just made.
// - 回合: one player's move. 轮: from a lead till all the others pass; its winner is 本轮赢家.
// - 下家, 上家, 任一对手 (whichever other player does what the text says), 所有对手 (each other player), 你;
//   其 for the player a text has named. 对手 is never written alone.

import { abilityText, type Ability } from './ability'

export type SkillKind = 'spell' | 'minion' | 'secret'

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'

export type SkillKey =
  | 'overload'
  | 'shadowShift'
  | 'rewind'
  | 'frostNova'
  | 'lawBreak'
  | 'arcaneBlast'
  | 'trueSight'
  | 'chaosVortex'
  | 'sacrifice'
  | 'doomsday'
  | 'soulSwap'
  | 'wraith'
  | 'ironGuard'
  | 'stalker'
  | 'echoGolem'
  | 'scavenger'
  | 'shadowWalker'
  | 'selfDestructMech'
  | 'cursedPuppet'
  | 'abyssLord'
  | 'snipe'
  | 'oddCurse'
  | 'absoluteDefense'
  | 'mirror'
  | 'deathTrap'
  | 'evenCurse'
  | 'singleCurse'
  | 'doubleCurse'
  | 'primeCurse'
  | 'compositeCurse'
  | 'royalCurse'
  | 'runCurse'
  | 'parityParadox'
  | 'countParadox'
  | 'orderParadox'
  | 'causeParadox'
  | 'allParadox'

/** A card as the deck holds it: what it is, what it costs, how many of it there are, and what it does (ability.ts). */
export type SkillCard = Ability & {
  kind: SkillKind
  name: string
  /** The energy it takes to cast. */
  cost: number
  rarity: Rarity
  /** How many of it the deck holds. */
  copies: number
  /** A minion's health. */
  hp?: number
}

/** A card with its text, written from what it does. */
export type SkillInfo = SkillCard & { text: string }

export const SKILL_KIND_NAME: Record<SkillKind, string> = { spell: '技能', minion: '召唤物', secret: '陷阱' }
export const RARITY_NAME: Record<Rarity, string> = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' }

/** The words a card's text may open with, for what a minion does as it goes (遗言): printed in bold. */
export const KEYWORDS = ['遗言'] as const

/** The values a card's text tests a play for (which 牌型, which 点数 or 张数, which way round): printed in bold. */
export const TERMS = ['单张', '对子', '顺子', '连对', '炸弹', '奇数', '偶数', '单数', '双数', '质数', '合数', '小一级', 'J', 'Q', 'K'] as const

/** The most energy a player may hold. */
export const ENERGY_MAX = 10

const CARDS: Record<SkillKey, SkillCard> = {
  overload: { kind: 'spell', name: '过载', cost: 2, rarity: 'common', copies: 4, timing: 'cast', verb: 'draw', who: 'next', n: 2 },
  shadowShift: { kind: 'spell', name: '暗影转嫁', cost: 1, rarity: 'common', copies: 4, timing: 'cast', verb: 'give', who: 'next', n: 1 },
  rewind: { kind: 'spell', name: '时光倒流', cost: 1, rarity: 'common', copies: 3, timing: 'cast', verb: 'reverse', who: 'you', n: 1 },
  frostNova: { kind: 'spell', name: '冰霜新星', cost: 2, rarity: 'common', copies: 3, timing: 'cast', verb: 'skip', who: 'next', n: 1 },
  lawBreak: { kind: 'spell', name: '法则崩坏', cost: 2, rarity: 'rare', copies: 2, timing: 'cast', verb: 'leeway', who: 'you', n: 1 },
  arcaneBlast: { kind: 'spell', name: '奥术爆破', cost: 2, rarity: 'common', copies: 2, timing: 'cast', verb: 'damage', who: 'allOpponents', n: 1 },
  trueSight: { kind: 'spell', name: '真视之眼', cost: 1, rarity: 'rare', copies: 2, timing: 'cast', verb: 'removeTraps', who: 'allOpponents', n: 1 },
  chaosVortex: { kind: 'spell', name: '混沌漩涡', cost: 4, rarity: 'epic', copies: 1, timing: 'cast', verb: 'passHands', who: 'allPlayers', n: 1 },
  sacrifice: { kind: 'spell', name: '献祭', cost: 4, rarity: 'epic', copies: 1, timing: 'cast', verb: 'discardLowest', who: 'you', n: 2 },
  doomsday: { kind: 'spell', name: '末日审判', cost: 5, rarity: 'epic', copies: 1, timing: 'cast', verb: 'destroy', who: 'allOpponents', n: 1 },
  soulSwap: { kind: 'spell', name: '灵魂互换', cost: 6, rarity: 'legendary', copies: 1, timing: 'cast', verb: 'swapHands', who: 'next', n: 1 },

  wraith: { kind: 'minion', name: '怨灵', cost: 0, rarity: 'common', copies: 2, hp: 1, timing: 'lastWords', verb: 'draw', who: 'allPlayers', n: 1 },
  ironGuard: { kind: 'minion', name: '铁壁守卫', cost: 3, rarity: 'common', copies: 2, hp: 3, timing: 'always', verb: 'guard', who: 'you', n: 1 },
  stalker: { kind: 'minion', name: '追猎者', cost: 3, rarity: 'rare', copies: 2, hp: 2, timing: 'when', condition: { who: 'next', test: 'pass' }, verb: 'draw', who: 'them', n: 1 },
  echoGolem: { kind: 'minion', name: '回声魔像', cost: 2, rarity: 'common', copies: 2, hp: 2, timing: 'when', condition: { who: 'you', test: 'pair' }, verb: 'draw', who: 'next', n: 1 },
  scavenger: { kind: 'minion', name: '清道夫', cost: 3, rarity: 'rare', copies: 2, hp: 2, timing: 'trickEnd', verb: 'discardLowest', who: 'you', n: 1 },
  shadowWalker: { kind: 'minion', name: '幽影行者', cost: 4, rarity: 'rare', copies: 2, hp: 2, timing: 'trickEnd', verb: 'noDraw', who: 'you', n: 1 },
  selfDestructMech: { kind: 'minion', name: '自爆机甲', cost: 2, rarity: 'rare', copies: 2, hp: 1, timing: 'lastWords', verb: 'damage', who: 'allPlayers', n: 1 },
  cursedPuppet: { kind: 'minion', name: '诅咒傀儡', cost: 2, rarity: 'common', copies: 2, hp: 2, timing: 'lastWords', verb: 'give', who: 'next', n: 1 },
  abyssLord: { kind: 'minion', name: '深渊领主', cost: 7, rarity: 'legendary', copies: 1, hp: 4, timing: 'turnStart', verb: 'draw', who: 'allOpponents', n: 1 },

  snipe: { kind: 'secret', name: '致命狙击', cost: 2, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'single' }, verb: 'draw', who: 'them', n: 2 },
  oddCurse: { kind: 'secret', name: '奇数诅咒', cost: 1, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'odd' }, verb: 'draw', who: 'them', n: 1 },
  absoluteDefense: { kind: 'secret', name: '绝对防御', cost: 3, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'anyOpponent', test: 'bomb' }, verb: 'cancelPlay', who: 'them', n: 1 },
  mirror: { kind: 'secret', name: '镜像反射', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'prev', test: 'targeted' }, verb: 'reflect', who: 'them', n: 1 },
  deathTrap: { kind: 'secret', name: '绝命陷阱', cost: 3, rarity: 'epic', copies: 2, timing: 'when', condition: { who: 'anyOpponent', test: 'lastOne' }, verb: 'draw', who: 'them', n: 2 },

  // The curses: traps sprung by what a play's points (its highest card: A is 1, J 11, Q 12, K 13) or its number of cards are.
  evenCurse: { kind: 'secret', name: '偶数诅咒', cost: 1, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'even' }, verb: 'draw', who: 'them', n: 1 },
  singleCurse: { kind: 'secret', name: '单数诅咒', cost: 1, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'oddCount' }, verb: 'draw', who: 'them', n: 1 },
  doubleCurse: { kind: 'secret', name: '双数诅咒', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'next', test: 'evenCount' }, verb: 'draw', who: 'them', n: 2 },
  primeCurse: { kind: 'secret', name: '质数诅咒', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'next', test: 'prime' }, verb: 'draw', who: 'them', n: 2 },
  compositeCurse: { kind: 'secret', name: '合数诅咒', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'next', test: 'composite' }, verb: 'draw', who: 'them', n: 2 },
  royalCurse: { kind: 'secret', name: '人头诅咒', cost: 3, rarity: 'epic', copies: 1, timing: 'when', condition: { who: 'anyOpponent', test: 'royal' }, verb: 'draw', who: 'them', n: 2 },
  runCurse: { kind: 'secret', name: '连号诅咒', cost: 3, rarity: 'epic', copies: 1, timing: 'when', condition: { who: 'anyOpponent', test: 'run' }, verb: 'draw', who: 'them', n: 3 },

  // The paradoxes: spells that turn a rule round till their caster's next turn.
  parityParadox: { kind: 'spell', name: '奇偶悖论', cost: 1, rarity: 'common', copies: 2, timing: 'cast', verb: 'swapParity', who: 'allPlayers', n: 1, isLasting: true },
  countParadox: { kind: 'spell', name: '单双悖论', cost: 1, rarity: 'common', copies: 2, timing: 'cast', verb: 'swapCount', who: 'allPlayers', n: 1, isLasting: true },
  orderParadox: { kind: 'spell', name: '大小悖论', cost: 3, rarity: 'rare', copies: 2, timing: 'cast', verb: 'invertOrder', who: 'allPlayers', n: 1, isLasting: true },
  causeParadox: { kind: 'spell', name: '因果悖论', cost: 4, rarity: 'epic', copies: 1, timing: 'cast', verb: 'winnerDraws', who: 'allPlayers', n: 2, isLasting: true },
  allParadox: { kind: 'spell', name: '万象悖论', cost: 6, rarity: 'legendary', copies: 1, timing: 'cast', verb: 'allRules', who: 'allPlayers', n: 1, isLasting: true },
}

export const SKILLS = Object.fromEntries(Object.entries(CARDS).map(([k, c]) => [k, { ...c, text: abilityText(c) }])) as Record<SkillKey, SkillInfo>

export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[]

export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && k in SKILLS
