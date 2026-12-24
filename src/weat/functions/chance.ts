// What comes by chance, and how good it is, on the admin page.

import { affixQuality, rollWeaponAffix } from '../affixes'
import { POINTS_MAX } from '../attributes'
import { AFFIX_COST, benchCost, BENCH_MOST, chanceOf, type Odds, scrapOf } from '../forge'
import { gearOf, type GearKind, newStack, type Weapon } from '../gear'
import { type Gun, GUNS } from '../guns'
import { BOX_KINDS, type BoxKind, boxOf, lootOf, refillMs } from '../loot'
import { numberKeys } from '../numbers'
import { graded, PRICE_TIMES, QUALITIES, type Quality, qualityShares, rollQuality } from '../quality'
import { dropsOf } from '../robots'
import type { Food } from '../gear'
import { HEALTH, type Draw, type GameFunction, type Param, share } from './kinds'
import { boxWord, gearWord, pickOf, QUALITY_WORDS } from './words'

const qualityOf = (word: string) => (QUALITY_WORDS.includes(word) ? (QUALITY_WORDS.indexOf(word) as Quality) : undefined)
const byQuality = { among: () => QUALITY_WORDS, qualityOf } satisfies Partial<Draw>
/** How often each comes, of all that there are. */
function chances(luck: number) {
  const shares = qualityShares(luck)
  const all = shares.reduce((a, b) => a + b, 0)
  return shares.map((n) => n / all)
}
const QUALITY_AXIS = { name: '品质', from: 0, to: QUALITIES.length - 1, names: QUALITY_WORDS, isWhole: true }
const NTH_AXIS = { name: '词条', from: 1, to: AFFIX_COST.length, isWhole: true }
const LUCK_INPUT = { key: 'luck', name: '品质系数', first: 1, from: 0, to: 5, step: 0.05 }
const each = (n: number, key: string, name: (i: number) => string, more: Omit<Param, 'name'> = {}, from = 1) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${key}${from + i}`, { name: name(from + i), ...more }]))
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

const FORGE_INPUTS = [
  pickOf('parts', '零件品质', QUALITY_WORDS),
  { key: 'bench', name: '工作台等级', first: 1, from: 1, to: BENCH_MOST, step: 1 },
  { key: 'craft', name: '技巧', unit: '点', first: 0, from: 0, to: POINTS_MAX, step: 1 },
  { key: 'luck', name: '运气', ...share, first: 0, from: -0.5, to: 1, step: 0.01 },
]
const oddsOf = ({ parts, bench, craft, luck }: Readonly<Record<string, number>>): Odds => ({ parts: parts as Quality, bench, points: { craft }, luck })

/** By tenths of all it lasts. */
const TENTHS = Array.from({ length: 10 }, (_, i) => `${i * 10}% 至 ${(i + 1) * 10}%`)
const tenthOf = (left: number) => TENTHS[Math.min(9, Math.floor(left * 10))]
const isOldGun = (kind: GearKind) => kind in GUNS && !!(gearOf(kind) as Gun).isOld
/** How much of each weapon among them is left. */
const leftIn = (stacks: ReturnType<typeof lootOf>, isIt: (kind: GearKind) => boolean) => stacks.flatMap((s) => (s.left !== undefined && isIt(s.kind) ? [tenthOf(s.left / newStack(s.kind, 0, 1, s.q ?? 0).left!)] : []))
const roundsIn = (stacks: ReturnType<typeof lootOf>) => stacks.flatMap((s) => (gearOf(s.kind).is === 'ammo' ? [`${s.n} 发`] : []))
/** (Boxes that hold much of what is asked for.) */
const FOUND: readonly { name: string; of: (rnd: () => number) => string[] }[] = [
  { name: '武器剩余耐久', of: (rnd) => leftIn(lootOf('tools', 0, rnd), (k) => gearOf(k).is === 'weapon') },
  { name: '老式枪械剩余耐久', of: (rnd) => leftIn(lootOf('evidence', 0, rnd), isOldGun) },
  { name: '弹药数量', of: (rnd) => roundsIn(lootOf('equipment', 0, rnd)) },
]
const DROPPED: typeof FOUND = [
  { name: '武器剩余耐久', of: (rnd) => leftIn(dropsOf('riot', 0, rnd), (k) => gearOf(k).is === 'weapon') },
  { name: '弹药数量', of: (rnd) => roundsIn(dropsOf('riot', 0, rnd)) },
]

export const CHANCES: readonly GameFunction[] = [
  {
    id: 'quality',
    name: '品质概率',
    group: 'chance',
    formula: ['[某品质权重] = [基础权重] × [品质系数] ^ [品质序号]（普通为 0，权重为 1）', `基础权重：${QUALITY_WORDS.slice(1).map((w, i) => `[${w}] {share${i + 1}}`).join('，')}`, '[概率] = [权重] ÷ [权重总和]'],
    params: each(4, 'share', (q) => `${QUALITY_WORDS[q]}基础权重`),
    curves: [{ name: '品质系数与概率', x: { name: '品质系数', from: 0, to: 3 }, y: { name: '概率', ...share }, lines: () => upTo(4).map((q) => ({ name: QUALITY_WORDS[q], of: (luck) => chances(luck)[q] })) }],
    trial: {
      inputs: [LUCK_INPUT],
      facts: ({ luck }) => chances(luck).map((value, q) => ({ name: QUALITY_WORDS[q], ...share, value })),
      draw: { name: '品质分布', each: '获得物品', times: 1000, of: ({ luck }, rnd) => [QUALITY_WORDS[rollQuality(luck, rnd)]], ...byQuality },
    },
  },
  {
    id: 'grades',
    name: '品质增益',
    group: 'chance',
    formula: ['[数值] = [普通品质数值] × [该品质的倍数]'],
    params: {
      ...each(4, 'damage', (q) => `${QUALITY_WORDS[q]}：伤害`, { unit: '倍' }),
      ...each(3, 'lasts', (q) => `${QUALITY_WORDS[q]}：耐久度`, { unit: '倍' }),
      ...each(4, 'nourishes', (q) => `${QUALITY_WORDS[q]}：食物效果`, { unit: '倍' }),
      ...each(4, 'price', (q) => `${QUALITY_WORDS[q]}：价格`, { unit: '倍' }),
    },
    curves: [
      {
        name: '品质与武器、食物效果',
        x: QUALITY_AXIS,
        y: { name: '倍数', unit: '倍' },
        // (Of things with large numbers: a thing's own are told in whole ones.)
        lines: () => {
          const [w, f] = [{ ...(gearOf('bat') as Weapon), damage: 1000, hits: 1000 }, { ...(gearOf('sandwich') as Food), health: 1000 }]
          const lasts = (q: number) => (graded(w, q as Quality) as Weapon).hits / 1000
          return [
            { name: '伤害', of: (q) => (graded(w, q as Quality) as Weapon).damage / 1000 },
            { name: '耐久度', of: (q) => (Number.isFinite(lasts(q)) ? lasts(q) : null) },
            { name: '食物效果', of: (q) => (graded(f, q as Quality) as Food).health / 1000 },
          ]
        },
      },
      { name: '品质与价格', x: QUALITY_AXIS, y: { name: '倍数', unit: '倍' }, lines: () => [{ name: '价格', of: (q) => PRICE_TIMES[q] }] },
    ],
    trial: {
      inputs: [pickOf('q', '品质', QUALITY_WORDS, 1)],
      facts: ({ q }) => {
        const w = graded(gearOf('bat'), q as Quality) as Weapon
        return [
          { name: `${gearWord('bat')}：单次伤害`, value: w.damage },
          { name: `${gearWord('bat')}：耐久度`, unit: '次', value: Number.isFinite(w.hits) ? w.hits : null, none: '不会损坏' },
          { name: `${gearWord('sandwich')}：恢复${HEALTH}`, value: (graded(gearOf('sandwich'), q as Quality) as Food).health },
          { name: '价格倍数', unit: '倍', value: PRICE_TIMES[q] },
        ]
      },
    },
  },
  {
    id: 'affixes',
    name: '词条品质',
    group: 'chance',
    formula: ['[某品质权重] = [基础权重] × {luck} ^ [品质序号]'],
    params: { luck: { name: '词条品质系数' } },
    bars: [{ name: '词条品质概率', y: share, of: () => QUALITY_WORDS.map((name) => ({ name, value: affixChances()[QUALITY_WORDS.indexOf(name)] })) }],
    trial: { inputs: [], draw: { name: '词条品质分布', each: '获得词条', times: 1000, of: (_, rnd) => [QUALITY_WORDS[affixQuality(rollWeaponAffix('bat', 4, [], rnd))]], ...byQuality } },
  },
  {
    id: 'forge',
    name: '强化成功率',
    group: 'chance',
    formula: [`[成功率] = max({least}, min(1, [词条基础成功率] + [技巧加成] + {bench} × ([工作台等级] − 1) + [零件加成] + [运气]))`, `词条基础成功率：${upTo(5).map((n) => `{chance${n}}`).join('，')}`, `零件加成：${QUALITY_WORDS.slice(1).map((w, i) => `[${w}] {parts${i + 2}}`).join('，')}`],
    params: { ...each(5, 'chance', (n) => `第 ${n} 条词条基础成功率`, share), bench: { name: '工作台每级加成', ...share }, ...each(4, 'parts', (n) => `${QUALITY_WORDS[n - 1]}零件加成`, share, 2), least: { name: '最低成功率', ...share } },
    curves: [
      {
        name: '词条与成功率',
        x: NTH_AXIS,
        y: { name: '成功率', ...share },
        lines: () => [{ name: `${QUALITY_WORDS[0]}零件，1 级工作台`, of: (n) => chanceOf(n - 1, { parts: 0, bench: 1, luck: 0 }) }, { name: `${QUALITY_WORDS[4]}零件，${BENCH_MOST} 级工作台`, of: (n) => chanceOf(n - 1, { parts: 4, bench: BENCH_MOST, luck: 0 }) }],
      },
    ],
    trial: {
      inputs: [...FORGE_INPUTS, { key: 'nth', name: '强化的词条', first: 1, from: 1, to: AFFIX_COST.length, step: 1 }],
      facts: (given) => AFFIX_COST.map((_, i) => ({ name: `第 ${i + 1} 条词条`, ...share, value: chanceOf(i, oddsOf(given)) })),
      draw: { name: '强化结果分布', each: '强化', times: 1000, of: (given, rnd) => [rnd() < chanceOf(given.nth - 1, oddsOf(given)) ? '成功' : '失败'], among: () => ['成功', '失败'] },
    },
  },
  {
    id: 'forgeCosts',
    name: '强化与拆解',
    group: 'chance',
    formula: [`每条词条所需零件：${upTo(5).map((n) => `{affix${n}}`).join('，')}`, `工作台升级所需零件：${upTo(4).map((n) => `{bench${n}}`).join('，')}`, `拆解所得零件：${QUALITY_WORDS.map((w, i) => `[${w}] {scrap${i + 1}}`).join('，')}`],
    params: { ...each(5, 'affix', (n) => `第 ${n} 条词条所需零件`, { unit: '个' }), ...each(4, 'bench', (n) => `工作台 ${n} 级升至 ${n + 1} 级所需零件`, { unit: '个' }), ...each(5, 'scrap', (n) => `拆解${QUALITY_WORDS[n - 1]}武器所得零件`, { unit: '个' }) },
    curves: [
      { name: '词条所需零件', x: NTH_AXIS, y: { name: '零件', unit: '个' }, lines: () => [{ name: '每次所需', of: (n) => AFFIX_COST[n - 1] }, { name: '平均所需', of: (n) => AFFIX_COST[n - 1] / chanceOf(n - 1, { parts: 0, bench: 1, luck: 0 }) }] },
      { name: '拆解所得零件', x: QUALITY_AXIS, y: { name: '零件', unit: '个' }, lines: () => [{ name: '拆解所得', of: (q) => scrapOf(newStack('bat', 0, 1, q as Quality)) }] },
    ],
    trial: {
      inputs: FORGE_INPUTS,
      facts: (given) => {
        const all = AFFIX_COST.reduce((sum, cost, i) => sum + cost / chanceOf(i, oddsOf(given)), 0)
        return [
          { name: '全部词条平均所需零件', unit: '个', value: all },
          { name: `相当于拆解${QUALITY_WORDS[given.parts]}武器`, unit: '件', value: scrapOf(newStack('bat', 0, 1, given.parts as Quality)) ? Math.ceil(all / scrapOf(newStack('bat', 0, 1, given.parts as Quality))) : null, none: '无法获得零件' },
          { name: '工作台升至最高级所需零件', unit: '个', value: upTo(BENCH_MOST - 1).reduce((sum, n) => sum + (n >= given.bench ? benchCost(n)! : 0), 0) },
        ]
      },
    },
  },
  {
    id: 'found',
    name: '搜索所得物品状态',
    group: 'chance',
    formula: ['[剩余耐久或保质期] = {least} 至 {most} 之间随机', '[老式枪械剩余耐久] = {oldLeast} 至 {oldMost} 之间随机', '[弹药数量] = {roundsLeast} 至 {roundsMost} 之间随机', '绷带、止痛药、饮水与零食：[数量] = 1 至 {many} 之间随机'],
    params: {
      least: { name: '最低剩余比例', ...share },
      most: { name: '最高剩余比例', ...share },
      oldLeast: { name: '老式枪械最低剩余比例', ...share },
      oldMost: { name: '老式枪械最高剩余比例', ...share },
      many: { name: '绷带、止痛药、饮水与零食最多数量', unit: '件' },
      roundsLeast: { name: '最少弹药数', unit: '发' },
      roundsMost: { name: '最多弹药数', unit: '发' },
    },
    trial: { inputs: [pickOf('what', '统计内容', FOUND.map((f) => f.name))], draw: { name: '状态分布', each: '搜索容器', times: 3000, of: ({ what }, rnd) => FOUND[what].of(rnd), among: ({ what }) => (what < 2 ? TENTHS : []) } },
  },
  {
    id: 'drops',
    name: '智械掉落物品状态',
    group: 'chance',
    formula: ['[武器剩余耐久] = {least} 至 {most} 之间随机', '[弹药数量] = {rounds} 至 {rounds} + {roundsMore} 之间随机'],
    params: { least: { name: '最低剩余耐久', ...share }, most: { name: '最高剩余耐久', ...share }, rounds: { name: '最少弹药数', unit: '发' }, roundsMore: { name: '随机增加的最多弹药数', unit: '发' } },
    trial: { inputs: [pickOf('what', '统计内容', DROPPED.map((f) => f.name))], draw: { name: '状态分布', each: '击毁防暴机', times: 3000, of: ({ what }, rnd) => DROPPED[what].of(rnd), among: ({ what }) => (what < 1 ? TENTHS : []) } },
  },
  {
    id: 'refill',
    name: '容器补充时间',
    group: 'chance',
    formula: ['[补充时间] = {leastMin} 至 {mostMin} 之间随机'],
    params: { leastMin: { name: '最短时间', unit: '分钟' }, mostMin: { name: '最长时间', unit: '分钟' } },
    curves: [{ name: '随机数与补充时间', x: { name: '随机数', from: 0, to: 1 }, y: { name: '补充时间', unit: '分钟' }, lines: () => [{ name: '补充时间', of: (r) => refillMs(() => r) / 60_000 }] }],
    trial: {
      inputs: [{ key: 'n', name: '容器数', unit: '个', first: 20, from: 1, to: 200, step: 1 }],
      facts: ({ n }) => [{ name: '平均补充时间', unit: '分钟', value: refillMs(() => 0.5) / 60_000 }, { name: '每小时补充的容器数', unit: '个', value: (n * 3_600_000) / refillMs(() => 0.5) }],
      draw: { name: '补充时间分布', each: '清空容器', times: 1000, of: (_, rnd) => [`${Math.floor(refillMs(rnd) / 300_000) * 5} 分钟起`] },
    },
  },
]

function affixChances() {
  const came = QUALITIES.map(() => 0)
  // (Chance gone through evenly: only the first throw of the three that are, of how good it is, is told apart here.)
  const n = 2000
  for (let i = 0; i < n; i++) {
    let k = 0
    came[affixQuality(rollWeaponAffix('bat', 4, [], () => (k++ === 2 ? (i + 0.5) / n : 0.5)))]++
  }
  return came.map((c) => c / n)
}

/** (A car's trunk is called the same in the game, whether it stands there or was driven until just now.) */
const BOX_NAMES: Partial<Record<BoxKind, string>> = { trunk: '停放车辆后备箱', carTrunk: '逃难车辆后备箱' }
export const BOXES_SHOWN: readonly GameFunction[] = BOX_KINDS.map((kind) => {
  const shares = () => Object.entries(boxOf(kind).shares) as [GearKind, number][]
  const own = shares().filter(([what]) => numberKeys(`box-${kind}`).includes(what))
  return {
    id: `box-${kind}`,
    name: BOX_NAMES[kind] ?? boxWord(kind),
    group: 'boxes',
    formula: ['[物品数] = {least} 至 {most} 之间随机', '[某物品的概率] = [该物品权重] ÷ [权重总和]', '[品质系数] = {luck}'],
    params: { s: { name: '搜索时间', unit: '秒' }, least: { name: '最少物品数', unit: '件' }, most: { name: '最多物品数', unit: '件' }, luck: { name: '品质系数' }, ...Object.fromEntries(own.map(([what]) => [what, { name: `${gearWord(what)}权重` }])) },
    bars: [
      {
        name: '每件物品的概率',
        y: share,
        of: () => {
          const all = shares().reduce((sum, [, n]) => sum + n, 0)
          return shares().map(([what, n]) => ({ name: gearWord(what), value: all ? n / all : 0 }))
        },
      },
    ],
    trial: {
      inputs: [pickOf('by', '统计方式', ['品质', '物品'])],
      draw: {
        name: '所得物品分布',
        each: '搜索容器',
        times: 1000,
        of: ({ by }, rnd) => {
          const got = lootOf(kind, 0, rnd)
          return got.length ? got.map((s) => (by ? gearWord(s.kind) : QUALITY_WORDS[s.q ?? 0])) : ['无物品']
        },
        among: ({ by }) => (by ? [] : ['无物品', ...QUALITY_WORDS]),
        qualityOf,
      },
    },
  } satisfies GameFunction
})
