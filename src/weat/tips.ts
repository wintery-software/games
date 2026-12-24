// The survival guide's lines, told one at a time while one waits: loading, for the first time or up again after a fall, or
// in the lift (WeatTip.tsx, which writes 「你知道吗：」 before each).
//
// They are written in Chinese. One that is synced is told in every other language too, in translation, which no one edits
// there; one that is not, being funny in Chinese alone, only there. Each other language may have lines of its own besides.
//
// The page has a list of its own (src/i18n/tips.ts), told until it is edited on Weat's admin page (/weat/admin/,
// WeatAdmin.tsx): from then on the one kept there (worker/weatTips.ts), its new lines once they are translated
// (worker/weatTranslation.ts).
//
// Among them, `by` whom, is what those who serve mutter to themselves beside an open window (WeatBust.tsx): edited, kept
// and translated as the rest, and told there alone. Whoever has none in an edited list has the page's (src/i18n/grumbles.ts).

import { ALL_LOCALES, isLocale, type Locale, SOURCE_LOCALE } from '../i18n/locales'
import GRUMBLES from '../i18n/grumbles'
import LINES from '../i18n/tips'

/** The languages the lines are translated into. */
export type OtherLocale = Exclude<Locale, typeof SOURCE_LOCALE>
export const OTHER_LOCALES = ALL_LOCALES.filter((l): l is OtherLocale => l !== SOURCE_LOCALE)

/** Who mutters. */
export type Role = keyof typeof GRUMBLES
export const ROLES = Object.keys(GRUMBLES) as Role[]
export type SourceTip = { text: string; isSynced: boolean; by?: Role }
/** As they are edited: the Chinese ones, and those another language has of its own. */
export type EditedTips = { source: SourceTip[]; own: Partial<Record<OtherLocale, string[]>> }
/** A line in every other language. */
export type Said = Record<OtherLocale, string>
/** As they are told: a list for each language. */
export type Tips = Record<Locale, readonly string[]>

const isWhole = <S extends Partial<Said>>(said: S): said is S & Said => OTHER_LOCALES.every((l) => said[l])
/** The translations the page has, by the Chinese. */
export const SAID: ReadonlyMap<string, Said> = new Map([
  ...LINES.flatMap((line: { [SOURCE_LOCALE]: string } & Partial<Said>) => (isWhole(line) ? [[line[SOURCE_LOCALE], line] as const] : [])),
  ...ROLES.flatMap((by) => GRUMBLES[by].map(({ [SOURCE_LOCALE]: text, en }) => [text, { en, 'zh-TW': text, ja: en, ko: en, es: en }] as const)),
])
export const PAGE_TIPS: EditedTips = { source: LINES.map(({ [SOURCE_LOCALE]: text }) => ({ text, isSynced: SAID.has(text) })), own: {} }
const PAGE_GRUMBLES = ROLES.flatMap((by) => GRUMBLES[by].map(({ [SOURCE_LOCALE]: text }): SourceTip => ({ text, isSynced: true, by })))
/** With what the page has for whoever has nothing to mutter in them. */
export function withGrumbles({ source, own }: EditedTips): EditedTips {
  const has = new Set(source.flatMap((tip) => [tip.by, tip.text]))
  return { source: [...source, ...PAGE_GRUMBLES.filter((tip) => !has.has(tip.by) && !has.has(tip.text))], own }
}

/** What is told in each language: its own lines, and those translated into it. One not translated yet is not told there, nor said in Chinese. `by`: what they mutter, in place of the guide's. */
export function toldOf(tips: EditedTips, saidOf: (text: string) => Said | undefined, by?: Role): Tips {
  const source = tips.source.filter((tip) => tip.by === by)
  const own = by ? {} : tips.own
  const synced = source.filter((tip) => tip.isSynced).flatMap(({ text }) => saidOf(text) ?? [])
  return Object.fromEntries(ALL_LOCALES.map((l) => [l, l === SOURCE_LOCALE ? source.map((tip) => tip.text) : [...new Set([...(own[l] ?? []), ...synced.map((said) => said[l])])]])) as unknown as Tips
}
export const TIPS = toldOf(PAGE_TIPS, (text) => SAID.get(text))
export type Grumbles = Record<Role, Tips>
export const grumblesOf = (tips: EditedTips, saidOf: (text: string) => Said | undefined) => Object.fromEntries(ROLES.map((by) => [by, toldOf(withGrumbles(tips), saidOf, by)])) as Grumbles

