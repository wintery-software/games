// What things cost, what is given for them, and what work brings, on the admin page. Most of what these go by is of the
// economy (economy.ts), and set on its own pages: here it is only tried otherwise.

import { EVERYWHERE, payOf, type Rate, rateOf, RATES, sellsOf, valueOf, withEconomy } from '../economy'
import { RATE_NAMES } from '../economyFields'
import { ERRANDS, giverAt, NEAR_GATEWAY, payFor, SPOTS, type Task } from '../errands'
import { GEAR_KINDS, gearIn, lastsOf, newStack } from '../gear'
import { changeOf, FOLLOWED, isToAgree, nextValue, SERIES } from '../market'
import { classOf } from '../priceRates'
import type { Quality } from '../quality'
import { cashOf, cheapest, freshTimes, offerFor, priceAt, SHOPS, usualPriceAt, worthOf } from '../shops'
import { WORK, cratePay } from '../work'
import type { Fact, GameFunction, Given, Input } from './kinds'
import { share, times } from './kinds'
import { gearOptions, pickNamed, pickOf, placeWord, QUALITY_WORDS } from './words'

const COINS = { unit: '金币' }
const PRICE_PAGES = [{ id: 'price-rates', name: '物价系数' }, { id: 'goods', name: '商品价格' }, { id: 'shops', name: '商家' }, { id: 'market', name: '实际物价' }]
const CLASSES = RATES.filter((r) => r !== 'rate/all' && r !== 'rate/income')
const rate = (of: Rate) => ({ name: RATE_NAMES[of], unit: '倍', now: () => rateOf(of) })

/** (What has a price is known once the economy is.) */
const GOOD_INPUT: Input = {
  key: 'good',
  name: '商品',
  first: GEAR_KINDS.indexOf('water'),
  get options() {
    return gearOptions(GEAR_KINDS).filter(({ value }) => valueOf(GEAR_KINDS[value]))
  },
}
const goodOf = ({ good }: Given) => GEAR_KINDS[good]
const SHOP_INPUT = pickNamed('shop', '商家', SHOPS.map((s) => placeWord(s.id)))
const QUALITY_INPUT = pickOf('quality', '品质', QUALITY_WORDS)
const CLASS_INPUT: Input = { key: 'class', name: '类别系数', ...times, first: (g) => rateOf(classOf(goodOf(g))), from: 0.1, to: 100, step: 0.1 }
const ALL_INPUT: Input = { key: 'all', name: '全局倍率', ...times, first: () => rateOf('rate/all'), from: 0.1, to: 10, step: 0.1 }
const INCOME_INPUT: Input = { key: 'income', name: '报酬与收购资金系数', ...times, first: () => rateOf('rate/income'), from: 0.1, to: 20, step: 0.1 }
const ratesOf = (g: Given) => ({ [classOf(goodOf(g))]: g.class, 'rate/all': g.all, ...(g.income !== undefined && { 'rate/income': g.income }) })

/** An index of 100, moved by so much. */
const moved = (change: number) => ({ level: 100, nextLevel: 100 * (1 + change) })
/** What a shop asks for a thing once its index has moved so: with a price of the shop's own, or none that follows, no other. */
function asked(g: Given, change: number) {
  const good = goodOf(g)
  const shop = SHOPS[g.shop]
  const base = valueOf(good) ?? 0
  const next = FOLLOWED[good] ? nextValue({ value: base, ...moved(change) }) : base
  return withEconomy({ [EVERYWHERE]: { ...ratesOf(g), [good]: next }, [shop.id]: { [sellsOf(good)]: 1 } }, () => ({ next: valueOf(good, shop.id) ?? usualPriceAt(shop, good), asked: priceAt(shop, good, g.quality as Quality) }))
}

/** What a shop gives for so many of a thing with such a share left of what it keeps or lasts. */
function offered(g: Given, left = g.left) {
  const good = goodOf(g)
  const stack = newStack(good, 0, 1, g.quality as Quality)
  const lasts = lastsOf(gearIn(stack))
  if (stack.until !== undefined) stack.until *= left
  if (lasts) stack.left = lasts * left
  return withEconomy({ [EVERYWHERE]: ratesOf(g) }, () => ({ worth: worthOf(good), least: cheapest(good, g.quality as Quality), cash: cashOf(SHOPS[g.shop]), one: offerFor(SHOPS[g.shop], stack, 1, 0), all: offerFor(SHOPS[g.shop], stack, g.n, 0) }))
}

const GIVER = 'aid'
const SCOUTED = NEAR_GATEWAY.map((spot) => ({ spot, name: SPOTS[spot].name }))
const paid = (task: Task) => payFor(GIVER, task)

