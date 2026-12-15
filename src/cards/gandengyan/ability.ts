// What a skill card does, as data: when it acts (timing), on what condition, what it does (verb), to whom and how
// many. Every card of skills.ts is written in these parts and nothing else; the table (game.ts) knows only the
// parts, never a card, so a new card is a new line of data. A new kind of effect is a new verb here, done by the
// table for every card that names it. The card's text is written from its parts, in the terms of skills.ts.

/** When it acts: as it is cast (a spell), at each trick's end, as its player's turn starts, as it dies (遗言), when its condition holds, or all the while it stands. */
export type Timing = 'cast' | 'trickEnd' | 'turnStart' | 'lastWords' | 'when' | 'always'

/** Whom: 下家, 上家, 任一对手 (in a condition), 所有对手, 所有玩家, 你, 其 (the player the condition named). */
export type Who = 'next' | 'prev' | 'anyOpponent' | 'allOpponents' | 'allPlayers' | 'you' | 'them'

/** What a condition tests: a play (its kind, points, number of cards, what it leaves), a pass, or a spell cast at its card's player. */
export type Test =
  | 'single' | 'pair' | 'straight' | 'pairs' | 'bomb' | 'run'
  | 'odd' | 'even' | 'prime' | 'composite' | 'royal'
  | 'oddCount' | 'evenCount'
  | 'pass' | 'lastOne' | 'targeted'

/** Whose doing it watches, as the card's player sees them, and the test it must pass. */
export type Condition = { who: 'next' | 'prev' | 'anyOpponent' | 'you'; test: Test }

/**
 * What the table can do, for any card:
 * - to players: draw, throw away their lowest playing cards, miss a turn, take cards handed them at random,
 *   have their minions struck or destroyed, their traps turned up, swap hands, draw nothing at the trick's end;
 * - to the table: turn the order of play round (passHands: every hand handed on);
 * - rules, in force for the turn (or, lasting, till the caster's next): 法则崩坏's leeway, the paradoxes';
 * - a minion's standing: it takes the strikes for the others (guard);
 * - a trap's answer to a play or a spell: the play comes to nothing (cancelPlay), the spell turns on its caster (reflect).
 */
export type Verb =
  | 'draw' | 'discardLowest' | 'skip' | 'give' | 'damage' | 'destroy' | 'removeTraps' | 'swapHands' | 'noDraw'
  | 'reverse' | 'passHands'
  | Rule
  | 'guard'
  | 'cancelPlay' | 'reflect'

/** The verbs that change a rule for a while. */
export type Rule = 'leeway' | 'swapParity' | 'swapCount' | 'invertOrder' | 'winnerDraws' | 'allRules'

export const RULES: readonly Rule[] = ['leeway', 'swapParity', 'swapCount', 'invertOrder', 'winnerDraws', 'allRules']

/** The rules 所有悖论 (allRules) puts in force, and how many the winner of a trick draws under it. */
export const ALL_RULES: readonly Rule[] = ['swapParity', 'swapCount', 'invertOrder', 'winnerDraws']
export const ALL_RULES_DRAW = 2

export const isRule = (v: Verb): v is Rule => (RULES as readonly string[]).includes(v)

/** The verbs a trap answers with in place of what it answers (they do nothing when the card acts). */
export const ANSWERS: readonly Verb[] = ['cancelPlay', 'reflect']

/** The verbs that take a number (of cards, of damage, of turns). */
export const COUNTED: ReadonlySet<Verb> = new Set<Verb>(['draw', 'discardLowest', 'give', 'damage', 'winnerDraws'])

/** A card's doing: its parts. `n`: how many (cards, damage); `isLasting`: a rule's, till its caster's next turn, not this turn only. */
export type Ability = {
  timing: Timing
  condition?: Condition
  verb: Verb
  who: Who
  n: number
  isLasting?: boolean
}

/** Whether a spell of this ability is aimed at one player (and so may be turned back by a reflect). */
export const isAimed = (a: Pick<Ability, 'timing' | 'who'>) => a.timing === 'cast' && (a.who === 'next' || a.who === 'prev')

// The parts in words.

export const TIMING_NAME: Record<Timing, string> = { cast: '施放时', trickEnd: '每轮结束时', turnStart: '你的回合开始时', lastWords: '遗言', when: '条件满足时', always: '始终' }

