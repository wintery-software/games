// What a weapon or a gun may be made better with at the workbench: parts put on it, each for one place of it (its
// `category`), of which it has one at the most. A part does one thing or several, some of them for the worse: a drum
// holds far more, and is heavy and kicks. The better it is (affixes.ts affixQuality), the more of the good there is in
// it and the less of the bad.

import { isBlade, swingCost, type GearKind, type Weapon } from './gear'
import type { Gun } from './guns'
import type { Quality } from './quality'

export type Armed = Weapon | Gun

/**
 * A number a part changes. `is`: by a `share` of what it is of itself; by so many, `count`; or a `chance` (or another
 * share) that is nothing of itself. `isLess`: the less, the better. `digits`: how finely it is told, and kept.
 */
type Stat = { name: string; is: 'share' | 'count' | 'chance'; isLess?: boolean; digits: number; unit?: string; of: (g: Armed) => number; put: (g: Armed, v: number) => Partial<Weapon> | Partial<Gun> }
const gun = (g: Armed) => g as Gun
const weapon = (g: Armed) => g as Weapon
export const STATS = {
  damage: { name: '伤害', is: 'share', digits: 0, of: (g) => g.damage, put: (_, damage) => ({ damage }) },
  rate: { name: '攻击速度', is: 'share', digits: 2, of: (g) => 1 / g.everyS, put: (_, v) => ({ everyS: 1 / v }) },
  hits: { name: '耐久度', is: 'share', digits: 0, of: (g) => g.hits, put: (_, hits) => ({ hits }) },
  push: { name: '击退', is: 'share', digits: 2, of: (g) => g.push, put: (_, push) => ({ push }) },
  kg: { name: '重量', is: 'share', isLess: true, digits: 2, of: (g) => g.kg, put: (_, kg) => ({ kg }) },
  critical: { name: '暴击几率', is: 'chance', digits: 2, of: (g) => g.critical ?? 0, put: (_, critical) => ({ critical }) },
  rending: { name: '流血几率', is: 'chance', digits: 2, of: (g) => g.rending ?? 0, put: (_, rending) => ({ rending }) },
  stunning: { name: '停顿几率', is: 'chance', digits: 2, of: (g) => weapon(g).stunning ?? 0, put: (_, stunning) => ({ stunning }) },
  moreXp: { name: '击杀经验', is: 'chance', digits: 2, of: (g) => g.moreXp ?? 0, put: (_, moreXp) => ({ moreXp }) },
  reach: { name: '攻击距离', is: 'share', digits: 2, of: (g) => weapon(g).reach, put: (_, reach) => ({ reach }) },
  effort: { name: '体力消耗', is: 'share', isLess: true, digits: 2, of: (g) => swingCost(weapon(g)), put: (g, v) => ({ easy: 1 - v / swingCost(weapon(g)) }) },
  range: { name: '射程', is: 'share', digits: 1, of: (g) => gun(g).range, put: (_, range) => ({ range }) },
  spread: { name: '散布', is: 'share', isLess: true, digits: 2, unit: '°', of: (g) => gun(g).spreadDeg, put: (_, spreadDeg) => ({ spreadDeg }) },
  reload: { name: '装填时间', is: 'share', isLess: true, digits: 2, of: (g) => gun(g).reloadS, put: (_, reloadS) => ({ reloadS }) },
  holds: { name: '装弹量', is: 'share', digits: 0, of: (g) => gun(g).holds, put: (_, holds) => ({ holds }) },
  heard: { name: '声响范围', is: 'share', isLess: true, digits: 0, of: (g) => gun(g).heard, put: (_, heard) => ({ heard }) },
  through: { name: '穿透', is: 'count', digits: 0, of: (g) => gun(g).through, put: (_, through) => ({ through }) },
} satisfies Record<string, Stat>
export type StatId = keyof typeof STATS
export const statOf = (id: StatId): Stat => STATS[id]
export const statName = (id: StatId, is: Armed['is']) => (id === 'rate' && is === 'gun' ? '射击速度' : STATS[id].name)

/** The places of a weapon a part goes on. */
export const CATEGORIES = {
  feed: '供弹强化',
  round: '子弹强化',
  barrel: '枪管强化',
  sight: '瞄具强化',
  ergonomics: '人体工学强化',
  action: '机件强化',
  edge: '刃口强化',
  body: '刃身强化',
  face: '打击面强化',
  shaft: '柄身强化',
  grip: '握柄强化',
  weight: '配重强化',
  finish: '表面强化',
  extra: '附件强化',
} as const
export type Category = keyof typeof CATEGORIES

