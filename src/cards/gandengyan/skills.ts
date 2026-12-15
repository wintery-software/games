// The skill cards shuffled into gan deng yan's deck (game.ts), which says what each one does. A spell (技能) does
// its thing once and is gone; a minion (召唤物) stays in front of its player till its health runs out, with what it
// does while it stands, or as it goes (遗言); a secret (陷阱) lies face down in front of its
// player till what it waits for happens.
//
// Each costs energy (能量) to cast: a player gains one for each playing card they play. The better a card, the more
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

export type SkillInfo = {
  kind: SkillKind
  name: string
  /** What it does, as its card says. */
  text: string
  /** The energy it takes to cast. */
  cost: number
  rarity: Rarity
  /** How many of it the deck holds. */
  copies: number
  /** A minion's health. */
  hp?: number
}

export const SKILL_KIND_NAME: Record<SkillKind, string> = { spell: '技能', minion: '召唤物', secret: '陷阱' }
export const RARITY_NAME: Record<Rarity, string> = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' }

/** The words a card's text may open with, for what a minion does as it goes (遗言): printed in bold. */
export const KEYWORDS = ['遗言'] as const

/** The values a card's text tests a play for (which 牌型, which 点数 or 张数, which way round): printed in bold. */
export const TERMS = ['单张', '对子', '顺子', '连对', '炸弹', '奇数', '偶数', '单数', '双数', '质数', '合数', '小一级', 'J', 'Q', 'K'] as const

/** The most energy a player may hold. */
export const ENERGY_MAX = 10