export const WHO_NAME: Record<Who, string> = { next: '下家', prev: '上家', anyOpponent: '任一对手', allOpponents: '所有对手', allPlayers: '所有玩家', you: '你', them: '其' }

export const TEST_NAME: Record<Test, string> = {
  single: '牌型为单张', pair: '牌型为对子', straight: '牌型为顺子', pairs: '牌型为连对', bomb: '牌型为炸弹', run: '牌型为顺子或连对',
  odd: '点数为奇数', even: '点数为偶数', prime: '点数为质数', composite: '点数为合数', royal: '最大牌为 J、Q 或 K',
  oddCount: '张数为单数', evenCount: '张数为双数',
  pass: '过牌', lastOne: '出牌后仅剩 1 张扑克牌', targeted: '的技能牌以你为目标',
}

/** The tests of a play's own (written 你的…); the others are of what a player does (你过牌). */
export const PLAY_TESTS: ReadonlySet<Test> = new Set<Test>(['single', 'pair', 'straight', 'pairs', 'bomb', 'run', 'odd', 'even', 'prime', 'composite', 'royal', 'oddCount', 'evenCount', 'lastOne'])

export const VERB_NAME: Record<Verb, string> = {
  draw: '摸牌', discardLowest: '弃置最小的扑克牌', skip: '跳过下回合', give: '交出随机手牌', damage: '伤害召唤物', destroy: '消灭召唤物',
  removeTraps: '移除陷阱', swapHands: '交换手牌', noDraw: '不摸牌', reverse: '反转出牌顺序', passHands: '手牌交予下家',
  leeway: '跟牌只需更大', swapParity: '奇偶互换', swapCount: '单双互换', invertOrder: '跟牌须小一级', winnerDraws: '仅赢家摸牌', allRules: '所有悖论',
  guard: '代替承受伤害', cancelPlay: '出牌无效', reflect: '技能反射',
}

/** A condition in words: 下家牌型为单张, 你的牌型为对子, 下家过牌. */
export function conditionText(c: Condition) {
  const who = c.who === 'you' ? (PLAY_TESTS.has(c.test) && c.test !== 'lastOne' ? '你的' : '你') : WHO_NAME[c.who]
  return who + TEST_NAME[c.test]
}

/** What it does, in words (without the closing stop). */
export function effectText(a: Pick<Ability, 'verb' | 'who' | 'n'>): string {
  const { verb, who, n } = a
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
      return who === 'you' ? '不摸牌' : `${whom}不摸牌`
    case 'reverse':
      return '直到本轮结束，反转出牌顺序。双人对局时，改为下家跳过下回合'
    case 'passHands':
      return '所有玩家将手牌交予下家'
    case 'leeway':
      return '跟牌只需同牌型且更大'
    case 'swapParity':
      return '点数的奇数与偶数互换'
    case 'swapCount':
      return '张数的单数与双数互换'
    case 'invertOrder':
      return '跟牌须为同牌型且小一级'
    case 'winnerDraws':
      return `过牌不摸牌，每轮结束时，本轮赢家摸 ${n} 张牌`
    case 'allRules':
      // Every rule it puts in force, written out.
      return ALL_RULES.map((v) => effectText({ verb: v, who, n: v === 'winnerDraws' ? ALL_RULES_DRAW : n })).join('；')
    case 'guard':
      return '代替己方其他召唤物承受伤害'
    case 'cancelPlay':
      return '该手牌无效并退回其手中，视为过牌'
    case 'reflect':
      return '改为对其自身生效'
  }
}

/** The card's text, as its face shows it. */
export function abilityText(a: Ability) {
  const effect = effectText(a)
  switch (a.timing) {
    case 'cast':
      if (!isRule(a.verb)) return `${effect}。`
      return a.isLasting ? `直到你的下一回合，${effect}。` : `本回合${effect}。`
    case 'trickEnd':
      return `每轮结束时，${effect}。`
    case 'turnStart':
      return `你的回合开始时，${effect}。`
    case 'lastWords':
      return `遗言 ${effect}。`
    case 'always':
      return `${effect}。`
    case 'when': {
      if (!a.condition) return `${effect}。`
      const c = conditionText(a.condition)
      // A Latin letter or a figure at its end keeps a space before 时 (… J、Q 或 K 时).
      return `${c}${/[A-Z0-9]$/.test(c) ? ' ' : ''}时，${effect}。`
    }
  }
}
