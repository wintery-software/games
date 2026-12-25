// How dates, times, numbers and money are written, everywhere on the site: as the player chose it (地区格式 in the
// settings; components/formatRows.ts), else as their browser's region has it. The words round them are
// Chinese whichever it is: a day of the week, a month in words and 上午/下午 are words of that language. All of it is the browser's own
// `Intl`. Times are told by this browser's clock, unless another zone is given.
//
// `numberText`, `momentText` and the others are called while drawing, never kept: a change of
// the formats draws the whole page again (App.tsx). None is written otherwise in the code: test/formats.test.ts fails on it.
//
// (Nothing of the page is imported here: the server's code has some of what tells numbers.)

/** The regions there are to choose from, each by the tag of how it is written there. */
export const REGIONS = ['zh-CN', 'zh-HK', 'zh-TW', 'ja-JP', 'ko-KR', 'en-SG', 'en-IN', 'en-US', 'en-CA', 'es-MX', 'pt-BR', 'en-GB', 'en-IE', 'de-DE', 'de-CH', 'fr-FR', 'es-ES', 'it-IT', 'nl-NL', 'sv-SE', 'pl-PL', 'en-AU', 'en-NZ'] as const
export type Region = (typeof REGIONS)[number]
/** A date: its year, month and day, in that order and with that between them; or with the month as a word. */
export const DATES = ['y-m-d', 'y/m/d', 'm/d/y', 'd/m/y', 'd.m.y', 'words'] as const
export type DateFormat = (typeof DATES)[number]
export const HOURS = ['24', '12'] as const
export type HourFormat = (typeof HOURS)[number]
/** What is between the thousands, and before the decimals: each as a region that writes it so has it. */
const NUMBER_TAGS = { comma: 'en-US', dot: 'de-DE', space: 'fr-FR', apostrophe: 'de-CH', none: 'en-US' } as const
export const NUMBERS = Object.keys(NUMBER_TAGS) as (keyof typeof NUMBER_TAGS)[]
export type NumberFormat = keyof typeof NUMBER_TAGS
/** Money: its sign first, or last, or its code in the sign's place. */
export const CURRENCIES = ['before', 'after', 'code'] as const
export type CurrencyFormat = (typeof CURRENCIES)[number]

/** What is chosen of each; null: as the region has it, and of the region, the browser's. */
export type Formats = { region: Region | null; date: DateFormat | null; hours: HourFormat | null; number: NumberFormat | null; currency: CurrencyFormat | null }
export const AUTOMATIC: Formats = { region: null, date: null, hours: null, number: null, currency: null }
const CHOICES: { [K in keyof Formats]: readonly NonNullable<Formats[K]>[] } = { region: REGIONS, date: DATES, hours: HOURS, number: NUMBERS, currency: CURRENCIES }
export const FORMAT_KEYS = Object.keys(CHOICES) as (keyof Formats)[]
/** What of `v`, whatever it is, is a choice of one's own; all else is left to the region. */
export function formatsIn(v: unknown): Formats {
  const given = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return Object.fromEntries(FORMAT_KEYS.map((key) => [key, (CHOICES[key] as readonly unknown[]).includes(given[key]) ? given[key] : null])) as Formats
}
/** As they are kept with the account: as JSON; null: all is automatic. */
export const formatsText = (formats: Formats) => (FORMAT_KEYS.some((key) => formats[key]) ? JSON.stringify(formatsIn(formats)) : null)
export function formatsFrom(text: string | null | undefined): Formats {
  try {
    return formatsIn(JSON.parse(text ?? 'null'))
  } catch {
    return AUTOMATIC
  }
}

// ── What is in force ──

let chosen: () => Formats = () => AUTOMATIC
/** The language the words are in. */
const language: string = 'zh-CN'
/** Where the player's choice is found (components/useSettings.ts). */
export const readFormats = (from: () => Formats) => void (chosen = from)

