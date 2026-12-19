// The skill cards shuffled into gan deng yan's deck (game.ts), each nothing but data: what it does is written in
// the parts of ability.ts, which the table carries out and its text is written from. A spell (法术) does its thing
// once and is gone; a minion (召唤物) stays in front of its player till its health runs out, with what it does while
// it stands, or as it goes (遗言); a secret (陷阱) lies face down in front of its player till what it waits for
// happens.
//
// Each costs energy (能量) to use: a player gains one for each play they make and one for each card they draw. The
// better a card, the more it costs, and the rarer it is in the deck.
//
// The words a card's text uses, each for one thing only, as a card game's rules are written:
// - 扑克牌 and 技能牌 (法术, 召唤物 and 陷阱); 手牌 is both. 使用: a 技能牌 played from the hand. 对某名玩家使用: a
//   法术 aimed at that one player.
// - 出牌: to play out playing cards (打出), one play (所出的牌, 打出的牌) at a time. 领出 leads, 跟牌 follows, and
//   选择不出 passes (the button's 不出).
// - 牌型: 单张, 对子, 顺子, 连对, 炸弹. 张数: how many cards a play holds; 单数 / 双数 of it.
// - 大小: 3 lowest, then up to K, A, and 2 highest. 大一级 / 小一级: the next higher or lower. 最小的: by 大小.
// - 点数: a play's highest card by 大小, as a number: A 1, J 11, Q 12, K 13, 2 2; 奇数 / 偶数 and 质数 / 合数 of
//   it (1 is neither). Written of the cards just played: 打出的牌点数为奇数.
// - 回合: one player's turn, told only by its two 阶段 and what comes before and after them: 摸牌阶段前, 摸牌阶段
//   (a player draws 1 for each time they 选择不出 since their last turn), 出牌阶段 (they 出牌 or 选择不出), 出牌阶段后.
//   Nothing happens between turns, so a card acts at one of these, or as something is done (当…时). 下个摸牌阶段,
//   下个出牌阶段: the player's next; 跳过出牌阶段 misses only that 阶段 (the player still draws), and is no pass.
//   本出牌阶段: the one under way. A rule lasting 直到你的下个摸牌阶段前 ends as your next turn comes.
// - 轮: from a 领出 till all the others 选择不出 after a play; that play's player is the 轮's 赢家 (赢得一轮), and
//   leads the next.
// - 下家, 上家 (in the order of play as it is now), 一名对手 (whichever other player does what the text says), 所有对手,
//   所有玩家, 你; 其 for the player the text has named. 对手 is never written alone. A text speaks as 你: what
//   another does, it 令s them do.

import { abilityText, ALL_RULES, type Ability, type Verb } from './ability'
import type { Vfx } from './vfx'

export type SkillKind = 'spell' | 'minion' | 'secret'

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'

export type SkillKey =
  | 'overload'
  | 'shadowShift'
  | 'rewind'
  | 'frostNova'
  | 'absoluteZero'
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
  /** How it looks as it acts on the table. */
  vfx: Vfx
}

/** A card with its text, written from what it does. */
export type SkillInfo = SkillCard & { text: string }

export const SKILL_KIND_NAME: Record<SkillKind, string> = { spell: '法术', minion: '召唤物', secret: '陷阱' }
export const RARITY_NAME: Record<Rarity, string> = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' }

/** The words a card's text may open with (遗言：), for what a minion does as it goes: printed in bold. */
export const KEYWORDS = ['遗言'] as const

/** The values a card's text tests a play for (which 牌型, which 点数 or 张数, which way round): printed in bold. */
export const TERMS = ['单张', '对子', '顺子', '连对', '炸弹', '奇数', '偶数', '单数', '双数', '质数', '合数', '小一级', 'J', 'Q', 'K'] as const

/** The most energy a player may hold. */
export const ENERGY_MAX = 10

