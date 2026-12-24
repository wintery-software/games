// What is in the audit log (worker/audit.ts, migrations/0032), in words, for the admin screens: what a thing is, which one,
// what of it was changed, and to what. What is not known here is told as it is written there.

import { LOCALES } from '@/i18n/locales'
import type { AuditValue } from '@/shared/audit'
import { isAttribute } from './attributes'
import { GOAL_NAMES, economyTextOf, fieldOf, itemsAt, soldIn } from './economyFields'
import { EVERYWHERE, type EconomyItem } from './economy'
import { SHOPS } from './shops'
import { isGear, type GearKind } from './gear'
import { GUN_FIELDS, gunTextOf, type GunFieldKey } from './gunEdits'
import { isCarKind, realCar } from './carNames'
import { functionOf, FUNCTIONS } from './functions'
import { textOf } from './functions/kinds'
import { FESTIVAL_NAMES, JOIN_NAMES, KIND_NAMES, WEATHER_NAMES, WHEN_NAMES, dayText, percentText } from './luckPolicy'
import { CHECK_NAMES } from './mapChecks'
import { monthText, type Month } from './market'
import type { Quality } from './quality'
import { attributeName, gearName, placeName, stackName } from './say'
import type { Role } from './tips'
import { assetTold, TASK_STATES } from './assets'
import { type Checks, checksText, REPAIR_STATES } from './repairs'

const TYPES: Record<string, string> = { user: '用户', report: '问题反馈', economy: '经济', shop: '商家', market: '实际物价', gun: '枪械', car: '车辆', function: '函数', building: '地图建筑', alliance: '联盟目标', tip: '文本', asset: '素材', repair: '自动修复', luck: '运气', past: '早期记录' }
export const typeText = (type: string) => TYPES[type] ?? type

/** Where a line of the guide is told: as one waits, or by whom. */
export type Place = 'tip' | Role
export const PLACE_NAMES: Record<Place, string> = { tip: '加载提示', clerk: '店员', guns: '枪店店员', soldier: '物资供应处士兵', doctor: '医生', power: '电力工程师', comms: '通信工程师', network: '网络工程师', training: '模型训练工程师' }

const nameIn = (names: Readonly<Record<string, string>>, key: AuditValue) => (key !== null && Object.hasOwn(names, key) ? names[key] : null)
const gear = (kind: string) => (isGear(kind) ? gearName(kind) : kind)

