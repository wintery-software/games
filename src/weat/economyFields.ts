// What may be set of Weat's economy (economy.ts): each thing's price, what each shop sells and its terms, what is paid and what is charged, within what bounds. For
// the server, which takes nothing else (worker/weatEconomy.ts), and the admin page (components/WeatAdminDraft.tsx).

import { GOAL_IDS, GOALS, stageItem } from './alliance'
import { ALLIANCE, type AllianceItem, EVERYWHERE, type EconomyItem, type Fee, FEES, type Hour, HOURS, type Loss, LOSSES, type Pay, PAYS, type Rate, RATES, sellsOf, type Term, TERMS, type ViewEnd, VIEW_ENDS } from './economy'
import { GEAR_KINDS, type GearKind } from './gear'
import { ALL_DAY, hoursFrom, hoursNumber, hoursText, isAllDay, isHoursNumber } from './hours'
import { SHOPS } from './shops'

/** `isShare`: kept as a share of 1, and told in hundredths. `isSwitch`: 1, or 0 (as good as none). `isHours`: hours.ts. `mayOwn`: whose shop it is may set it too. */
export type EconomyField = { name?: string; unit: string; min: number; max: number; isWhole?: boolean; isShare?: boolean; isSwitch?: boolean; isHours?: boolean; mayOwn?: boolean }

const PRICE: EconomyField = { unit: '金币', min: 0.01, max: 1_000_000, mayOwn: true }
const SWITCH: EconomyField = { unit: '', min: 0, max: 1, isWhole: true, isSwitch: true }
const coins = (name: string, most = 1_000_000): EconomyField => ({ name, unit: '金币', min: 0, max: most, isWhole: true })
const perMetre = (name: string): EconomyField => ({ name, unit: '金币／米', min: 0, max: 10 })
/** The days of the week, Sunday the first. */
export const DAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
const hours = (day: number): EconomyField => ({ name: DAY_NAMES[day], unit: '', min: 0, max: hoursNumber({ from: 24 * 60 - 1, to: 24 * 60 }), isWhole: true, isHours: true, mayOwn: true })
const loss = (name: string): EconomyField => ({ name, unit: '%', min: 0, max: 0.9, isShare: true })
const points = (name: string, most = 100_000): EconomyField => ({ name, unit: '点', min: 1, max: most, isWhole: true })
/** What the alliance's goals are called on the admin page. */
export const GOAL_NAMES = { power: '供电', comms: '通信', network: '网络', training: '训练' } as const
/** What the classes of prices are called on the admin page (priceRates.ts). */
export const RATE_NAMES: Record<Rate, string> = {
  'rate/all': '全局倍率',
  'rate/income': '报酬与收购资金',
  'rate/electronics': '电子元件',
  'rate/drugs': '药品',
  'rate/cold': '冷链食品',
  'rate/armor': '防护装备',
  'rate/processed': '加工食品与饮料',
  'rate/ammo': '弹药',
  'rate/travel': '鞋靴与背包',
  'rate/guns': '枪械',
  'rate/produce': '蔬果',
  'rate/firstAid': '急救用品',
  'rate/staples': '主食与罐头',
  'rate/water': '饮用水',
  'rate/tools': '工具与刀具',
  'rate/clothes': '日常服装',
  'rate/sports': '体育用品',
}
const FIELDS: Record<Term | Hour | Pay | Fee | Loss | Rate | AllianceItem | ViewEnd, EconomyField> = {
  'shop/priceRate': { name: '售价系数', unit: '倍', min: 0.01, max: 100, mayOwn: true },
  'shop/stockRate': { name: '进货系数', unit: '倍', min: 0, max: 100 },
  'shop/cash': coins('每次补货的收购资金'),
  'shop/buyRate': { name: '收购价比例', unit: '%', min: 0, max: 1, isShare: true, mayOwn: true },
  'shop/takesAll': { ...SWITCH, name: '收购所有物品' },
  'shop/isOpen': { ...SWITCH, name: '营业', mayOwn: true },
  ...(Object.fromEntries(HOURS.map((h, day) => [h, hours(day)])) as Record<Hour, EconomyField>),
  'pay/gather': { name: '收集：物品价格的比例', unit: '%', min: 0, max: 1, isShare: true },
  'pay/kill': coins('清剿：每台智械', 1000),
  'pay/scout': coins('侦察：基本报酬', 1000),
  'pay/scoutMetre': perMetre('侦察：路程'),
  'pay/carry': coins('运送：基本报酬', 1000),
  'pay/carryMetre': perMetre('运送：路程'),
  'pay/level': { name: '目的地智械每级加成', unit: '%', min: 0, max: 10, isShare: true },
  'pay/crate': coins('搬运：每箱', 1000),
  'fee/bleeding': coins('治疗出血'),
  'fee/hemorrhage': coins('治疗大出血'),
  'fee/poison': coins('治疗中毒'),
  'fee/infection': coins('治疗感染'),
  'fee/fracture': coins('治疗骨折'),
  'fee/trauma': coins('治疗创伤'),
  'fee/nerveDamage': coins('治疗神经损伤'),
  'fee/health': coins('恢复 1 点血量'),
  'fee/surgery': coins('性别重置手术'),
  'fee/point': coins('重置 1 点属性'),
  'loss/hemorrhage': loss('大出血'),
  'loss/fracture': loss('骨折'),
  'loss/infection': loss('伤口感染'),
  'loss/trauma': loss('内伤'),
  'loss/poison': loss('中毒'),
  'loss/nerveDamage': loss('神经损伤'),
  'loss/most': loss('合计上限'),
  // (Neither may pass the other.)
  'view/nearest': { name: '最近镜头高度', unit: '米', min: 3, max: 10 },
  'view/farthest': { name: '最远镜头高度', unit: '米', min: 10, max: 30 },
  ...(Object.fromEntries(RATES.map((r) => [r, { name: `物价系数（${RATE_NAMES[r]}）`, unit: '倍', min: 0.01, max: 1000 }])) as Record<Rate, EconomyField>),
  ...(Object.fromEntries(GOAL_IDS.flatMap((goal) => Array.from({ length: GOALS[goal] }, (_, i) => [stageItem(goal, i + 1), points(`${GOAL_NAMES[goal]}：第 ${i + 1} 阶段`)]))) as Record<Exclude<AllianceItem, 'alliance/gather' | 'alliance/clear' | 'alliance/scout' | 'alliance/dailyMost' | 'alliance/chatMetres' | 'alliance/networkMost'>, EconomyField>),
  'alliance/gather': points('交付物资', 1000),
  'alliance/clear': points('清剿', 1000),
  'alliance/scout': points('侦察', 1000),
  'alliance/dailyMost': points('每人每日贡献上限'),
  'alliance/chatMetres': { name: '通信每阶段增加的附近频道距离', unit: '米', min: 0, max: 5000, isWhole: true },
  'alliance/networkMost': { name: '网络每阶段增加的每日贡献上限', unit: '点', min: 0, max: 100_000, isWhole: true },
}