const CARDS: Record<SkillKey, SkillCard> = {
  overload: { kind: 'spell', name: '过载', cost: 2, rarity: 'common', copies: 4, timing: 'cast', verb: 'draw', who: 'next', n: 2, vfx: { kind: 'lightning', colour: '#67e8f9', power: 2, story: 'A bolt leaps from the cast card to the next player; two cards crackle off the deck along it into their hand.' } },
  shadowShift: { kind: 'spell', name: '转发', cost: 1, rarity: 'common', copies: 4, timing: 'cast', verb: 'give', who: 'next', n: 1, vfx: { kind: 'shadow', colour: '#a78bfa', power: 1, story: 'A shadow hand lifts a card from the caster\'s hand and draws it, trailing smoke, into the next player\'s hand.' } },
  rewind: { kind: 'spell', name: '时光倒流', cost: 1, rarity: 'common', copies: 3, timing: 'cast', verb: 'reverse', who: 'you', n: 1, vfx: { kind: 'time', colour: '#fbbf24', power: 2, story: 'A clock face spreads over the table and its hands spin back; the turn\'s way round sweeps about the other way.' } },
  frostNova: { kind: 'spell', name: '急速冷冻', cost: 2, rarity: 'common', copies: 3, timing: 'cast', verb: 'skip', who: 'next', n: 1, vfx: { kind: 'frost', colour: '#bae6fd', power: 2, story: 'An ice ring bursts from the caster and runs to the next player; their seat freezes over and thaws as the missed turn goes by.' } },
  absoluteZero: { kind: 'spell', name: '绝对零度', cost: 5, rarity: 'legendary', copies: 1, timing: 'cast', verb: 'skip', who: 'allOpponents', n: 1, vfx: { kind: 'frost', colour: '#e0f2fe', power: 3, story: 'The air round the table stills and whitens; frost races out from the caster to every opponent at once and each is sealed in a block of ice, thawing only as their missed turn goes by.' } },
  lawBreak: { kind: 'spell', name: '零日漏洞', cost: 2, rarity: 'rare', copies: 2, timing: 'cast', verb: 'leeway', who: 'you', n: 1, vfx: { kind: 'light', colour: '#fde68a', power: 1, story: 'The play to beat cracks with white light; its shards hang over it for the turn.' } },
  arcaneBlast: { kind: 'spell', name: '电磁脉冲', cost: 2, rarity: 'common', copies: 2, timing: 'cast', verb: 'damage', who: 'allOpponents', n: 1, vfx: { kind: 'lightning', colour: '#c084fc', power: 2, story: 'An electromagnetic pulse rings out from the caster; the shock wave strikes every opponent\'s minion in turn.' } },
  trueSight: { kind: 'spell', name: 'X光机', cost: 1, rarity: 'rare', copies: 2, timing: 'cast', verb: 'removeTraps', who: 'allOpponents', n: 1, vfx: { kind: 'light', colour: '#f8fafc', power: 2, story: 'A scanner\'s ring rises over the table and a line of light runs through it; its beam sweeps each opponent\'s traps, which turn face up and burn away in the light.' } },
  chaosVortex: { kind: 'spell', name: '混沌漩涡', cost: 4, rarity: 'epic', copies: 1, timing: 'cast', verb: 'passHands', who: 'allPlayers', n: 1, vfx: { kind: 'tornado', colour: '#a78bfa', power: 3, story: 'A tornado rises at the centre and sucks up every hand; the cards wheel round in it, then each hand is flung out to the next player.' } },
  sacrifice: { kind: 'spell', name: '献祭', cost: 4, rarity: 'epic', copies: 1, timing: 'cast', verb: 'discardLowest', who: 'you', n: 2, vfx: { kind: 'fire', colour: '#fb923c', power: 2, story: 'The two lowest cards catch fire where they are in the caster\'s hand, curl up black and go to flakes of ash.' } },
  doomsday: { kind: 'spell', name: '死刑宣告', cost: 5, rarity: 'epic', copies: 1, timing: 'cast', verb: 'destroy', who: 'allOpponents', n: 1, vfx: { kind: 'fire', colour: '#ef4444', power: 3, story: 'Meteors fall from above, one on each opponent\'s minion, crushing them one after another.' } },
  soulSwap: { kind: 'spell', name: '移形换位', cost: 6, rarity: 'legendary', copies: 1, timing: 'cast', verb: 'swapHands', who: 'next', n: 1, vfx: { kind: 'light', colour: '#5eead4', power: 3, story: 'Both hands rise as two streams of light, cross in an arc over the table and settle in each other\'s place.' } },

  wraith: { kind: 'minion', name: '怨灵', cost: 0, rarity: 'common', copies: 2, hp: 1, timing: 'lastWords', verb: 'draw', who: 'allPlayers', n: 1, vfx: { kind: 'curse', colour: '#e2e8f0', power: 2, story: 'As it dies the ghost rises and wails; a card drifts from the deck to every player.' } },
  ironGuard: { kind: 'minion', name: '铁壁守卫', cost: 3, rarity: 'common', copies: 2, hp: 3, timing: 'always', verb: 'guard', who: 'you', n: 1, vfx: { kind: 'light', colour: '#cbd5e1', power: 1, story: 'A shield shimmers up before it as it takes a strike meant for another.' } },
  stalker: { kind: 'minion', name: '传销组织', cost: 3, rarity: 'rare', copies: 2, hp: 2, timing: 'when', condition: { who: 'next', test: 'pass' }, verb: 'draw', who: 'them', n: 1, vfx: { kind: 'shadow', colour: '#f87171', power: 1, story: 'As the next player passes, claws slash out of the dark at them; a card follows the slash into their hand.' } },
  echoGolem: { kind: 'minion', name: '回声魔像', cost: 2, rarity: 'common', copies: 2, hp: 2, timing: 'when', condition: { who: 'you', test: 'pair' }, verb: 'draw', who: 'next', n: 1, vfx: { kind: 'light', colour: '#fbbf24', power: 1, story: 'The pair rings out in echoing copies; the echo carries a card from the deck to the next player.' } },
  scavenger: { kind: 'minion', name: '清道夫', cost: 3, rarity: 'rare', copies: 2, hp: 2, timing: 'afterPlay', verb: 'discardLowest', who: 'you', n: 1, vfx: { kind: 'fire', colour: '#f97316', power: 1, story: 'As its player\'s turn ends their lowest card catches fire where it is in the hand and goes to ash.' } },
  shadowWalker: { kind: 'minion', name: '幽影行者', cost: 4, rarity: 'rare', copies: 2, hp: 2, timing: 'when', condition: { who: 'you', test: 'pass' }, verb: 'noDraw', who: 'you', n: 1, vfx: { kind: 'shadow', colour: '#64748b', power: 1, story: 'When its player does not play their seat fades into mist, and in their next draw step the card drawn passes them by.' } },
  selfDestructMech: { kind: 'minion', name: '自爆卡车', cost: 2, rarity: 'rare', copies: 2, hp: 1, timing: 'lastWords', verb: 'damage', who: 'allPlayers', n: 1, vfx: { kind: 'fire', colour: '#f59e0b', power: 3, story: 'Its countdown flashes red; the blast rolls over the table and strikes every minion.' } },
  cursedPuppet: { kind: 'minion', name: '诅咒傀儡', cost: 2, rarity: 'common', copies: 2, hp: 2, timing: 'lastWords', verb: 'give', who: 'next', n: 1, vfx: { kind: 'curse', colour: '#a3a3a3', power: 1, story: 'Its strings snap; one jerks a card from its player\'s hand into the next player\'s.' } },
  abyssLord: { kind: 'minion', name: '深渊领主', cost: 7, rarity: 'legendary', copies: 1, hp: 4, timing: 'beforeDraw', verb: 'draw', who: 'allOpponents', n: 1, vfx: { kind: 'fire', colour: '#b91c1c', power: 2, story: 'As its player\'s turn starts hellfire rises round it; a burning card falls from the deck to each opponent.', summon: 'abyssLord' } },

  snipe: { kind: 'secret', name: '致命狙击', cost: 2, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'single' }, verb: 'draw', who: 'them', n: 2, vfx: { kind: 'light', colour: '#ef4444', power: 1, story: 'A red sight settles on the single played; a shot, and two cards fly to its player.' } },
  oddCurse: { kind: 'secret', name: '奇数诅咒', cost: 1, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'odd' }, verb: 'draw', who: 'them', n: 1, vfx: { kind: 'curse', colour: '#a3e635', power: 1, story: 'A green sigil flares under the player; a chain pulls a card to them.' } },
  absoluteDefense: { kind: 'secret', name: '防爆装甲', cost: 3, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'anyOpponent', test: 'bomb' }, verb: 'cancelPlay', who: 'them', n: 1, vfx: { kind: 'light', colour: '#60a5fa', power: 2, story: 'A barrier rises before the bomb; it bounces off and its cards fly back into the hand they came from.' } },
  mirror: { kind: 'secret', name: '镜像', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'prev', test: 'targeted' }, verb: 'reflect', who: 'them', n: 1, vfx: { kind: 'light', colour: '#e5e7eb', power: 2, story: 'A mirror pane stands before its player; the spell strikes it and turns back to its caster.' } },
  deathTrap: { kind: 'secret', name: '绝命追击', cost: 3, rarity: 'epic', copies: 2, timing: 'when', condition: { who: 'anyOpponent', test: 'lastOne' }, verb: 'draw', who: 'them', n: 2, vfx: { kind: 'curse', colour: '#111827', power: 2, story: 'Black jaws close under the player left with one card; two cards are dragged to them.' } },

  // The curses: traps sprung by what a play's points (its highest card: A is 1, J 11, Q 12, K 13) or its number of cards are.
  evenCurse: { kind: 'secret', name: '偶数诅咒', cost: 1, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'even' }, verb: 'draw', who: 'them', n: 1, vfx: { kind: 'curse', colour: '#22d3ee', power: 1, story: 'A cyan sigil flares under the player; a chain pulls a card to them.' } },
  singleCurse: { kind: 'secret', name: '单数诅咒', cost: 1, rarity: 'common', copies: 2, timing: 'when', condition: { who: 'next', test: 'oddCount' }, verb: 'draw', who: 'them', n: 1, vfx: { kind: 'curse', colour: '#f472b6', power: 1, story: 'A pink sigil flares under the player; a chain pulls a card to them.' } },
  doubleCurse: { kind: 'secret', name: '双数诅咒', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'next', test: 'evenCount' }, verb: 'draw', who: 'them', n: 2, vfx: { kind: 'curse', colour: '#fb7185', power: 2, story: 'A crimson sigil flares under the player; two chains pull two cards to them.' } },
  primeCurse: { kind: 'secret', name: '质数诅咒', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'next', test: 'prime' }, verb: 'draw', who: 'them', n: 2, vfx: { kind: 'curse', colour: '#facc15', power: 2, story: 'A golden sigil of primes flares under the player; two cards are pulled to them.' } },
  compositeCurse: { kind: 'secret', name: '合数诅咒', cost: 2, rarity: 'rare', copies: 2, timing: 'when', condition: { who: 'next', test: 'composite' }, verb: 'draw', who: 'them', n: 2, vfx: { kind: 'curse', colour: '#fb923c', power: 2, story: 'An orange sigil flares under the player; two cards are pulled to them.' } },
  royalCurse: { kind: 'secret', name: '人脸识别', cost: 3, rarity: 'epic', copies: 1, timing: 'when', condition: { who: 'anyOpponent', test: 'royal' }, verb: 'draw', who: 'them', n: 2, vfx: { kind: 'curse', colour: '#22d3ee', power: 2, story: 'A scanner\'s ring stands over the player and its line runs over their face; two cards are pulled to them.' } },
  runCurse: { kind: 'secret', name: '连号钞票', cost: 3, rarity: 'epic', copies: 1, timing: 'when', condition: { who: 'anyOpponent', test: 'run' }, verb: 'draw', who: 'them', n: 3, vfx: { kind: 'curse', colour: '#ef4444', power: 3, story: 'A chain of sigils lights along the run; three cards are pulled to its player.' } },

  // The paradoxes: spells that turn a rule round till their caster's next turn.
  parityParadox: { kind: 'spell', name: '奇偶悖论', cost: 1, rarity: 'common', copies: 2, timing: 'cast', verb: 'swapParity', who: 'allPlayers', n: 1, isLasting: true, vfx: { kind: 'paradox', colour: '#86efac', power: 1, story: 'A book dyed green opens, riffles to its last page and shuts; it falls in into a green star that flies up and leaves the rule where it lands.' } },
  countParadox: { kind: 'spell', name: '单双悖论', cost: 1, rarity: 'common', copies: 2, timing: 'cast', verb: 'swapCount', who: 'allPlayers', n: 1, isLasting: true, vfx: { kind: 'paradox', colour: '#5eead4', power: 1, story: 'A book dyed teal opens, riffles to its last page and shuts; it falls in into a teal star that flies up and leaves the rule where it lands.' } },
  orderParadox: { kind: 'spell', name: '大小悖论', cost: 3, rarity: 'rare', copies: 2, timing: 'cast', verb: 'invertOrder', who: 'allPlayers', n: 1, isLasting: true, vfx: { kind: 'paradox', colour: '#fbbf24', power: 2, story: 'A book dyed amber opens, riffles to its last page and shuts; it falls in into an amber star that flies up and leaves the rule where it lands.' } },
  causeParadox: { kind: 'spell', name: '因果悖论', cost: 4, rarity: 'epic', copies: 1, timing: 'cast', verb: 'winnerDraws', who: 'allPlayers', n: 2, isLasting: true, vfx: { kind: 'paradox', colour: '#fb7185', power: 2, story: 'A book dyed rose opens, riffles to its last page and shuts; it falls in into a rose star that flies up and leaves the rule where it lands.' } },
  allParadox: { kind: 'spell', name: '天地大同', cost: 6, rarity: 'legendary', copies: 1, timing: 'cast', verb: 'allRules', who: 'allPlayers', n: 1, isLasting: true, vfx: { kind: 'paradox', colour: '#f8fafc', power: 3, story: 'A jewelled book riffles, the four marks flashing from its pages; it falls in into one star that parts into four, which fly up one after another, each leaving its rule.' } },
}