// (The server's code, and so its types, has no window.)
const { window: page } = globalThis as { window?: { navigator: { language?: string } } }
/** (Off the browser, as on the server and in the tests: always the same.) */
const browserRegion = () => page?.navigator.language || 'en-US'
/** The region that is gone by: the one chosen, or the browser's (of a language alone, where most who speak it are). */
export const regionNow = (region: Region | null) => new Intl.Locale(region ?? browserRegion()).maximize().region ?? 'US'
/** (Dates by the calendar all here goes by, in the figures 0 to 9, wherever the region is.) */
const PLAIN = { calendar: 'gregory', numberingSystem: 'latn' } as const
/** (One space that breaks no line, not a narrower one, which not every font has.) */
const spaced = (text: string) => text.replace(/[\u2009\u202f]/g, '\u00a0')

const made = new Map<string, unknown>()
/** Made once: to make one takes long. */
function once<T>(key: string, make: () => T): T {
  if (!made.has(key)) made.set(key, make())
  return made.get(key) as T
}
const dateIn = (tag: string, options: Intl.DateTimeFormatOptions) => once(`date ${tag} ${JSON.stringify(options)}`, () => new Intl.DateTimeFormat(tag, { ...PLAIN, ...options }))
const numberIn = (tag: string, options: Intl.NumberFormatOptions) => once(`number ${tag} ${JSON.stringify(options)}`, () => new Intl.NumberFormat(tag, { numberingSystem: 'latn', ...options }))

/** Whether that region counts its hours to twelve. */
const isTwelve = ({ region, hours }: Formats) => (hours ? hours === '12' : !!dateIn(region ?? browserRegion(), { hour: 'numeric' }).resolvedOptions().hour12)

// ── Numbers ──