/** Everywhere there is something to set, and what there. (What no shop sells has its price too: so much is it worth to one that takes it.) */
export const ECONOMY_PLACES = [EVERYWHERE, ...SHOPS.map((s) => s.id)]
export const itemsAt = (place: string): EconomyItem[] => (place === EVERYWHERE ? [...PAYS, ...FEES, ...LOSSES, ...RATES, ...ALLIANCE, ...VIEW_ENDS, ...GEAR_KINDS] : [...TERMS, ...HOURS, ...GEAR_KINDS.map(sellsOf), ...GEAR_KINDS])
/** What is sold or not, if it is about that. */
export const soldIn = (item: EconomyItem) => (item.startsWith('sells/') ? (item.slice('sells/'.length) as GearKind) : null)
export const isPrice = (item: EconomyItem): item is GearKind => !Object.hasOwn(FIELDS, item) && !soldIn(item)
export const fieldOf = (item: EconomyItem): EconomyField => (isPrice(item) ? PRICE : soldIn(item) ? SWITCH : FIELDS[item as keyof typeof FIELDS])

/** Whether it may be so: a price may also not be set, that of a shop's own then as it is everywhere, and that everywhere so that it is not sold. */
export function isEconomyValue(place: unknown, item: unknown, value: unknown): boolean {
  if (typeof place !== 'string' || !ECONOMY_PLACES.includes(place) || !(itemsAt(place) as unknown[]).includes(item)) return false
  if (value === null) return isPrice(item as EconomyItem)
  const { min, max, isWhole, isHours } = fieldOf(item as EconomyItem)
  if (isHours) return typeof value === 'number' && isHoursNumber(value)
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!isWhole || Number.isInteger(value))
}

/** A value as it is told and typed. */
export function economyTextOf(item: EconomyItem, v: number): string {
  const { isShare, isHours } = fieldOf(item)
  if (!isHours) return `${+(isShare ? v * 100 : v).toFixed(4)}`
  const h = hoursFrom(v)
  return h ? (isAllDay(h) ? ALL_DAY_TEXT : hoursText(h)) : SHUT_TEXT
}
const [ALL_DAY_TEXT, SHUT_TEXT] = ['24 小时营业', '休息']
const HOURS_TEXT = /^(\d\d):(\d\d)–(\d\d):(\d\d)$/
function hoursTyped(typed: string): number {
  if (typed === ALL_DAY_TEXT || typed === SHUT_TEXT) return hoursNumber(typed === SHUT_TEXT ? null : ALL_DAY)
  const [, ...at] = HOURS_TEXT.exec(typed)?.map(Number) ?? []
  return at.length ? hoursNumber({ from: at[0] * 60 + at[1], to: at[2] * 60 + at[3] }) : NaN
}
/** What was typed, as a value for that; null: nothing; undefined: it may not be that. */
export function economyValueFrom(place: string, item: EconomyItem, text: string): number | null | undefined {
  const typed = text.trim()
  const v = !typed ? null : fieldOf(item).isHours ? hoursTyped(typed) : /^\d*\.?\d+$/.test(typed) ? +(fieldOf(item).isShare ? +typed / 100 : +typed).toFixed(6) : NaN
  return isEconomyValue(place, item, v) ? v : undefined
}
