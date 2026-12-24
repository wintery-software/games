// The rules luck goes by (luck.ts), as they are set on the admin page: which may be kept, by the page and the server
// alike, and what they are called there and in the admins' log.

import * as z from 'zod'

import { FESTIVAL_KEYS, type Festival } from './festivals'
import { FORMULA_MOST, type FormulaError } from './formula'
import { isFormula, JOINS, luckFormula, PERCENT_MOST, RANDOM_HOURS, type Join, type LuckPolicy, type LuckRule, type RuleKind, type Variable } from './luck'
import { WEATHER_KEYS, type WeatherKind } from './weather'

const RULES_MOST = 20
export const RULE_NAME_MOST = 20

// ── Names ──

export const KIND_NAMES: Record<RuleKind, string> = { fixed: '固定值', festival: '节日', weather: '天气', hours: '时段', random: '随机', formula: '公式', event: '限时活动' }
export const JOIN_NAMES: Record<Join, string> = { add: '相加', times: '按比例增减', most: '取较高值', over: '取代此前结果' }
export const FESTIVAL_NAMES: Record<Festival, string> = {
  newYear: '元旦', valentine: '情人节', easter: '复活节', memorial: '阵亡将士纪念日', independence: '独立日', labor: '劳工节', halloween: '万圣节', veterans: '退伍军人节', thanksgiving: '感恩节', blackFriday: '黑色星期五', christmasEve: '平安夜', christmas: '圣诞节', newYearEve: '跨年夜',
  springEve: '除夕', spring: '春节', lantern: '元宵节', qingming: '清明节', workers: '劳动节', dragonBoat: '端午节', qixi: '七夕', midAutumn: '中秋节', national: '国庆节',
}
export const WEATHER_NAMES: Record<WeatherKind, string> = { clear: '晴', cloudy: '多云', overcast: '阴', fog: '雾', rain: '雨', snow: '雪', storm: '雷雨' }
export const WHEN_NAMES = { day: '白天', night: '夜晚', hours: '指定时间' } as const
export const VARIABLE_NAMES: Record<Variable, string> = {
  hour: '小时', minute: '分钟', weekday: '星期（1 至 7）', month: '月', day: '日', isWeekend: '周末', isHoliday: '节日', isNight: '夜晚', sun: '太阳高度（°）', moon: '月相（0 至 1）',
  weather: '天气', temperature: '气温（°C）', wind: '风速（m/s）', cloud: '云量（0 至 1）', rainfall: '降水强度（0 至 1）', online: '在线人数', killsToday: '今日击杀数', random: '随机数（每小时）', luck: '此前结果（%）',
}

