// The skill cards shuffled into gan deng yan's deck (game.ts), which says what each one does. A spell (技能) does
// its thing once and is gone; a minion (召唤物) stays in front of its player till its health runs out, with what it
// does as it comes (登场), as it goes (遗言), or while it stands; a secret (陷阱) lies face down in front of its
// player till what it waits for happens.
//
// Each costs energy (能量) to cast: a player gains one for each playing card they play. The better a card, the more
// it costs, and the rarer it is in the deck.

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

/** The words a card's text may open with, for what a minion does as it comes (登场) and as it goes (遗言): printed in bold. */
export const KEYWORDS = ['登场', '遗言'] as const

/** The most energy a player may hold. */
export const ENERGY_MAX = 10

export const SKILLS: Record<SkillKey, SkillInfo> = {
  overload: { kind: 'spell', name: '过载', text: '下家摸 2 张牌。', cost: 2, rarity: 'common', copies: 4 },
  shadowShift: { kind: 'spell', name: '暗影转嫁', text: '随机 1 张手牌交给下家。', cost: 1, rarity: 'common', copies: 4 },
  rewind: { kind: 'spell', name: '时光倒流', text: '出牌顺序反转。两人时，对手跳过下一回合。', cost: 1, rarity: 'common', copies: 3 },
  frostNova: { kind: 'spell', name: '冰霜新星', text: '下家跳过下一回合。', cost: 2, rarity: 'common', copies: 3 },
  lawBreak: { kind: 'spell', name: '法则崩坏', text: '本回合出牌比上家大即可。', cost: 2, rarity: 'rare', copies: 2 },
  arcaneBlast: { kind: 'spell', name: '奥术爆破', text: '其他玩家的召唤物各受 1 点伤害。', cost: 2, rarity: 'common', copies: 2 },
  trueSight: { kind: 'spell', name: '真视之眼', text: '移除其他玩家的所有陷阱。', cost: 1, rarity: 'rare', copies: 2 },
  chaosVortex: { kind: 'spell', name: '混沌漩涡', text: '所有玩家把手牌交给下家。', cost: 4, rarity: 'epic', copies: 1 },
  sacrifice: { kind: 'spell', name: '献祭', text: '弃掉你点数最小的 2 张扑克牌。', cost: 4, rarity: 'epic', copies: 1 },
  doomsday: { kind: 'spell', name: '末日审判', text: '消灭其他玩家的所有召唤物。', cost: 5, rarity: 'epic', copies: 1 },
  soulSwap: { kind: 'spell', name: '灵魂互换', text: '与下家交换手牌。', cost: 6, rarity: 'legendary', copies: 1 },

  wraith: { kind: 'minion', name: '怨灵', text: '遗言 其他玩家各摸 1 张牌。', cost: 0, rarity: 'common', copies: 2, hp: 1 },
  ironGuard: { kind: 'minion', name: '铁壁守卫', text: '替你的其他召唤物承受伤害。', cost: 3, rarity: 'common', copies: 2, hp: 3 },
  stalker: { kind: 'minion', name: '追猎者', text: '下家过牌时，他摸 1 张牌。', cost: 3, rarity: 'rare', copies: 2, hp: 2 },
  echoGolem: { kind: 'minion', name: '回声魔像', text: '你出对子时，下家摸 1 张牌。', cost: 2, rarity: 'common', copies: 2, hp: 2 },
  scavenger: { kind: 'minion', name: '清道夫', text: '登场 弃掉你点数最小的 1 张扑克牌。', cost: 3, rarity: 'rare', copies: 2, hp: 2 },
  shadowWalker: { kind: 'minion', name: '幽影行者', text: '一轮结束时，你不摸牌。', cost: 4, rarity: 'rare', copies: 2, hp: 2 },
  selfDestructMech: { kind: 'minion', name: '自爆机甲', text: '遗言 所有召唤物受 1 点伤害。', cost: 2, rarity: 'rare', copies: 2, hp: 1 },
  cursedPuppet: { kind: 'minion', name: '诅咒傀儡', text: '遗言 随机 1 张手牌交给下家。', cost: 2, rarity: 'common', copies: 2, hp: 2 },
  abyssLord: { kind: 'minion', name: '深渊领主', text: '登场 其他玩家各摸 2 张牌。', cost: 7, rarity: 'legendary', copies: 1, hp: 4 },

  snipe: { kind: 'secret', name: '致命狙击', text: '下家出单张时，他摸 2 张牌。', cost: 2, rarity: 'common', copies: 2 },
  oddCurse: { kind: 'secret', name: '奇数诅咒', text: '下家出牌的点数为单数时，他摸 1 张牌。', cost: 1, rarity: 'common', copies: 2 },
  absoluteDefense: { kind: 'secret', name: '绝对防御', text: '其他玩家出炸弹时，炸弹作废，牌回到他手里，算作过牌。', cost: 3, rarity: 'rare', copies: 2 },
  mirror: { kind: 'secret', name: '镜像反射', text: '其他玩家的技能牌指向你时，改为对他自己生效。', cost: 2, rarity: 'rare', copies: 2 },
  deathTrap: { kind: 'secret', name: '绝命陷阱', text: '其他玩家出牌后只剩 1 张牌时，他摸 2 张牌。', cost: 3, rarity: 'epic', copies: 2 },
}

export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[]

export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && k in SKILLS
