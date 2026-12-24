// What the world gives and asks by itself, on the admin page: how it is at home and at the stove, what shops are brought
// and errands ask for, how far one is heard, and how its robots and its guards are.

import { affixAt, type FoodAffixId } from '../affixes'
import { GOALS, nearR } from '../alliance'
import { HEALTH_MAX } from '../day'
import { valueOf } from '../economy'
import { ERRANDS, errandsEveryMs } from '../errands'
import { CONSUMING, GEAR_KINDS, type GearKind, STACKS } from '../gear'
import { SENSES, WINDUP } from '../horde'
import '../lying'
import { numberKeys } from '../numbers'
import { type Quality, qualityShares } from '../quality'
import { COOKING, dishLuck } from '../recipes'
import { healsIn } from '../rooms'
import { HOME } from '../rooms/home'
import { broughtTo, lackOf, SHOPS, TRUCK } from '../shops'
import { GUARDS } from '../staff'
import { WALK } from '../walk'
import { cratePay, WORK } from '../work'
import { type GameFunction, HEALTH, type Param, share, times } from './kinds'
import { affixWord, effectWord, gearWord, pickNamed, pickOf, placeWord, QUALITY_WORDS } from './words'

const METRES = { unit: '米' }
const SECONDS = { unit: '秒' }
const MINUTES = { unit: '分钟' }
const COINS = { unit: '金币' }

export const HABITS: readonly GameFunction[] = [
  {
    id: 'consuming',
    name: '进食与用药时的速度',
    group: 'body',
    formula: ['[移动速度] = [步行速度] × {pace}，期间不能奔跑'],
    params: { pace: { name: '速度倍率', ...share } },
    trial: { inputs: [], facts: () => [{ name: '步行速度', unit: '米/秒', value: WALK.v }, { name: '进食与用药时的速度', unit: '米/秒', value: WALK.v * CONSUMING.pace }] },
  },
  {
    id: 'arrival',
    name: '进入世界与复活保护',
    group: 'body',
    formula: ['首次进入世界或复活后 [无敌时间] {proofS}，主动攻击时立即结束', '复活位置 {clearR} 内的智械被移除'],
    params: { proofS: { name: '无敌时间', ...SECONDS }, clearR: { name: '移除智械的范围', ...METRES } },
  },
  {
    id: 'stacks',
    name: '每格数量',
    group: 'body',
    formula: ['食物、药品、弹药与材料的 [每格数量] = {n}；武器与服装每格一件'],
    params: { n: { name: '每格数量', unit: '件' } },
    trial: { inputs: [{ key: 'n', name: '数量', unit: '件', first: 250, from: 1, to: 1000, step: 1 }], facts: ({ n }) => [{ name: '占用格数', unit: '格', value: Math.ceil(n / STACKS.n) }] },
  },
]