/** What it does to one number, at its worst and at its best. */
type Effect = readonly [stat: StatId, from: number, to: number]
/** `effects`: the first is what it is rolled by. `fits`: whether a weapon may have it; what makes one last is of no use to the best, never worn (`isWornOnly`). */
type Part = { name: string; category: Category; effects: readonly [Effect, ...Effect[]]; fits: (kind: GearKind, g: Armed) => boolean; isWornOnly?: boolean }

const among = (...kinds: GearKind[]) => (kind: GearKind) => kinds.includes(kind)
const isGun = (_: GearKind, g: Armed) => g.is === 'gun'
const isMelee = (_: GearKind, g: Armed) => g.is === 'weapon'
const isLong = (_: GearKind, g: Armed) => g.is === 'gun' && g.isLong
const isFed = (feed: Gun['feed']) => (_: GearKind, g: Armed) => g.is === 'gun' && g.feed === feed
const isSelfLoading = (_: GearKind, g: Armed) => g.is === 'gun' && g.feed === 'magazine' && !g.isManual
const isManual = (_: GearKind, g: Armed) => g.is === 'gun' && !!g.isManual
const isCarbine = (kind: GearKind, g: Armed) => isSelfLoading(kind, g) && isLong(kind, g)
const isShotgun = (_: GearKind, g: Armed) => g.is === 'gun' && g.ammo === 'shells'
/** What shoots far enough to look so far. */
const SCOPE_RANGE = 25
/** What goes through so many has rounds too large for a drum. */
const LARGE_THROUGH = 3
const isHandgun = (_: GearKind, g: Armed) => g.is === 'gun' && !g.isLong
const isBulletGun = (_: GearKind, g: Armed) => g.is === 'gun' && g.ammo !== 'shells'
const isSharp = (_: GearKind, g: Armed) => g.is === 'weapon' && g.isSharp
const isBlunt = (_: GearKind, g: Armed) => g.is === 'weapon' && !g.isSharp
/** (Asked of gear.ts only when called: it reads this file before it has made its own `isBlade`, which taken here as it is would be nothing yet.) */
const isBladed = (kind: GearKind) => isBlade(kind)
/** (An axe is sharp, but has a shaft.) */
const isShafted = (kind: GearKind, g: Armed) => g.is === 'weapon' && !isBlade(kind)

