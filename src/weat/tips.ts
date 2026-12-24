// The survival guide's lines, told one at a time while one waits: fallen, loading, or in the lift (WeatTip.tsx, which
// writes 「你知道吗：」 before each). Each language has a list of its own (src/i18n/<language>/weat/tips.ts).
//
// Those are what is told until a list is edited on Weat's own admin page (/weat/admin/, WeatAdmin.tsx): from then on
// the one kept there (worker/weatTips.ts).

import en from '../i18n/en/weat/tips'
import es from '../i18n/es/weat/tips'
import ja from '../i18n/ja/weat/tips'
import ko from '../i18n/ko/weat/tips'
import { isLocale, type Locale, SOURCE_LOCALE } from '../i18n/locales'
import zhCN from '../i18n/zh-CN/weat/tips'
import zhTW from '../i18n/zh-TW/weat/tips'

/** A list for each language, or for those of them that were edited. */
export type Tips = Record<Locale, readonly string[]>
export type EditedTips = Partial<Tips>

export const TIPS: Tips = { 'zh-CN': zhCN, en, 'zh-TW': zhTW, ja, ko, es }

/** The longest one may be (two lines on a phone held upright), and the most there may be. */
export const TIP_MAX: Record<Locale, number> = { 'zh-CN': 40, en: 90, 'zh-TW': 40, ja: 50, ko: 60, es: 90 }
export const TIPS_MAX = 500

/** A list as it is kept: each trimmed, or null if it is none (nothing in it, one empty, too long or there twice, too many). */
function listOf(list: unknown, locale: Locale): string[] | null {
  if (!Array.isArray(list) || !list.length || list.length > TIPS_MAX || !list.every((tip) => typeof tip === 'string')) return null
  const tips = (list as string[]).map((tip) => tip.trim())
  return tips.every((tip) => tip && tip.length <= TIP_MAX[locale] && !/\p{Cc}/u.test(tip)) && new Set(tips).size === tips.length ? tips : null
}
/** The lists as they are kept, by language; null if there is none, or any of them is not one (`listOf`). A list alone is one of before there were languages. */
export function tipsOf(kept: unknown): EditedTips | null {
  if (typeof kept !== 'object' || !kept) return null
  const lists = Object.entries(Array.isArray(kept) ? { [SOURCE_LOCALE]: kept } : kept).map(([locale, list]) => [locale, isLocale(locale) ? listOf(list, locale) : null] as const)
  return lists.length && lists.every(([, list]) => list) ? (Object.fromEntries(lists) as EditedTips) : null
}

let told = TIPS
let last: string | undefined

/** From now on these are told, and the page's own in the languages there are none for. */
export function setTips(tips: EditedTips) {
  told = { ...TIPS, ...tips }
}
export const isTold = (tip: string, locale: Locale) => told[locale].includes(tip)

/** One of them, never the same twice running (unless there is but one). */
export function nextTip(locale: Locale, rnd = Math.random) {
  const all = told[locale]
  const others = all.length > 1 ? all.filter((tip) => tip !== last) : all
  return (last = others[Math.floor(rnd() * others.length)])
}