export const percentText = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(Math.round(v * 10) / 10)}%`
export const dayText = (md: number) => `${Math.floor(md / 100)}月${md % 100}日`
const momentText = (stamp: string) => `${dayText(+stamp.slice(5, 7) * 100 + +stamp.slice(8, 10))} ${stamp.slice(11)}`

/** When a rule holds, in words. */
export function whenText(rule: LuckRule): string {
  switch (rule.kind) {
    case 'fixed':
      return '始终'
    case 'festival':
      return [...rule.festivals.map((f) => FESTIVAL_NAMES[f]), ...rule.days.map(dayText)].join('、')
    case 'weather':
      return rule.weathers.map((w) => WEATHER_NAMES[w]).join('、')
    case 'hours':
      return rule.when === 'hours' ? `${rule.from}–${rule.to}` : WHEN_NAMES[rule.when]
    case 'random':
      return `每 ${rule.hours} 小时`
    case 'formula':
      return rule.text
    case 'event':
      return `${momentText(rule.from)} – ${momentText(rule.to)}`
  }
}
/** What it gives while it holds. */
export const givesText = (rule: LuckRule) => (rule.kind === 'formula' ? '' : rule.kind === 'random' ? `${percentText(rule.low)} 至 ${percentText(rule.high)}` : percentText(rule.percent))
export const ruleName = (rule: LuckRule) => rule.name || KIND_NAMES[rule.kind]

/** What is wrong with a formula. */
export function formulaErrorText({ what, word, at }: FormulaError): string {
  const place = `第 ${at + 1} 个字符`
  return {
    none: '请输入公式', long: `公式过长，最多 ${FORMULA_MOST} 个字符`, sign: `${place}：无法识别「${word}」`, name: `${place}：没有变量「${word}」`, function: `${place}：没有函数「${word}」`,
    percent: `${place}：结果以百分比为单位，无需输入「%」；取余数请使用 mod(a, b)`, end: '公式不完整', extra: `${place}：「${word}」的位置有误`, counts: `${place}：「${word}」的参数个数有误`,
  }[what]
}

// ── What may be kept ──

const PERCENT = z.int().min(-PERCENT_MOST).max(PERCENT_MOST)
const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]0$/, '请选择整十分钟的时间')
const MOMENT = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]0$/, '请选择整十分钟的时间')
/** (Of a leap year: the 29th of February may be one.) */
const MONTH_DAY = z.int().refine((md) => {
  const at = new Date(Date.UTC(2028, Math.floor(md / 100) - 1, md % 100))
  return (at.getUTCMonth() + 1) * 100 + at.getUTCDate() === md
})
const each = <T>(all: readonly T[]) => new Set(all).size === all.length
const COMMON = { id: z.string().regex(/^[\w-]{1,36}$/), name: z.string().trim().max(RULE_NAME_MOST, `最多 ${RULE_NAME_MOST} 个字符`), isOn: z.boolean(), join: z.enum(JOINS) }

export const RULE = z.discriminatedUnion('kind', [
  z.strictObject({ ...COMMON, kind: z.literal('fixed'), percent: PERCENT }),
  z
    .strictObject({ ...COMMON, kind: z.literal('festival'), percent: PERCENT, festivals: z.array(z.enum(FESTIVAL_KEYS)).refine(each), days: z.array(MONTH_DAY).max(20).refine(each) })
    .refine((r) => r.festivals.length + r.days.length > 0, { path: ['festivals'], message: '请选择节日或日期' }),
  z.strictObject({ ...COMMON, kind: z.literal('weather'), percent: PERCENT, weathers: z.array(z.enum(WEATHER_KEYS)).min(1, '请选择天气').refine(each) }),
  z
    .strictObject({ ...COMMON, kind: z.literal('hours'), percent: PERCENT, when: z.enum(['day', 'night', 'hours']), from: TIME, to: TIME })
    .refine((r) => r.when !== 'hours' || r.from !== r.to, { path: ['to'], message: '结束时间不可与开始时间相同' }),
  z
    .strictObject({ ...COMMON, kind: z.literal('random'), low: PERCENT, high: PERCENT, hours: z.literal([...RANDOM_HOURS]), seed: z.int().min(0).max(2 ** 31 - 1) })
    .refine((r) => r.low <= r.high, { path: ['high'] }),
  z.strictObject({
    ...COMMON,
    kind: z.literal('formula'),
    text: z.string().superRefine((text, to) => {
      const formula = luckFormula(text)
      if (!isFormula(formula)) to.addIssue({ code: 'custom', message: formulaErrorText(formula.error) })
    }),
  }),
  z.strictObject({ ...COMMON, kind: z.literal('event'), percent: PERCENT, from: MOMENT, to: MOMENT }).refine((r) => r.from < r.to, { path: ['to'], message: '结束时间须晚于开始时间' }),
])
const POLICY = z
  .strictObject({ rules: z.array(RULE).max(RULES_MOST).refine((all) => each(all.map((r) => r.id))), low: PERCENT, high: PERCENT })
  .refine((p) => p.low <= p.high)
export const hasRoom = (rules: readonly LuckRule[]) => rules.length < RULES_MOST

/** What was sent or kept, if it is a policy. */
export const policyFrom = (sent: unknown): LuckPolicy | null => POLICY.safeParse(sent).data ?? null