export const SKILLS: Record<SkillKey, SkillInfo> = {
  overload: { kind: 'spell', name: '过载', text: '下家摸 2 张牌。', cost: 2, rarity: 'common', copies: 4 },
  shadowShift: { kind: 'spell', name: '暗影转嫁', text: '将随机 1 张手牌交予下家。', cost: 1, rarity: 'common', copies: 4 },
  rewind: { kind: 'spell', name: '时光倒流', text: '反转出牌顺序。双人对局时，下家跳过下回合。', cost: 1, rarity: 'common', copies: 3 },
  frostNova: { kind: 'spell', name: '冰霜新星', text: '下家跳过下回合。', cost: 2, rarity: 'common', copies: 3 },
  lawBreak: { kind: 'spell', name: '法则崩坏', text: '本回合跟牌只需同牌型且更大。', cost: 2, rarity: 'rare', copies: 2 },
  arcaneBlast: { kind: 'spell', name: '奥术爆破', text: '对所有对手的召唤物造成 1 点伤害。', cost: 2, rarity: 'common', copies: 2 },
  trueSight: { kind: 'spell', name: '真视之眼', text: '移除所有对手的陷阱。', cost: 1, rarity: 'rare', copies: 2 },
  chaosVortex: { kind: 'spell', name: '混沌漩涡', text: '所有玩家将手牌交予下家。', cost: 4, rarity: 'epic', copies: 1 },
  sacrifice: { kind: 'spell', name: '献祭', text: '弃置最小的 2 张扑克牌。', cost: 4, rarity: 'epic', copies: 1 },
  doomsday: { kind: 'spell', name: '末日审判', text: '消灭所有对手的召唤物。', cost: 5, rarity: 'epic', copies: 1 },
  soulSwap: { kind: 'spell', name: '灵魂互换', text: '与下家交换手牌。', cost: 6, rarity: 'legendary', copies: 1 },

  wraith: { kind: 'minion', name: '怨灵', text: '遗言 所有玩家各摸 1 张牌。', cost: 0, rarity: 'common', copies: 2, hp: 1 },
  ironGuard: { kind: 'minion', name: '铁壁守卫', text: '代替己方其他召唤物承受伤害。', cost: 3, rarity: 'common', copies: 2, hp: 3 },
  stalker: { kind: 'minion', name: '追猎者', text: '下家过牌时，其摸 1 张牌。', cost: 3, rarity: 'rare', copies: 2, hp: 2 },
  echoGolem: { kind: 'minion', name: '回声魔像', text: '你的牌型为对子时，下家摸 1 张牌。', cost: 2, rarity: 'common', copies: 2, hp: 2 },
  scavenger: { kind: 'minion', name: '清道夫', text: '每轮结束时，弃置最小的 1 张扑克牌。', cost: 3, rarity: 'rare', copies: 2, hp: 2 },
  shadowWalker: { kind: 'minion', name: '幽影行者', text: '每轮结束时，你不摸牌。', cost: 4, rarity: 'rare', copies: 2, hp: 2 },
  selfDestructMech: { kind: 'minion', name: '自爆机甲', text: '遗言 对所有召唤物造成 1 点伤害。', cost: 2, rarity: 'rare', copies: 2, hp: 1 },
  cursedPuppet: { kind: 'minion', name: '诅咒傀儡', text: '遗言 将随机 1 张手牌交予下家。', cost: 2, rarity: 'common', copies: 2, hp: 2 },
  abyssLord: { kind: 'minion', name: '深渊领主', text: '你的回合开始时，所有对手各摸 1 张牌。', cost: 7, rarity: 'legendary', copies: 1, hp: 4 },

  snipe: { kind: 'secret', name: '致命狙击', text: '下家牌型为单张时，其摸 2 张牌。', cost: 2, rarity: 'common', copies: 2 },
  oddCurse: { kind: 'secret', name: '奇数诅咒', text: '下家点数为奇数时，其摸 1 张牌。', cost: 1, rarity: 'common', copies: 2 },
  absoluteDefense: { kind: 'secret', name: '绝对防御', text: '任一对手牌型为炸弹时，该手牌无效并退回其手中，视为过牌。', cost: 3, rarity: 'rare', copies: 2 },
  mirror: { kind: 'secret', name: '镜像反射', text: '上家的技能牌以你为目标时，改为对其自身生效。', cost: 2, rarity: 'rare', copies: 2 },
  deathTrap: { kind: 'secret', name: '绝命陷阱', text: '任一对手出牌后仅剩 1 张扑克牌时，其摸 2 张牌。', cost: 3, rarity: 'epic', copies: 2 },

  // The curses: traps sprung by what a play's points (its highest card: A is 1, J 11, Q 12, K 13) or its number of cards are.
  evenCurse: { kind: 'secret', name: '偶数诅咒', text: '下家点数为偶数时，其摸 1 张牌。', cost: 1, rarity: 'common', copies: 2 },
  singleCurse: { kind: 'secret', name: '单数诅咒', text: '下家张数为单数时，其摸 1 张牌。', cost: 1, rarity: 'common', copies: 2 },
  doubleCurse: { kind: 'secret', name: '双数诅咒', text: '下家张数为双数时，其摸 2 张牌。', cost: 2, rarity: 'rare', copies: 2 },
  primeCurse: { kind: 'secret', name: '质数诅咒', text: '下家点数为质数时，其摸 2 张牌。', cost: 2, rarity: 'rare', copies: 2 },
  compositeCurse: { kind: 'secret', name: '合数诅咒', text: '下家点数为合数时，其摸 2 张牌。', cost: 2, rarity: 'rare', copies: 2 },
  royalCurse: { kind: 'secret', name: '人头诅咒', text: '任一对手最大牌为 J、Q 或 K 时，其摸 2 张牌。', cost: 3, rarity: 'epic', copies: 1 },
  runCurse: { kind: 'secret', name: '连号诅咒', text: '任一对手牌型为顺子或连对时，其摸 3 张牌。', cost: 3, rarity: 'epic', copies: 1 },

  // The paradoxes: spells that turn a rule round till their caster's next turn.
  parityParadox: { kind: 'spell', name: '奇偶悖论', text: '直到你的下一回合，点数的奇数与偶数互换。', cost: 1, rarity: 'common', copies: 2 },
  countParadox: { kind: 'spell', name: '单双悖论', text: '直到你的下一回合，张数的单数与双数互换。', cost: 1, rarity: 'common', copies: 2 },
  orderParadox: { kind: 'spell', name: '大小悖论', text: '直到你的下一回合，跟牌须为同牌型且小一级。', cost: 3, rarity: 'rare', copies: 2 },
  causeParadox: { kind: 'spell', name: '因果悖论', text: '直到你的下一回合，每轮结束时，本轮赢家摸 2 张牌，其他玩家不摸牌。', cost: 4, rarity: 'epic', copies: 1 },
  allParadox: { kind: 'spell', name: '万象悖论', text: '直到你的下一回合，所有悖论同时生效。', cost: 6, rarity: 'legendary', copies: 1 },
}

/** The paradoxes, each in force from its casting till its caster's next turn. */
export const PARADOXES: readonly SkillKey[] = ['parityParadox', 'countParadox', 'orderParadox', 'causeParadox', 'allParadox']

export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[]

export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && k in SKILLS