const PARTS = {
  // ── Guns ──
  extendedMagazine: { name: '扩容弹匣', category: 'feed', fits: isFed('magazine'), effects: [['holds', 0.2, 0.4], ['kg', 0.1, 0.05]] },
  drum: { name: '弹鼓', category: 'feed', fits: (kind, g) => isSelfLoading(kind, g) && gun(g).through < LARGE_THROUGH, effects: [['holds', 0.6, 1], ['kg', 0.35, 0.2], ['spread', 0.25, 0.15], ['reload', 0.25, 0.15]] },
  quickMagazine: { name: '快拔弹匣', category: 'feed', fits: isFed('magazine'), effects: [['reload', -0.15, -0.3]] },
  coupledMagazines: { name: '并联弹匣', category: 'feed', fits: isCarbine, effects: [['reload', -0.25, -0.4], ['kg', 0.2, 0.1]] },
  bigCylinder: { name: '扩容转轮', category: 'feed', fits: isFed('cylinder'), effects: [['holds', 0.17, 0.34], ['kg', 0.12, 0.06]] },
  speedLoader: { name: '快速装弹器', category: 'feed', fits: isFed('cylinder'), effects: [['reload', -0.2, -0.35]] },
  longTube: { name: '加长弹仓管', category: 'feed', fits: isFed('tube'), effects: [['holds', 0.2, 0.6], ['kg', 0.12, 0.06]] },
  shellCarrier: { name: '侧置弹托', category: 'feed', fits: isFed('tube'), effects: [['reload', -0.2, -0.35], ['kg', 0.08, 0.04]] },
  deepMagazine: { name: '加深弹仓', category: 'feed', fits: isFed('internal'), effects: [['holds', 0.2, 0.6], ['kg', 0.12, 0.06]] },
  stripperClip: { name: '装弹桥夹', category: 'feed', fits: isFed('internal'), effects: [['reload', -0.2, -0.35]] },

  hotLoad: { name: '高压弹', category: 'round', fits: isGun, effects: [['damage', 0.1, 0.18], ['push', 0.15, 0.3], ['spread', 0.2, 0.1], ['hits', -0.2, -0.1]] },
  hollowPoint: { name: '空尖弹', category: 'round', fits: isBulletGun, effects: [['damage', 0.06, 0.12], ['rending', 0.1, 0.2], ['range', -0.2, -0.1]] },
  piercing: { name: '穿甲弹', category: 'round', fits: isBulletGun, effects: [['range', 0.1, 0.2], ['through', 1, 1], ['push', -0.3, -0.15]] },
  // (.300 Blackout is slower than sound already.)
  subsonic: { name: '亚音速弹', category: 'round', fits: (kind, g) => isBulletGun(kind, g) && gun(g).ammo !== 'blackoutRounds', effects: [['heard', -0.12, -0.25], ['spread', -0.05, -0.1], ['damage', -0.1, -0.05]] },
  matchLoad: { name: '比赛级弹', category: 'round', fits: isBulletGun, effects: [['spread', -0.08, -0.15], ['critical', 0.05, 0.1]] },
  bigBuckshot: { name: '大号鹿弹', category: 'round', fits: isShotgun, effects: [['damage', 0.12, 0.2], ['spread', 0.2, 0.1], ['reload', 0.1, 0.05]] },
  platedBuckshot: { name: '镀铜霰弹', category: 'round', fits: isShotgun, effects: [['range', 0.1, 0.2], ['spread', -0.08, -0.15]] },

  longBarrel: { name: '加长枪管', category: 'barrel', fits: isGun, effects: [['range', 0.15, 0.3], ['damage', 0.04, 0.08], ['kg', 0.15, 0.08]] },
  heavyBarrel: { name: '重型枪管', category: 'barrel', fits: isLong, effects: [['spread', -0.12, -0.25], ['hits', 0.1, 0.2], ['kg', 0.25, 0.15]] },
  shortBarrel: { name: '短枪管', category: 'barrel', fits: isLong, effects: [['rate', 0.06, 0.12], ['kg', -0.1, -0.2], ['range', -0.2, -0.1], ['heard', 0.2, 0.1]] },
  // (One is of no use on a revolver: it is loud at its cylinder too.)
  suppressor: { name: '消音器', category: 'barrel', fits: (kind, g) => isGun(kind, g) && gun(g).feed !== 'cylinder', effects: [['heard', -0.3, -0.5], ['kg', 0.15, 0.08], ['range', -0.1, -0.05]] },
  brake: { name: '枪口制退器', category: 'barrel', fits: isGun, effects: [['spread', -0.1, -0.2], ['heard', 0.25, 0.12]] },
  choke: { name: '收束器', category: 'barrel', fits: isShotgun, effects: [['spread', -0.15, -0.28]] },

  redDot: { name: '红点瞄准镜', category: 'sight', fits: isGun, effects: [['spread', -0.08, -0.15], ['rate', 0.03, 0.06]] },
  scope: { name: '高倍瞄准镜', category: 'sight', fits: (kind, g) => isLong(kind, g) && gun(g).range > SCOPE_RANGE, effects: [['range', 0.15, 0.3], ['spread', -0.06, -0.12], ['rate', -0.1, -0.05], ['kg', 0.15, 0.08]] },
  laser: { name: '激光指示器', category: 'sight', fits: isGun, effects: [['critical', 0.08, 0.15]] },

  foregrip: { name: '垂直前握把', category: 'ergonomics', fits: (kind, g) => isCarbine(kind, g) || isShotgun(kind, g), effects: [['spread', -0.1, -0.2], ['kg', 0.06, 0.03]] },
  texturedGrip: { name: '防滑握把', category: 'ergonomics', fits: isGun, effects: [['reload', -0.1, -0.2], ['rate', 0.03, 0.06]] },
  recoilStock: { name: '缓冲枪托', category: 'ergonomics', fits: isLong, effects: [['spread', -0.12, -0.22], ['kg', 0.12, 0.06]] },
  skeletonStock: { name: '骨架枪托', category: 'ergonomics', fits: isLong, effects: [['kg', -0.15, -0.3], ['reload', -0.05, -0.1], ['spread', 0.15, 0.08]] },
  largeGrip: { name: '加大握把', category: 'ergonomics', fits: isHandgun, effects: [['spread', -0.12, -0.22], ['kg', 0.1, 0.05]] },

  lightBolt: { name: '轻量枪机', category: 'action', fits: isSelfLoading, effects: [['rate', 0.1, 0.18], ['hits', -0.2, -0.1]] },
  polishedBolt: { name: '抛光枪机', category: 'action', fits: isManual, effects: [['rate', 0.08, 0.15]] },
  matchTrigger: { name: '比赛扳机', category: 'action', fits: isGun, effects: [['rate', 0.06, 0.12], ['critical', 0.03, 0.06]] },
  chromedAction: { name: '镀铬机件', category: 'action', fits: isGun, isWornOnly: true, effects: [['hits', 0.3, 0.6]] },
  killCounter: { name: '击杀计数器', category: 'action', fits: isGun, effects: [['moreXp', 0.2, 0.4]] },

  // ── What cuts ──
  honedEdge: { name: '精磨刃口', category: 'edge', fits: isSharp, effects: [['damage', 0.08, 0.15], ['hits', -0.1, -0.05]] },
  razorEdge: { name: '剃刀刃口', category: 'edge', fits: isSharp, effects: [['critical', 0.1, 0.18], ['hits', -0.2, -0.1]] },
  serratedEdge: { name: '锯齿刃口', category: 'edge', fits: isBladed, effects: [['rending', 0.2, 0.35], ['rate', -0.08, -0.04]] },

  groovedBlade: { name: '血槽刃身', category: 'body', fits: isBladed, effects: [['rending', 0.15, 0.3], ['kg', -0.05, -0.1]] },
  longBlade: { name: '加长刃身', category: 'body', fits: isBladed, effects: [['reach', 0.12, 0.22], ['kg', 0.2, 0.1], ['rate', -0.08, -0.04]] },
  thickBlade: { name: '加厚刃身', category: 'body', fits: isBladed, effects: [['damage', 0.06, 0.12], ['push', 0.2, 0.4], ['kg', 0.3, 0.15]] },
  hollowBlade: { name: '镂空刃身', category: 'body', fits: isBladed, effects: [['rate', 0.06, 0.12], ['kg', -0.15, -0.3], ['hits', -0.2, -0.1]] },
  carbonSteelBlade: { name: '高碳钢刃身', category: 'body', fits: isBladed, isWornOnly: true, effects: [['hits', 0.3, 0.6]] },

  // ── What strikes ──
  thickFace: { name: '加厚打击面', category: 'face', fits: isBlunt, effects: [['damage', 0.1, 0.18], ['push', 0.15, 0.3], ['kg', 0.2, 0.1], ['rate', -0.08, -0.04]] },
  rivetedFace: { name: '铆钉打击面', category: 'face', fits: isBlunt, effects: [['rending', 0.15, 0.3], ['kg', 0.1, 0.05]] },
  spikedFace: { name: '尖刺打击面', category: 'face', fits: isBlunt, effects: [['critical', 0.1, 0.18], ['hits', -0.2, -0.1]] },
  electrodes: { name: '高压电极', category: 'face', fits: among('stunBaton'), effects: [['stunning', 0.15, 0.3], ['kg', 0.1, 0.05]] },

  longShaft: { name: '加长柄身', category: 'shaft', fits: isShafted, effects: [['reach', 0.1, 0.2], ['effort', 0.15, 0.08]] },
  carbonShaft: { name: '碳纤维柄身', category: 'shaft', fits: isShafted, effects: [['rate', 0.06, 0.12], ['kg', -0.15, -0.3], ['hits', -0.2, -0.1]] },
  steelCoreShaft: { name: '钢芯柄身', category: 'shaft', fits: isShafted, isWornOnly: true, effects: [['hits', 0.3, 0.6], ['kg', 0.15, 0.08]] },

  // ── Both ──
  cordWrap: { name: '防滑缠绳', category: 'grip', fits: isMelee, effects: [['rate', 0.05, 0.1], ['effort', -0.05, -0.1]] },
  dampedGrip: { name: '减震握柄', category: 'grip', fits: isMelee, effects: [['effort', -0.15, -0.3]] },
  longGrip: { name: '加长握柄', category: 'grip', fits: isBladed, effects: [['reach', 0.1, 0.2], ['effort', 0.15, 0.08]] },

  forwardWeight: { name: '前置配重', category: 'weight', fits: isMelee, effects: [['damage', 0.06, 0.12], ['push', 0.2, 0.4], ['effort', 0.2, 0.1]] },
  balancedWeight: { name: '平衡配重', category: 'weight', fits: isMelee, effects: [['critical', 0.08, 0.15], ['effort', -0.05, -0.1]] },
  lightWeight: { name: '轻量化配重', category: 'weight', fits: isMelee, effects: [['rate', 0.06, 0.12], ['kg', -0.1, -0.2], ['push', -0.3, -0.15]] },

  rustproof: { name: '防锈涂层', category: 'finish', fits: isMelee, isWornOnly: true, effects: [['hits', 0.3, 0.6]] },
  slickCoating: { name: '特氟龙涂层', category: 'finish', fits: isMelee, effects: [['rate', 0.06, 0.12]] },
  killNotches: { name: '战绩刻痕', category: 'finish', fits: isMelee, effects: [['moreXp', 0.2, 0.4]] },

  lanyard: { name: '防脱腕绳', category: 'extra', fits: isMelee, effects: [['effort', -0.1, -0.2]] },
  spikedGuard: { name: '带刺护手', category: 'extra', fits: isMelee, effects: [['stunning', 0.1, 0.2], ['kg', 0.08, 0.04]] },
} satisfies Record<string, Part>
export type WeaponAffixId = keyof typeof PARTS
export const WEAPON_AFFIX_IDS = Object.keys(PARTS) as WeaponAffixId[]
export const partOf = (id: WeaponAffixId): Part => PARTS[id]
export const isWeaponAffix = (id: string): id is WeaponAffixId => Object.hasOwn(PARTS, id)

