// The skill cards shuffled into gan deng yan's deck (game.ts), which says what each one does. A spell (技能) does
// its thing once and is gone; a minion (召唤物) stays in front of its player till its health runs out, with what it
// does as it comes (战吼), as it goes (亡语), or while it stands; a secret (奥秘) lies face down in front of its
// player till what it waits for happens.
//
// Each costs energy (能量) to cast: a player gains one for each playing card they play. The better a card, the more
// it costs, and the rarer it is in the deck.

export type SkillKind = 'spell' | 'minion' | 'secret'

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'

export type SkillKey =
  | 'scopeCreep'
  | 'blame'
  | 'reverse'
  | 'leftOnRead'
  | 'backdoor'
  | 'costCutting'
  | 'report'
  | 'rotation'
  | 'declutter'
  | 'layoff'
  | 'jobHop'
  | 'zoomer'
  | 'guard'
  | 'overseer'
  | 'repeater'
  | 'cleaner'
  | 'slacker'
  | 'rogueCoder'
  | 'handsOff'
  | 'chairman'
  | 'spotCheck'
  | 'oddity'
  | 'veto'
  | 'returnToSender'
  | 'ambush'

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

export const SKILL_KIND_NAME: Record<SkillKind, string> = { spell: '技能', minion: '召唤物', secret: '奥秘' }
export const RARITY_NAME: Record<Rarity, string> = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' }

/** The most energy a player may hold. */
export const ENERGY_MAX = 10

export const SKILLS: Record<SkillKey, SkillInfo> = {
  scopeCreep: { kind: 'spell', name: '需求变更', text: '下家摸 2 张牌。', cost: 2, rarity: 'common', copies: 4 },
  blame: { kind: 'spell', name: '甩锅', text: '随机 1 张手牌交给下家。', cost: 1, rarity: 'common', copies: 4 },
  reverse: { kind: 'spell', name: '反向操作', text: '出牌顺序反转。两人时，对手跳过下一回合。', cost: 1, rarity: 'common', copies: 3 },
  leftOnRead: { kind: 'spell', name: '已读不回', text: '下家跳过下一回合。', cost: 2, rarity: 'common', copies: 3 },
  backdoor: { kind: 'spell', name: '开后门', text: '本回合出牌比上家大即可。', cost: 2, rarity: 'rare', copies: 2 },
  costCutting: { kind: 'spell', name: '降本增效', text: '其他玩家的召唤物各受 1 点伤害。', cost: 2, rarity: 'common', copies: 2 },
  report: { kind: 'spell', name: '实名举报', text: '移除其他玩家的所有奥秘。', cost: 1, rarity: 'rare', copies: 2 },
  rotation: { kind: 'spell', name: '全员轮岗', text: '所有玩家把手牌交给下家。', cost: 4, rarity: 'epic', copies: 1 },
  declutter: { kind: 'spell', name: '断舍离', text: '弃掉你点数最小的 2 张扑克牌。', cost: 4, rarity: 'epic', copies: 1 },
  layoff: { kind: 'spell', name: '毕业季', text: '消灭其他玩家的所有召唤物。', cost: 5, rarity: 'epic', copies: 1 },
  jobHop: { kind: 'spell', name: '跳槽', text: '与下家交换手牌。', cost: 6, rarity: 'legendary', copies: 1 },

  zoomer: { kind: 'minion', name: '00后', text: '亡语：其他玩家各摸 1 张牌。', cost: 0, rarity: 'common', copies: 2, hp: 1 },
  guard: { kind: 'minion', name: '保安大爷', text: '替你的其他召唤物承受伤害。', cost: 3, rarity: 'common', copies: 2, hp: 3 },
  overseer: { kind: 'minion', name: '监工', text: '下家过牌时，他摸 1 张牌。', cost: 3, rarity: 'rare', copies: 2, hp: 2 },
  repeater: { kind: 'minion', name: '复读机', text: '你出对子时，下家摸 1 张牌。', cost: 2, rarity: 'common', copies: 2, hp: 2 },
  cleaner: { kind: 'minion', name: '保洁阿姨', text: '战吼：弃掉你点数最小的 1 张扑克牌。', cost: 3, rarity: 'rare', copies: 2, hp: 2 },
  slacker: { kind: 'minion', name: '摸鱼达人', text: '一轮结束时，你不摸牌。', cost: 4, rarity: 'rare', copies: 2, hp: 2 },
  rogueCoder: { kind: 'minion', name: '删库程序员', text: '亡语：所有召唤物受 1 点伤害。', cost: 2, rarity: 'rare', copies: 2, hp: 1 },
  handsOff: { kind: 'minion', name: '甩手掌柜', text: '亡语：随机 1 张手牌交给下家。', cost: 2, rarity: 'common', copies: 2, hp: 2 },
  chairman: { kind: 'minion', name: '董事长', text: '战吼：其他玩家各摸 2 张牌。', cost: 7, rarity: 'legendary', copies: 1, hp: 4 },

  spotCheck: { kind: 'secret', name: '突击检查', text: '下家出单张时，他摸 2 张牌。', cost: 2, rarity: 'common', copies: 2 },
  oddity: { kind: 'secret', name: '强迫症', text: '下家出牌的点数为单数时，他摸 1 张牌。', cost: 1, rarity: 'common', copies: 2 },
  veto: { kind: 'secret', name: '一票否决', text: '其他玩家出炸弹时，炸弹作废，牌回到他手里，算作过牌。', cost: 3, rarity: 'rare', copies: 2 },
  returnToSender: { kind: 'secret', name: '原样退回', text: '其他玩家的技能牌指向你时，改为对他自己生效。', cost: 2, rarity: 'rare', copies: 2 },
  ambush: { kind: 'secret', name: '截胡', text: '其他玩家出牌后只剩 1 张牌时，他摸 2 张牌。', cost: 3, rarity: 'epic', copies: 2 },
}

export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[]

export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && k in SKILLS