/** Which one; '' for the one there is of it. `name`: the account's. */
export function objectText(type: string, object: string, name: string | null): string {
  if (!object) return ''
  if (type === 'user' || type === 'past') return name ?? object
  if (type === 'shop') return placeName(object)
  if (type === 'market' || type === 'gun') return gear(object)
  if (type === 'function') return functionOf(object)?.name ?? object
  if (type === 'car') return isCarKind(object) ? realCar(object) : object
  if (type === 'asset') return assetTold(object, placeName, gearName)
  if (type === 'building') return object.replace(/^\w+\//, (kind) => `${nameIn(CHECK_NAMES, kind.slice(0, -1)) ?? kind} `)
  if (type === 'luck') return object.slice(object.indexOf('/') + 1)
  return object
}

/** What was done before 0032, by a name it had then: as it is called now. (What is in the log never changes.) */
const PAST_NAMES: Record<string, string> = { 编辑提示文案: '编辑文本' }
const WHERE: Record<string, string> = { pack: '背包', worn: '穿戴', cupboard: '橱柜', fridge: '冰箱', dress: '衣柜' }
const NAMES: Record<string, Record<string, string>> = {
  user: { isAdmin: '管理员', isOnline: '在线', coins: '金币', position: '位置', level: '等级', bench: '工作台等级', codex: '图鉴已解锁', 'ban/until': '封禁期限', 'ban/reason': '封禁原因', 'mute/until': '禁言期限', 'mute/reason': '禁言原因' },
  report: { isDone: '已处理', text: '内容' },
  shop: { id: '商家', name: '中文名称', nameOther: '其他语言名称', owner: '所有者' },
  market: { series: '物价指数', level: '当前指数', nextLevel: '待确认指数' },
  alliance: { model: '模型名称' },
  building: { value: '判定' },
  car: { brand: '品牌', model: '型号' },
  tip: { isSynced: '同步至其他语言', by: '位置', order: '顺序', trouble: '翻译失败原因', everyHours: '翻译周期', translate: '立即翻译' },
  asset: { state: '状态', wish: '制作要求', cause: '来源', notes: '退回意见', told: '制作说明', rev: '制作提交', 'picture/before': '修改前图片', 'picture/after': '修改后图片', isOn: '自动制作', aDay: '24 小时上限' },
  repair: { isOn: '每日夜间运行', usdADay: '每日费用上限', run: '立即运行', found: '问题种类', usd: '费用', told: '说明', state: '状态', cause: '原因', change: '修改内容', files: '修改文件', checks: '检查结果', rev: '修复提交' },
  luck: {
    set: '手动运气', now: '当前运气', low: '下限', high: '上限', order: '顺序', name: '名称', isOn: '启用', join: '合并方式', kind: '类型', percent: '数值', festivals: '节日', days: '日期', weathers: '天气', when: '时段',
    from: '开始时间', to: '结束时间', hours: '变化间隔', seed: '随机种子', text: '公式',
  },
}
const ITEMS: ReadonlySet<string> = new Set([EVERYWHERE, ...SHOPS.map((s) => s.id)].flatMap(itemsAt))
const itemOf = (attribute: string) => (ITEMS.has(attribute) ? (attribute as EconomyItem) : null)
function economyName(attribute: string): string | null {
  if (attribute.startsWith('held/')) return `${economyName(attribute.slice(5)) ?? attribute.slice(5)}：手动设定`
  const item = itemOf(attribute)
  if (!item) return null
  const sold = soldIn(item)
  return sold ? `${gearName(sold)}：供应` : (fieldOf(item).name ?? `${gearName(item as GearKind)}：价格`)
}
/** (Of another area than the one all play in: its name before.) */
const AREA = /^([a-z0-9-]{1,24}):/
/** What of it; `object`: of which, if it is known: a number of one function may be called as another of another is. */
export function attributeText(type: string, attribute: string, object?: string): string {
  const [head, area] = AREA.exec(attribute) ?? []
  if (head) return `${attributeText(type, attribute.slice(head.length), object)}（${area}）`
  if (type === 'function') return [...new Set((object ? [functionOf(object)] : FUNCTIONS).flatMap((f) => f?.params[attribute]?.name ?? []))].join('、') || attribute
  const known = nameIn(type === 'past' ? PAST_NAMES : (NAMES[type] ?? {}), attribute)
  if (known) return known
  const [first, ...rest] = attribute.split('/')
  const last = rest.join('/')
  if (type === 'user' && WHERE[first]) {
    const [kind, q] = last.split('@')
    return `${WHERE[first]}：${isGear(kind) ? stackName({ kind, q: +(q ?? 0) as Quality }) : last}`
  }
  if (type === 'user' && first === 'attribute' && isAttribute(last)) return `属性：${attributeName(last)}`
  if (type === 'shop' && first === 'stock') return `${gear(last)}：库存`
  if (type === 'economy' || type === 'shop') return economyName(attribute) ?? attribute
  if (type === 'gun') return GUN_FIELDS[attribute as GunFieldKey]?.name ?? attribute
  if (type === 'alliance' && first === 'stage') return `${nameIn(GOAL_NAMES, last) ?? last}：阶段`
  if (type === 'tip') return first === 'said' ? `${nameIn(LOCALES, last) ?? last}：译文` : (nameIn(LOCALES, attribute) ?? attribute)
  return attribute
}

const YES_NO = /(^|\/)(is[A-Z]\w*)$|^held\/|^sells\//
const listOf = (v: string) => {
  try {
    const list: unknown = JSON.parse(v)
    return Array.isArray(list) ? list : null
  } catch {
    return null
  }
}
/** As it was or is; null: there was none, or is none. */
export function valueText(type: string, attribute: string, v: AuditValue, object = ''): string | null {
  if (v === null && type === 'tip' && attribute === 'by') return PLACE_NAMES.tip
  if (v === null) return type === 'luck' && attribute.endsWith('set') ? '按规则' : null
  const of = attribute.replace(AREA, '')
  const item = type === 'economy' || type === 'shop' ? itemOf(of) : null
  if (YES_NO.test(of) || (item && fieldOf(item).isSwitch) || GUN_FIELDS[(type === 'gun' ? of : '') as GunFieldKey]?.isSwitch) return v ? '是' : '否'
  if (item && typeof v === 'number') return `${economyTextOf(item, v)}${unitOf(fieldOf(item).unit)}`
  if (type === 'gun' && typeof v === 'number' && Object.hasOwn(GUN_FIELDS, of)) return `${gunTextOf(of as GunFieldKey, v)}${unitOf(GUN_FIELDS[of as GunFieldKey].unit)}`
  if (type === 'function' && typeof v === 'number') return textOf(functionOf(object)?.params[of] ?? {}, v)
  // (Yes, no, or how high it really is: never so low as 1 m.)
  if (type === 'building') return v === 1 ? '采纳' : v === 0 ? '不采纳' : `采纳，高度 ${v} m`
  if (type === 'user' && of.endsWith('/until')) return v === 'forever' ? '永久' : new Date(v).toLocaleString('zh-CN', { hour12: false })
  if (type === 'user' && of === 'position') return /^-?\d+, /.test(`${v}`) ? `${v}` : placeName(`${v}`)
  if (type === 'market' && of !== 'series') return `${v}`.replace(/^(\d{4}M\d\d) /, (_, month) => `${monthText(month as Month)}：`)
  if (type === 'asset' && of === 'state') return nameIn(TASK_STATES, v) ?? `${v}`
  if (type === 'asset' && of.startsWith('picture/')) return `${Math.ceil(+v / 1024)} KB`
  if (type === 'repair' && of === 'state') return nameIn(REPAIR_STATES, v) ?? `${v}`
  if (type === 'repair' && of.startsWith('usd')) return `$${(+v).toFixed(2)}`
  if (type === 'repair' && of === 'run') return '已要求'
  if (type === 'repair' && of === 'checks') return checksText(JSON.parse(`${v}`) as Checks)
  if (type === 'tip' && of === 'by') return nameIn(PLACE_NAMES, v) ?? `${v}`
  if (type === 'tip' && of === 'everyHours') return v ? `每 ${v} 小时` : '关闭'
  if (type === 'tip' && of === 'translate') return '已开始'
  if (type === 'luck') {
    if (['set', 'now', 'low', 'high', 'percent'].includes(of)) return percentText(+v)
    if (of === 'hours') return `每 ${v} 小时`
    const name = of === 'join' ? nameIn(JOIN_NAMES, v) : of === 'kind' ? nameIn(KIND_NAMES, v) : of === 'when' ? nameIn(WHEN_NAMES, v) : null
    if (name) return name
  }
  const list = typeof v === 'string' && v.startsWith('[') ? listOf(v) : null
  if (!list) return v === '' ? null : `${v}`
  return list.map((one) => (of === 'days' ? dayText(one as number) : (nameIn(of === 'festivals' ? FESTIVAL_NAMES : of === 'weathers' ? WEATHER_NAMES : {}, one as string) ?? `${one}`))).join(of === 'order' || of === 'notes' ? '\n' : '、') || null
}
const unitOf = (unit: string | undefined) => (!unit ? '' : unit === '%' ? unit : ` ${unit}`)