/** A number, with no more than so many decimals and none that are 0; `least`: always so many. */
export function numberText(n: number, most = 2, least = 0, formats = chosen()): string {
  const { region, number } = formats
  return spaced(numberIn(number ? NUMBER_TAGS[number] : (region ?? browserRegion()), { minimumFractionDigits: least, maximumFractionDigits: Math.max(most, least), useGrouping: number !== 'none', signDisplay: 'negative' }).format(n))
}
/** A share as so many in a hundred. */
export const percentText = (share: number, most = 1) => `${numberText(share * 100, most)}%`
/** A large number, short: 12.3K. (With its unit as it is everywhere on the admin pages: K, M, B.) */
export function shortText(n: number) {
  const [unit, mark] = ([[1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const).find(([unit]) => Math.abs(n) >= unit) ?? [1, '']
  const v = +(n / unit).toPrecision(3)
  return `${numberText(v)}${mark}`
}

/** An amount already written (`inside`, its sign apart), with the sign of its currency where that goes. */
export function currencyText(inside: string, { currency = 'USD', isBelow = false, formats = chosen() }: { currency?: string; /** Less than none. */ isBelow?: boolean; formats?: Formats } = {}): string {
  const minus = isBelow ? '-' : ''
  const { region, currency: way } = formats
  const tag = region ?? browserRegion()
  const signOf = (tag: string) => numberIn(tag, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(1)
  if (way === 'code') return `${minus}${currency}\u00a0${inside}`
  const parts = signOf(way ? 'en-US' : tag)
  const sign = parts.find((p) => p.type === 'currency')!.value
  if (way) return way === 'before' ? `${minus}${sign}${inside}` : `${minus}${inside}\u00a0${sign}`
  // (As the region has it: the sign, and what is between it and the number.)
  const [first, last] = [parts.findIndex((p) => p.type === 'integer'), parts.findLastIndex((p) => p.type === 'integer' || p.type === 'fraction')]
  const told = (some: typeof parts) => some.map((p) => p.value).join('')
  return spaced(`${minus}${told(parts.slice(0, first))}${inside}${told(parts.slice(last + 1))}`)
}
/** Dollars, to the cent; less than one of them is told as that. `digits`: to so many places instead, however little it is. */
export function usdText(usd: number, digits?: number, formats = chosen()) {
  const isLess = digits === undefined && usd > 0 && usd < 0.01
  return `${isLess ? '< ' : ''}${currencyText(numberText(Math.abs(isLess ? 0.01 : usd), digits ?? 2, digits ?? 2, formats), { isBelow: usd < 0, formats })}`
}

// ── Dates and times ──

type Part = 'year' | 'month' | 'day'
const DATE_PARTS = { year: 'numeric', month: '2-digit', day: '2-digit' } as const
type Asked = { zone?: string; formats?: Formats }
/** The date of a moment: 2026/12/24. */
export function dateText(ms: number, { zone: timeZone, formats = chosen() }: Asked = {}): string {
  const { region, date } = formats
  if (date === 'words') return dateIn(language, { dateStyle: 'long', timeZone }).format(ms)
  if (!date) return spaced(dateIn(region ?? browserRegion(), { ...DATE_PARTS, timeZone }).format(ms))
  const parts = dateIn('en-US', { ...DATE_PARTS, timeZone }).formatToParts(ms)
  const of = (type: Part) => parts.find((p) => p.type === type)!.value
  return date.replace(/[ymd]/g, (key) => of(key === 'y' ? 'year' : key === 'm' ? 'month' : 'day'))
}
/** The same without its year: 12/24. */
export function dayText(ms: number, { zone: timeZone, formats = chosen() }: Asked = {}): string {
  const { region, date } = formats
  const own = { month: 'numeric', day: 'numeric', timeZone } as const
  if (date === 'words') return dateIn(language, { ...own, month: 'short' }).format(ms)
  if (!date) return spaced(dateIn(region ?? browserRegion(), own).format(ms))
  const parts = dateIn('en-US', { ...own, month: '2-digit', day: '2-digit' }).formatToParts(ms)
  const [month, day] = (['month', 'day'] as const).map((type) => parts.find((p) => p.type === type)!.value)
  const mark = date[1]
  return date.startsWith('d') ? `${day}${mark}${month}${mark === '.' ? mark : ''}` : `${month}${mark}${day}`
}
/** A day with no time, as it is kept: 2026-12-24. */
export const dayOf = (day: string) => dayText(Date.parse(`${day}T00:00Z`), { zone: 'UTC' })

export type Fineness = 'minute' | 'second' | 'millisecond'
/** The time of a moment: 15:04. */
export function timeText(ms: number, to: Fineness = 'minute', { zone: timeZone, formats = chosen() }: Asked = {}): string {
  const finer: Intl.DateTimeFormatOptions = to === 'minute' ? {} : { second: '2-digit', ...(to === 'millisecond' && { fractionalSecondDigits: 3 }) }
  const isInTwo = !isTwelve(formats)
  return spaced(dateIn(isInTwo ? 'en-GB' : language, { hour: isInTwo ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: isInTwo ? 'h23' : 'h12', timeZone, ...finer }).format(ms))
}
/** Its date and its time. */
export const momentText = (ms: number, to: Fineness = 'minute', asked: Asked = {}) => `${dateText(ms, asked)} ${timeText(ms, to, asked)}`
/** Its date without the year, and its time: of what is not long ago. */
export const latelyText = (ms: number, to: Fineness = 'minute', asked: Asked = {}) => `${dayText(ms, asked)} ${timeText(ms, to, asked)}`
/** Its day of the week. */
export const weekdayText = (ms: number, { zone: timeZone }: Asked = {}) => dateIn(language, { weekday: 'short', timeZone }).format(ms)
/** All there is to say of when it is: the day of the week, the date, the time to the second, and by which clock. */
export function wholeText(ms: number): string {
  const zone = dateIn(language, { timeZoneName: 'short' }).formatToParts(ms).find((p) => p.type === 'timeZoneName')!.value
  const [weekday, date, time] = [weekdayText(ms), dateText(ms), `${timeText(ms, 'second')} ${zone}`]
  return /^(zh|ja|ko)/.test(language) ? `${date} ${weekday} ${time}` : `${weekday}, ${date}, ${time}`
}
const DAY_MIN = 24 * 60
/** A time of the day, so many minutes into it; the end of it is 24:00, where the hours go so far. */
export const clockText = (minutes: number) => (minutes === DAY_MIN && !isTwelve(chosen()) ? '24:00' : timeText(minutes * 60_000, 'minute', { zone: 'UTC' }))

const two = (n: number) => `${n}`.padStart(2, '0')
/** How long, as a clock counts it down: 4:05, 1:04:05, 2 d 01:04:05. */
export function lastsText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  const [days, hours, minutes] = [Math.floor(s / 86_400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  if (days) return `${days} d ${two(hours)}:${two(minutes)}:${two(s % 60)}`
  return hours ? `${hours}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`
}