/** The longest one may be (two lines on a phone held upright), and the most there may be in one language. */
export const TIP_MAX: Record<Locale, number> = { 'zh-CN': 40, en: 90, 'zh-TW': 40, ja: 50, ko: 60, es: 90 }
export const TIPS_MAX = 500

/** Whether it can be told in that language as it is. */
export const isTip = (tip: unknown, locale: Locale): tip is string => typeof tip === 'string' && !!tip && tip === tip.trim() && tip.length <= TIP_MAX[locale] && !/\p{Cc}/u.test(tip)

/** A list as it is kept: each trimmed, or null if it is none (one empty, too long or there twice, too many). */
function listOf(list: unknown, locale: Locale): string[] | null {
  if (!Array.isArray(list) || list.length > TIPS_MAX) return null
  const tips = list.map((tip: unknown) => (typeof tip === 'string' ? tip.trim() : ''))
  return tips.every((tip) => isTip(tip, locale)) && new Set(tips).size === tips.length ? tips : null
}
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && !!v && !Array.isArray(v)

/** The lines as they are edited; null if `v` is not that. */
export function tipsOf(v: unknown): EditedTips | null {
  if (!isRecord(v) || !Array.isArray(v.source) || !v.source.length || !v.source.every(isRecord) || !isRecord(v.own)) return null
  const texts = listOf(v.source.map((tip) => tip.text), SOURCE_LOCALE)
  const own = Object.entries(v.own).map(([locale, list]) => [locale, isLocale(locale) && locale !== SOURCE_LOCALE ? listOf(list, locale) : null] as const)
  const bys = v.source.map(({ by }) => by as Role | undefined)
  if (!texts || !own.every(([, list]) => list) || !bys.every((by) => by === undefined || ROLES.includes(by))) return null
  return { source: texts.map((text, i) => ({ text, isSynced: (v.source as Record<string, unknown>[])[i].isSynced === true, ...(bys[i] && { by: bys[i] }) })), own: Object.fromEntries(own.filter(([, list]) => list!.length)) }
}
/**
 * The lines as they were kept, which may be from before any was translated: then a list for each language edited, or one
 * alone, in Chinese. Those in Chinese are synced, but for the ones the page has in Chinese alone.
 */
export function readTips(kept: unknown): EditedTips | null {
  if (isRecord(kept) && 'source' in kept) return tipsOf(kept)
  const { [SOURCE_LOCALE]: chinese, ...others } = Array.isArray(kept) ? { [SOURCE_LOCALE]: kept as unknown } : isRecord(kept) ? kept : {}
  const alone = new Set(PAGE_TIPS.source.filter((tip) => !tip.isSynced).map((tip) => tip.text))
  return tipsOf({ source: Array.isArray(chinese) ? chinese.map((text: string) => ({ text, isSynced: !alone.has(text) })) : PAGE_TIPS.source, own: others })
}

let told = TIPS
let grumbles = grumblesOf(PAGE_TIPS, (text) => SAID.get(text))
let last: string | undefined

/** From now on these are told, and the page's own in a language there are none for. */
export function setTips(tips: Partial<Tips>) {
  told = Object.fromEntries(ALL_LOCALES.map((l) => [l, tips[l]?.length ? tips[l] : TIPS[l]])) as unknown as Tips
}
export const setGrumbles = (now: Grumbles) => void (grumbles = now)
export const grumblesBy = (role: Role, locale: Locale) => grumbles[role]?.[locale] ?? []
export const isTold = (tip: string, locale: Locale) => told[locale].includes(tip)

/** One of them, never the same twice running (unless there is but one). */
export function nextTip(locale: Locale, rnd = Math.random) {
  const all = told[locale]
  const others = all.length > 1 ? all.filter((tip) => tip !== last) : all
  return (last = others[Math.floor(rnd() * others.length)])
}
