// The skill cards shuffled into gan deng yan's deck (game.ts), which says what each one does. A spell (技能) does
// its thing once and is gone; a minion (召唤物) stays in front of its player till its health runs out, with what it
// does as it comes (战吼), as it goes (亡语), or while it stands; a secret (奥秘) lies face down in front of its
// player till what it waits for happens.

export type SkillKind = 'spell' | 'minion' | 'secret'

export type SkillKey =
  | 'overtime'
  | 'blame'
  | 'reverse'
  | 'nap'
  | 'leeway'
  | 'cleanup'
  | 'expose'
  | 'potluck'
  | 'intern'
  | 'guard'
  | 'collector'
  | 'repeater'
  | 'cleaner'
  | 'scalper'
  | 'blaster'
  | 'deadbeat'
  | 'inspection'
  | 'oddity'
  | 'defuse'
  | 'mirror'
  | 'ambush'

export type SkillInfo = {
  kind: SkillKind
  name: string
  /** What it does, as its card says. */
  text: string
  /** How many of it the deck holds. */
  copies: number
  /** A minion's health. */
  hp?: number
}

export const SKILL_KIND_NAME: Record<SkillKind, string> = { spell: '技能', minion: '召唤物', secret: '奥秘' }

export const SKILLS: Record<SkillKey, SkillInfo> = {
  overtime: { kind: 'spell', name: '加班', text: '下家摸 2 张牌。', copies: 4 },
  blame: { kind: 'spell', name: '甩锅', text: '随机 1 张手牌交给下家。', copies: 4 },
  reverse: { kind: 'spell', name: '调头', text: '出牌顺序反转。两人时，对手跳过下一回合。', copies: 3 },
  nap: { kind: 'spell', name: '午休', text: '下家跳过下一回合。', copies: 3 },
  leeway: { kind: 'spell', name: '通融', text: '本回合出牌比上家大即可。', copies: 3 },
  cleanup: { kind: 'spell', name: '清场', text: '其他玩家的召唤物各受 1 点伤害。', copies: 2 },
  expose: { kind: 'spell', name: '拆台', text: '移除其他玩家的所有奥秘。', copies: 2 },
  potluck: { kind: 'spell', name: '大锅饭', text: '所有玩家把手牌交给下家。', copies: 1 },

  intern: { kind: 'minion', name: '实习生', text: '亡语：其他玩家各摸 1 张牌。', copies: 2, hp: 1 },
  guard: { kind: 'minion', name: '保安', text: '替你的其他召唤物承受伤害。', copies: 2, hp: 3 },
  collector: { kind: 'minion', name: '催收员', text: '下家过牌时，他摸 1 张牌。', copies: 2, hp: 2 },
  repeater: { kind: 'minion', name: '复读机', text: '你出对子时，下家摸 1 张牌。', copies: 2, hp: 2 },
  cleaner: { kind: 'minion', name: '清洁工', text: '战吼：弃掉你点数最小的 1 张扑克牌。', copies: 2, hp: 2 },
  scalper: { kind: 'minion', name: '黄牛', text: '一轮结束时，你不摸牌。', copies: 2, hp: 2 },
  blaster: { kind: 'minion', name: '爆破员', text: '亡语：所有召唤物受 1 点伤害。', copies: 2, hp: 1 },
  deadbeat: { kind: 'minion', name: '老赖', text: '亡语：随机 1 张手牌交给下家。', copies: 2, hp: 2 },

  inspection: { kind: 'secret', name: '查岗', text: '奥秘：下家出单张时，他摸 2 张牌。', copies: 2 },
  oddity: { kind: 'secret', name: '强迫症', text: '奥秘：下家出牌的点数为单数时，他摸 1 张牌。', copies: 2 },
  defuse: { kind: 'secret', name: '拆弹', text: '奥秘：其他玩家出炸弹时，炸弹作废，牌回到他手里，算作过牌。', copies: 2 },
  mirror: { kind: 'secret', name: '反弹', text: '奥秘：其他玩家的技能牌指向你时，改为对他自己生效。', copies: 2 },
  ambush: { kind: 'secret', name: '截胡', text: '奥秘：其他玩家出牌后只剩 1 张牌时，他摸 2 张牌。', copies: 2 },
}

export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[]

export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && k in SKILLS