/** A card's text, in a set of cards: 所有悖论 (allRules) names the cards whose rules it puts in force (as game.ts does). */
export function textOf(card: Ability, set: Partial<Record<SkillKey, SkillCard>>) {
  const rules = (Object.values(set) as SkillCard[]).filter((c) => c.isLasting && (ALL_RULES as readonly Verb[]).includes(c.verb)).map((c) => c.name)
  return abilityText(card, rules)
}

export const SKILLS = Object.fromEntries(Object.entries(CARDS).map(([k, c]) => [k, { ...c, text: textOf(c, CARDS) }])) as Record<SkillKey, SkillInfo>

export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[]

/**
 * The skill cards as one deal plays them: its table holds them from the deal on, so a card changed (the card
 * manager's 保存) plays so from the next deal, never in one under way.
 */
export type SkillSet = Record<SkillKey, SkillCard>

/** The cards as they stand now, for a deal to hold. */
export function currentSkills(): SkillSet {
  return structuredClone(Object.fromEntries(SKILL_KEYS.map((k) => [k, cardOf(SKILLS[k])]))) as SkillSet
}
const cardOf = ({ text: _, ...card }: SkillInfo): SkillCard => card

/** A deal's cards with their text, as SKILLS has them; a card it lacks, as it stands now. */
export function skillInfos(set: Partial<SkillSet> | undefined): Record<SkillKey, SkillInfo> {
  const cards = { ...SKILLS, ...set }
  return Object.fromEntries(SKILL_KEYS.map((k) => [k, set?.[k] ? { ...set[k], text: textOf(set[k], cards) } : SKILLS[k]])) as Record<SkillKey, SkillInfo>
}

/** On a player's page: the cards as the deal shown plays them, put in SKILLS for all on the page that draws or names them. */
export function showSkills(set: Partial<SkillSet>) {
  const cards = { ...SKILLS, ...set }
  for (const k of SKILL_KEYS) if (set[k]) SKILLS[k] = { ...set[k], text: textOf(set[k], cards) }
}

export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && k in SKILLS