export const PRICES: readonly GameFunction[] = [
  {
    id: 'market',
    name: '物价指数与售价',
    group: 'prices',
    formula: [
      '[新基准价] = [基准价] × [新物价指数] ÷ [原物价指数]',
      '[指数变动幅度] = |[新物价指数] ÷ [原物价指数] − 1|，超过 {changeMost} 时须经管理员确认',
      '[售价] = max(1, 四舍五入([基准价] × [商家售价系数] × [类别系数] × [全局倍率] × [品质倍率]))',
    ],
    terms: [
      { name: '物价指数', text: '美国劳工统计局每月公布的消费者价格指数。基期为 100，指数为 320 表示该类商品的价格是基期的 3.2 倍。' },
      { name: '基准价', text: '智械危机前的价格。食品的基准价每月随物价指数变动，手动设定后不再变动。' },
      { name: '商家售价系数', text: '商家对基准价的调整。枪械与商家自行定价的商品不乘此系数。' },
      { name: '类别系数', text: '智械危机使该类商品涨价的倍数。' },
      { name: '全局倍率', text: '所有商品共用的倍数。' },
      { name: '品质倍率', text: '商品品质对应的价格倍数。' },
    ],
    params: { changeMost: { name: '自动调整的最大变动幅度', ...share } },
    pages: PRICE_PAGES,
    curves: [
      {
        name: '物价指数变动与基准价（原为 100 金币）',
        x: { name: '物价指数变动', ...share, from: -0.5, to: 0.5 },
        y: { name: '基准价', ...COINS },
        isStepped: true,
        lines: () => [
          { name: '自动调整', of: (change) => (isToAgree(moved(change)) ? null : nextValue({ value: 100, ...moved(change) })) },
          { name: '待管理员确认', of: (change) => (isToAgree(moved(change)) ? nextValue({ value: 100, ...moved(change) }) : null) },
        ],
      },
    ],
    bars: [{ name: '各类商品的物价系数', y: times, of: () => CLASSES.map((c) => ({ name: RATE_NAMES[c], value: rateOf(c) * rateOf('rate/all') })).sort((a, b) => b.value - a.value) }],
    trial: {
      inputs: [GOOD_INPUT, SHOP_INPUT, QUALITY_INPUT, { key: 'change', name: '物价指数变动', ...share, first: 0.1, from: -0.5, to: 1, step: 0.01 }, CLASS_INPUT, ALL_INPUT],
      facts: (g) => {
        const [good, before, after] = [goodOf(g), asked(g, 0), asked(g, g.change)]
        const series = FOLLOWED[good]
        return [
          { name: '所用物价指数', value: series ? SERIES[series] : null },
          { name: '商品类别', value: RATE_NAMES[classOf(good)] },
          { name: '基准价（含商家售价系数）', ...COINS, value: before.next },
          { name: '指数变动后的基准价', ...COINS, value: after.next },
          { name: '处理方式', value: !series || !changeOf(moved(g.change)) ? '不变' : isToAgree(moved(g.change)) ? '待管理员确认' : '自动调整' },
          { name: '指数变动前的售价', ...COINS, value: before.asked },
          { name: '指数变动后的售价', ...COINS, value: after.asked },
        ]
      },
      curve: (g) => ({ name: '物价指数变动与售价', x: { name: '物价指数变动', ...share, from: -0.5, to: 1 }, y: { name: '售价', ...COINS }, isStepped: true, lines: () => [{ name: '售价', of: (change) => asked(g, change).asked }] }),
    },
  },
  {
    id: 'offer',
    name: '收购价',
    group: 'prices',
    formula: [
      '[单件现值] = [基准价] × [类别系数] × [全局倍率] ÷ [每盒数量]',
      '[收购价] = 向下取整(min([收购资金], [最低单件售价], [单件现值] × [品质倍率] × [收购价比例] × [剩余耐久比例] × [新鲜度系数]) × [件数])',
      '[新鲜度系数] = {oldFood} + (1 − {oldFood}) × [剩余保质期比例]，变质后为 0',
      '[收购资金] = 四舍五入([每次补货的收购资金] × {income})',
    ],
    terms: [
      { name: '收购资金', text: '商家每次补货后可用于收购的金币。' },
      { name: '最低单件售价', text: '所有商家中该商品单件售价的最低值。' },
      { name: '收购价比例', text: '商家按商品现值收购的比例。' },
    ],
    params: { oldFood: { name: '临近变质时的价值比例', ...share } },
    others: { income: rate('rate/income') },
    pages: PRICE_PAGES,
    curves: [{ name: '剩余保质期与新鲜度系数', x: { name: '剩余保质期', ...share, from: 0, to: 1 }, y: { name: '新鲜度系数', ...share }, lines: () => [{ name: '新鲜度系数', of: freshTimes }] }],
    trial: {
      inputs: [GOOD_INPUT, SHOP_INPUT, QUALITY_INPUT, { key: 'n', name: '件数', unit: '件', first: 1, from: 1, to: 50, step: 1 }, { key: 'left', name: '剩余耐久或保质期', ...share, first: 1, from: 0, to: 1, step: 0.01 }, CLASS_INPUT, ALL_INPUT, INCOME_INPUT],
      facts: (g) => {
        const { worth, least, cash, one, all } = offered(g)
        return [
          { name: '单件现值', ...COINS, value: worth },
          { name: '最低单件售价', ...COINS, value: Number.isFinite(least) ? least : null, none: '未售' },
          { name: '收购资金', ...COINS, value: cash },
          { name: '单件收购价', ...COINS, value: one || null, none: '不收购' },
          { name: '收购总价', ...COINS, value: all || null, none: '不收购' },
        ]
      },
      curve: (g) => ({ name: '剩余耐久或保质期与收购总价', x: { name: '剩余耐久或保质期', ...share, from: 0, to: 1 }, y: { name: '收购总价', ...COINS }, isStepped: true, lines: () => [{ name: '收购总价', of: (left) => offered(g, left).all }] }),
    },
  },
  {
    id: 'pay',
    name: '差事与工作报酬',
    group: 'prices',
    formula: [
      '[搜集报酬] = 向下取整(min([单件现值] × {gather}, [最低单件售价]) × [件数])',
      '[清剿报酬] = 四舍五入({kill} × {income} × [数量] × [等级加成])',
      '[侦察报酬] = 四舍五入(({scout} + {scoutMetre} × [距离]) × {income} × [等级加成])',
      '[运送报酬] = 四舍五入(({carry} + {carryMetre} × [距离]) × {income} × [等级加成])',
      '[搬运报酬] = 四舍五入({crate} × {income})',
      '[等级加成] = 1 + {level} × ([目的地智械平均等级] − 1)',
    ],
    params: {},
    others: {
      income: rate('rate/income'),
      gather: { name: '收集比例', ...share, now: () => payOf('pay/gather') },
      level: { name: '每级加成', ...share, now: () => payOf('pay/level') },
      ...Object.fromEntries((['kill', 'scout', 'scoutMetre', 'carry', 'carryMetre', 'crate'] as const).map((p) => [p, { name: '基础报酬', ...COINS, now: () => valueOf(`pay/${p}`) ?? 0 }])),
    },
    pages: [{ id: 'rates', name: '报酬与费用' }, { id: 'price-rates', name: '物价系数' }],
    bars: [
      { get name() { return `清剿 ${ERRANDS.clear} 台智械的报酬` }, y: COINS, of: () => SCOUTED.map(({ spot, name }) => ({ name, value: paid({ is: 'clear', spot, n: ERRANDS.clear }) })) },
      { name: '侦察报酬', y: COINS, of: () => SCOUTED.map(({ spot, name }) => ({ name, value: paid({ is: 'scout', spot, n: 1 }) })) },
    ],
    trial: {
      inputs: [pickNamed('spot', '目的地', SCOUTED.map((s) => s.name)), GOOD_INPUT, { key: 'n', name: '搜集件数', unit: '件', first: 3, from: 1, to: 20, step: 1 }, { key: 'killed', name: '清剿数量', unit: '台', first: () => ERRANDS.clear, from: 1, to: 20, step: 1 }, INCOME_INPUT, CLASS_INPUT, ALL_INPUT],
      facts: (g): Fact[] => {
        const { spot } = SCOUTED[g.spot]
        const [here, there] = [giverAt(GIVER), SPOTS[spot]]
        return withEconomy({ [EVERYWHERE]: ratesOf(g) }, () => [
          { name: '距离', unit: '米', value: Math.round(Math.hypot(here.x - there.x, here.z - there.z)) },
          { name: '搜集', ...COINS, value: paid({ is: 'gather', kind: goodOf(g), n: g.n }) },
          { name: '清剿', ...COINS, value: paid({ is: 'clear', spot, n: g.killed }) },
          { name: '侦察', ...COINS, value: paid({ is: 'scout', spot, n: 1 }) },
          { name: `运送至${placeWord('reeds')}`, ...COINS, value: paid({ is: 'carry', to: 'reeds', n: 1 }) },
          { name: `搬运 ${WORK.most} 箱`, ...COINS, value: cratePay() * WORK.most },
        ])
      },
    },
  },
]
