// What a skill card does, as data: when it acts (timing), on what condition, what it does (verb), to whom and how
// many. Every card of skills.ts is written in these parts and nothing else; the table (game.ts) knows only the
// parts, never a card, so a new card is a new line of data. A new kind of effect is a new verb here, done by the
// table for every card that names it. The card's text is written from its parts, in the terms of skills.ts.

/** When it acts: as it is cast (a spell), before its player's 摸牌阶段 or after their 出牌阶段, as it dies (遗言), when its condition holds, or all the while it stands. */
export type Timing = 'cast' | 'beforeDraw' | 'afterPlay' | 'lastWords' | 'when' | 'always'

/** Whom: 下家, 上家, 一名对手 (in a condition), 所有对手, 所有玩家, 你, 其 (the player the condition named). */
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
 *   have their minions struck or destroyed, their traps turned up, swap hands, draw nothing in their next 摸牌阶段;
 * - to the table: turn the order of play round (passHands: every hand handed on);
 * - rules, in force for the turn (or, lasting, till the caster's next): 零日漏洞's leeway, the paradoxes';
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

// The parts in words, in the terms of skills.ts. Every text speaks as the card's player (你): what they do has no
// subject (摸 2 张牌 is 你摸), what another does is made to happen (令下家摸 2 张牌).

export const TIMING_NAME: Record<Timing, string> = { cast: '使用时', beforeDraw: '你的摸牌阶段前', afterPlay: '你的出牌阶段后', lastWords: '遗言', when: '条件满足时', always: '持续' }

export const WHO_NAME: Record<Who, string> = { next: '下家', prev: '上家', anyOpponent: '一名对手', allOpponents: '所有对手', allPlayers: '所有玩家', you: '你', them: '其' }

/** What the condition's player does, after their name: 下家打出单张, 你选择不出. */
export const TEST_NAME: Record<Test, string> = {
  single: '打出单张', pair: '打出对子', straight: '打出顺子', pairs: '打出连对', bomb: '打出炸弹', run: '打出顺子或连对',
  odd: '打出的牌点数为奇数', even: '打出的牌点数为偶数', prime: '打出的牌点数为质数', composite: '打出的牌点数为合数', royal: '打出的牌点数为 J、Q 或 K',
  oddCount: '打出的牌张数为单数', evenCount: '打出的牌张数为双数',
  pass: '选择不出', lastOne: '出牌后手中仅剩 1 张扑克牌', targeted: '对你使用技能牌',
}

/** The tests of a play's own; the others are of a pass, or of a skill card used. */
export const PLAY_TESTS: ReadonlySet<Test> = new Set<Test>(['single', 'pair', 'straight', 'pairs', 'bomb', 'run', 'odd', 'even', 'prime', 'composite', 'royal', 'oddCount', 'evenCount', 'lastOne'])

export const VERB_NAME: Record<Verb, string> = {
  draw: '摸牌', discardLowest: '弃置最小的扑克牌', skip: '跳过出牌阶段', give: '交出随机手牌', damage: '对召唤物造成伤害', destroy: '消灭召唤物',
  removeTraps: '移除陷阱', swapHands: '交换手牌', noDraw: '跳过摸牌阶段', reverse: '出牌顺序反转', passHands: '手牌交给下家',
  leeway: '跟牌只需更大', swapParity: '奇偶互换', swapCount: '单双互换', invertOrder: '跟牌须小一级', winnerDraws: '仅赢家摸牌', allRules: '所有悖论',
  guard: '优先承受伤害', cancelPlay: '出牌无效', reflect: '反转技能牌',
}

/** A condition in words: 下家打出单张, 你选择不出. */
export function conditionText(c: Condition) {
  return WHO_NAME[c.who] + TEST_NAME[c.test]
}

/** Whom a card makes do something, and the word that does it for each of many: 下家, 所有对手各. */
const made = (who: Who) => `令${WHO_NAME[who]}${who === 'allOpponents' || who === 'allPlayers' ? '各' : ''}`

/** How many of their 出牌阶段. */
const turns = (n: number) => (n > 1 ? `接下来的 ${n} 个出牌阶段` : '下个出牌阶段')

/**
 * What it does, in words (without the closing stop). `rules`: the names of the cards whose rules 所有悖论 (allRules)
 * puts in force.
 */
export function effectText(a: Pick<Ability, 'verb' | 'who' | 'n'>, rules: readonly string[] = []) {
  const { verb, who, n } = a
  const isYou = who === 'you'
  const isMany = who === 'allOpponents' || who === 'allPlayers'
  const whom = WHO_NAME[who]
  switch (verb) {
    case 'draw':
      return isYou ? `你摸 ${n} 张牌` : `${made(who)}摸 ${n} 张牌`
    case 'discardLowest':
      return isYou ? `弃置你手中最小的 ${n} 张扑克牌` : `${made(who)}弃置其手中最小的 ${n} 张扑克牌`
    case 'skip':
      return isYou ? `跳过你的${turns(n)}` : `${made(who)}跳过其${turns(n)}`
    case 'give':
      return isMany ? `随机将你的手牌交给${whom}，每人 ${n} 张` : `随机将你的 ${n} 张手牌交给${whom}`
    case 'damage':
      return who === 'allPlayers' ? `对所有召唤物各造成 ${n} 点伤害` : `对${whom}的召唤物各造成 ${n} 点伤害`
    case 'destroy':
      return who === 'allPlayers' ? '消灭所有召唤物' : `消灭${whom}的召唤物`
    case 'removeTraps':
      return who === 'allPlayers' ? '移除所有陷阱' : `移除${whom}的陷阱`
    case 'swapHands':
      return `与${whom}交换手牌`
    case 'noDraw':
      return isYou ? '跳过你的下个摸牌阶段' : `${made(who)}跳过其下个摸牌阶段`
    case 'reverse':
      return '直到你的下个摸牌阶段前，出牌顺序反转。若为两人对局，改为令下家跳过其下个出牌阶段'
    case 'passHands':
      return '令所有玩家将手牌交给各自的下家'
    case 'leeway':
      return '除炸弹外，跟牌只需牌型与张数相同且更大'
    case 'swapParity':
      return '点数的奇数视为偶数，偶数视为奇数'
    case 'swapCount':
      return '张数的单数视为双数，双数视为单数'
    case 'invertOrder':
      return '除炸弹外，跟牌须牌型与张数相同且小一级'
    case 'winnerDraws':
      return `选择不出不再摸牌，改为每轮的赢家在其下个摸牌阶段摸 ${n} 张牌`
    case 'allRules':
      return rules.length ? `${rules.join('、').replace(/、([^、]*)$/, '与$1')}同时生效` : '所有悖论同时生效'
    case 'guard':
      return '每轮的赢家须优先对此召唤物造成伤害'
    case 'cancelPlay':
      return '令其所出的牌无效并返回其手中，视为其选择不出'
    case 'reflect':
      return '改为由你对其使用该技能牌'
  }
}

/** The card's text, as its face shows it. */
export function abilityText(a: Ability, rules: readonly string[] = []) {
  const effect = effectText(a, rules)
  switch (a.timing) {
    case 'cast':
      if (!isRule(a.verb)) return `${effect}。`
      return a.isLasting ? `直到你的下个摸牌阶段前，${effect}。` : `本出牌阶段，${effect}。`
    case 'beforeDraw':
      return `你的摸牌阶段前，${effect}。`
    case 'afterPlay':
      return `你的出牌阶段后，${effect}。`
    case 'lastWords':
      return `遗言：${effect}。`
    case 'always':
      return `${effect}。`
    case 'when': {
      if (!a.condition) return `${effect}。`
      const c = conditionText(a.condition)
      // A Latin letter or a figure at its end keeps a space before 时 (… J、Q 或 K 时).
      return `当${c}${/[A-Z0-9]$/.test(c) ? ' ' : ''}时，${effect}。`
    }
  }
}