/** Whether where a gun with these on it would shoot is shown (aimLine.ts): only with something to aim by (the user's rule, 2026-12-23). */
export const hasSight = (affixes: readonly { id: string }[] = []) => affixes.some(({ id }) => isWeaponAffix(id) && partOf(id).category === 'sight')

/** Those a weapon may still be given, besides the ones it is to keep: none for a place that has one. */
export const openTo = (kind: GearKind, g: Armed, q: Quality, kept: readonly { id: string }[]) => {
  const taken = new Set(kept.flatMap(({ id }) => (isWeaponAffix(id) ? [partOf(id).category] : [])))
  return WEAPON_AFFIX_IDS.filter((id) => {
    const { category, fits, isWornOnly } = partOf(id)
    return !taken.has(category) && fits(kind, g) && !(isWornOnly && q === 4)
  })
}

/** All that one does to a weapon, by how much of the first of it there is; of what lasts for ever, none of how long it lasts. */
export function effectsOn(g: Armed, id: WeaponAffixId, by: number): { stat: StatId; by: number }[] {
  const { effects } = partOf(id)
  const [, worst, best] = effects[0]
  const at = (by - worst) / (best - worst)
  return effects.flatMap(([stat, from, to], i) => (stat === 'hits' && g.hits === Infinity ? [] : [{ stat, by: i ? +(from + (to - from) * at).toFixed(2) : by }]))
}
/** How much that comes to in the weapon's own number, to so many digits; of what is whole, one at the least. */
export function changeOf(g: Armed, stat: StatId, by: number): number {
  const { is, of, digits } = statOf(stat)
  if (is !== 'share') return by
  return +(of(g) * by).toFixed(digits) || (digits ? 0 : Math.sign(by))
}
/** Whatever is taken off a number, so much of it is left. */
const LEAST = 0.2
/** A weapon with these on it. Each does what it does to the weapon as it is without any, and all of it is added up: what each is told to do comes to what the weapon does. */
export function withParts(g: Armed, affixes: readonly { id: string; by: number }[]): Armed {
  const sums = new Map<StatId, number>()
  for (const { id, by } of affixes) if (isWeaponAffix(id)) for (const e of effectsOn(g, id, by)) sums.set(e.stat, (sums.get(e.stat) ?? 0) + changeOf(g, e.stat, e.by))
  return [...sums].reduce<Armed>((now, [stat, sum]) => {
    const { of, put } = statOf(stat)
    return { ...now, ...put(g, +Math.max(of(g) * LEAST, of(g) + sum).toFixed(4)) } as Armed
  }, g)
}