/** What a dish's affix does: a share more, kilograms, or neither; and for how long. */
const DISHES: readonly FoodAffixId[] = ['strong', 'tough', 'tireless', 'filling', 'refreshing', 'hearty']
const DISH_DOES: Record<FoodAffixId, string> = { strong: '伤害', tough: '伤害减免', tireless: '体力消耗减少', filling: '饱足时间', refreshing: '', hearty: '轻松负重' }
const dishParams = Object.fromEntries(
  DISHES.flatMap((id) => {
    const told = id === 'hearty' ? { unit: '千克' } : share
    const name = `${affixWord(id)}：${DISH_DOES[id]}`
    return [...(id === 'refreshing' ? [] : [[id, { name: `${name}（最低品质）`, ...told }], [`${id}Best`, { name: `${name}（最高品质）`, ...told }]]), ...(id === 'filling' ? [] : [[`${id}S`, { name: `${affixWord(id)}：持续时间`, ...SECONDS }]])] as [string, Param][]
  }),
)
export const HOME_SHOWN: readonly GameFunction[] = [
  {
    id: 'home',
    name: '住所中的恢复',
    group: 'home',
    formula: [`[站立时每秒恢复${HEALTH}] = {heals}`, `[坐下时每秒恢复${HEALTH}] = {heals} × {sit}`, '[体力恢复速度] × {rests}'],
    params: { heals: { name: `每秒恢复${HEALTH}` }, sit: { name: '坐下时的恢复倍数', ...times }, rests: { name: '体力恢复倍数', ...times } },
    trial: {
      inputs: [{ key: 'health', name: HEALTH, first: 40, from: 1, to: HEALTH_MAX, step: 1 }],
      facts: ({ health }) => (['站立', '坐下'] as const).map((name, i) => ({ name: `${name}时完全恢复所需时间`, ...SECONDS, value: healsIn(HOME, i ? 'sit' : undefined) ? (HEALTH_MAX - health) / healsIn(HOME, i ? 'sit' : undefined) : null, none: '不恢复' })),
    },
  },
  {
    id: 'cooking',
    name: '烹饪',
    group: 'home',
    formula: ['[成品品质系数] = {luck} + {luckMore} × [食材平均品质序号]（普通为 0）', '每次烹饪消耗体力 {cost}'],
    params: { cost: { name: '每次消耗体力' }, luck: { name: '普通食材的品质系数' }, luckMore: { name: '食材品质每高一级增加的品质系数' } },
    pages: [{ id: 'functions/quality', name: '品质概率' }],
    curves: [{ name: '食材品质与成品品质概率', x: { name: '食材品质', from: 0, to: QUALITY_WORDS.length - 1, names: QUALITY_WORDS, isWhole: true }, y: { name: '概率', ...share }, lines: () => [1, 2, 3, 4].map((q) => ({ name: QUALITY_WORDS[q], of: (good) => chanceAt(dishLuck(good), q) })) }],
    trial: { inputs: [pickOf('good', '食材品质', QUALITY_WORDS)], facts: ({ good }) => [{ name: '成品品质系数', value: dishLuck(good) }, ...QUALITY_WORDS.map((name, q) => ({ name, ...share, value: chanceAt(dishLuck(good), q) })), { name: '消耗体力', value: COOKING.cost }] },
  },
  {
    id: 'dishAffixes',
    name: '菜肴词条',
    group: 'home',
    formula: [
      ...DISHES.filter((id) => id !== 'refreshing').map((id) => `[${affixWord(id)}] ${DISH_DOES[id]}增加 {${id}} 至 {${id}Best}${id === 'filling' ? '' : `，持续 {${id}S}`}`.replace('减少增加', '减少')),
      `[${affixWord('refreshing')}] 解除${effectWord('poison')}并免疫 {refreshingS}`,
    ],
    params: dishParams,
    trial: {
      inputs: [pickOf('q', '词条品质', QUALITY_WORDS)],
      facts: ({ q }) => DISHES.filter((id) => id !== 'refreshing').map((id) => ({ name: `${affixWord(id)}：${DISH_DOES[id]}`, ...(id === 'hearty' ? { unit: '千克' } : share), value: affixAt(id, q as Quality).by })),
    },
  },
]
function chanceAt(luck: number, q: number) {
  const shares = qualityShares(luck)
  return shares[q] / shares.reduce((a, b) => a + b, 0)
}

const TASKED = { errandSupplies: '急救站与加油站', errandArms: 'Reeds 枪店', errandPower: '电力工程师', errandComms: '通信工程师', errandNetwork: '网络工程师', errandTraining: '训练工程师' } as const
const asked = Object.entries(TASKED).map(([id, name]): GameFunction => {
  const kinds = numberKeys(id) as GearKind[]
  return { id, name: `搜集差事：${name}`, group: 'trade', formula: [`每项搜集差事从 ${kinds.length} 种物品中随机选取一种`, kinds.map((k) => `[${gearWord(k)}] {${k}}`).join('，')], params: Object.fromEntries(kinds.map((k) => [k, { name: gearWord(k), unit: '件' }])) }
})
const SHOP_INPUT = pickNamed('shop', '商家', SHOPS.map((s) => placeWord(s.id)))
const GOOD_INPUT = { key: 'good', name: '商品', first: GEAR_KINDS.indexOf('water'), get options() { return GEAR_KINDS.flatMap((k, value) => (valueOf(k) ? [{ value, name: gearWord(k) }] : [])) } }
export const TRADE: readonly GameFunction[] = [
  {
    id: 'truck',
    name: '商家补货',
    group: 'trade',
    formula: [
      '每 {everyMin} 补货一次',
      '[缺货率] = {lackCheap} + ({lackDear} − {lackCheap}) × min(1, [基准价] ÷ {dear})',
      '[每批最多数量] = min({lotMost}, {lotWorth} ÷ [基准价] ÷ [品质价格倍数] × [商家进货系数])',
      '[补货数量] = [每批最多数量] × ({lotLeast} 至 100% 之间随机)，至少 1 件',
      '[品质系数] = {luck}',
    ],
    params: {
      everyMin: { name: '补货间隔', ...MINUTES },
      lackCheap: { name: '低价商品缺货率', ...share },
      lackDear: { name: '高价商品缺货率', ...share },
      dear: { name: '高价商品的基准价', ...COINS },
      lotWorth: { name: '每批商品总价值', ...COINS },
      lotMost: { name: '每批最多数量', unit: '件' },
      lotLeast: { name: '每批最低数量比例', ...share },
      luck: { name: '品质系数' },
    },
    pages: [{ id: 'shops', name: '商家' }, { id: 'guns', name: '武器' }],
    curves: [{ name: '基准价与缺货率', x: { name: '基准价', ...COINS, from: 0, to: 400 }, y: { name: '缺货率', ...share }, lines: () => [{ name: '缺货率', of: (price) => TRUCK.lackCheap + (TRUCK.lackDear - TRUCK.lackCheap) * Math.min(1, price / TRUCK.dear) }] }],
    trial: {
      inputs: [SHOP_INPUT, GOOD_INPUT],
      facts: ({ good }) => [{ name: '缺货率', ...share, value: lackOf(GEAR_KINDS[good]) }],
      draw: { name: '补货数量分布', each: '补货', times: 1000, of: ({ shop, good }, rnd) => [`${broughtTo(SHOPS[shop], GEAR_KINDS[good], Math.floor(rnd() * 1e6))} 件`] },
    },
  },
  {
    id: 'errands',
    name: '差事',
    group: 'trade',
    formula: ['每 {everyMin} 更换一次差事，每名玩家在此期间最多接取 {most}', '清剿差事：击毁 {clear}'],
    params: { everyMin: { name: '更换间隔', ...MINUTES }, most: { name: '每次更换前最多接取数', unit: '项' }, clear: { name: '清剿数量', unit: '台' } },
    pages: [{ id: 'functions/pay', name: '差事与工作报酬' }],
    trial: { inputs: [{ key: 'hours', name: '游戏时长', unit: '小时', first: 2, from: 0.5, to: 12, step: 0.5 }], facts: ({ hours }) => [{ name: '最多接取差事', unit: '项', value: Math.floor((hours * 3_600_000) / errandsEveryMs()) * ERRANDS.most }] },
  },
  ...asked,
  {
    id: 'work',
    name: '搬运工作',
    group: 'trade',
    formula: ['每次更换差事前最多搬运 {most}', '每箱消耗体力 {cost}', '搬运时 [移动速度] × {pace}，且不能奔跑'],
    params: { most: { name: '搬运上限', unit: '箱' }, cost: { name: '每箱消耗体力' }, pace: { name: '搬运时速度倍率', ...share } },
    pages: [{ id: 'functions/pay', name: '差事与工作报酬' }],
    trial: { inputs: [], facts: () => [{ name: '搬运上限的总报酬', ...COINS, value: cratePay() * WORK.most }, { name: '搬运上限的总体力消耗', value: WORK.cost * WORK.most }, { name: '搬运时速度', unit: '米/秒', value: WALK.v * WORK.pace }] },
  },
  {
    id: 'lying',
    name: '地面物品保留时间',
    group: 'trade',
    formula: ['丢弃或死亡掉落的物品在 {min} 后消失'],
    params: { min: { name: '保留时间', ...MINUTES } },
  },
  {
    id: 'chat',
    name: '附近频道距离',
    group: 'trade',
    formula: ['[附近频道距离] = {r} + {each} × [通信目标已完成阶段数]'],
    params: { r: { name: '初始距离', ...METRES } },
    others: { each: { name: '每阶段增加的距离', ...METRES, now: () => valueOf('alliance/chatMetres') ?? 0 } },
    pages: [{ id: 'alliance', name: '联盟' }],
    curves: [{ name: '完成阶段数与附近频道距离', x: { name: '阶段数', from: 0, to: GOALS.comms, isWhole: true }, y: { name: '距离', ...METRES }, lines: () => [{ name: '附近频道距离', of: nearR }] }],
  },
]

export const ROBOT_WAYS: readonly GameFunction[] = [
  {
    id: 'senses',
    name: '智械感知',
    group: 'robots',
    formula: ['视觉（前方）：[白天] {day}，[夜间] {night}', '听觉：[步行] {walk}，[奔跑] {run}，[近战攻击] {blow}', '失去目标 {keepS} 后停止追击'],
    params: { day: { name: '白天视觉距离', ...METRES }, night: { name: '夜间视觉距离', ...METRES }, walk: { name: '步行被听见的距离', ...METRES }, run: { name: '奔跑被听见的距离', ...METRES }, blow: { name: '近战攻击被听见的距离', ...METRES }, keepS: { name: '失去目标后的追击时间', ...SECONDS } },
    bars: [{ name: '察觉距离', y: METRES, of: () => [{ name: '白天视觉', value: SENSES.day }, { name: '夜间视觉', value: SENSES.night }, { name: '奔跑声', value: SENSES.run }, { name: '近战攻击声', value: SENSES.blow }, { name: '步行声', value: SENSES.walk }] }],
  },
  {
    id: 'windup',
    name: '智械攻击前摇',
    group: 'robots',
    formula: ['从开始攻击至命中：[近战] {strike}，[喷洒] {spray}，[自爆] {burst}，[警报] {call}', '警报每 {callEveryS} 最多一次'],
    params: { strike: { name: '近战前摇', ...SECONDS }, spray: { name: '喷洒前摇', ...SECONDS }, burst: { name: '自爆前摇', ...SECONDS }, call: { name: '警报前摇', ...SECONDS }, callEveryS: { name: '警报间隔', ...SECONDS } },
    bars: [{ name: '攻击前摇', y: SECONDS, of: () => [{ name: '近战', value: WINDUP.strike }, { name: '喷洒', value: WINDUP.spray }, { name: '自爆', value: WINDUP.burst }, { name: '警报', value: WINDUP.call }] }],
  },
  {
    id: 'guards',
    name: '守卫',
    group: 'robots',
    formula: [`店员：[${HEALTH}] {staffHealth}，每 {staffEveryLeastS} 至 {staffEveryMostS} 射击一次，射击距离 {staffFar}`, `联盟守卫：[${HEALTH}] {health}，每 {everyLeastS} 至 {everyMostS} 射击一次，射击距离 {far}，塔楼上 {towerFar}`],
    params: {
      staffHealth: { name: `店员：${HEALTH}` },
      staffEveryLeastS: { name: '店员：最短射击间隔', ...SECONDS },
      staffEveryMostS: { name: '店员：最长射击间隔', ...SECONDS },
      staffFar: { name: '店员：射击距离', ...METRES },
      health: { name: `联盟守卫：${HEALTH}` },
      everyLeastS: { name: '联盟守卫：最短射击间隔', ...SECONDS },
      everyMostS: { name: '联盟守卫：最长射击间隔', ...SECONDS },
      far: { name: '联盟守卫：射击距离', ...METRES },
      towerFar: { name: '联盟守卫：塔楼上的射击距离', ...METRES },
    },
    bars: [{ name: '射击距离', y: METRES, of: () => [{ name: '联盟守卫（塔楼）', value: GUARDS.towerFar }, { name: '联盟守卫', value: GUARDS.far }, { name: '店员', value: GUARDS.staffFar }] }],
  },
]
