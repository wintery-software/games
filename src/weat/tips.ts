// The survival guide's lines, told one at a time while one waits: loading, for the first time or up again after a fall, or
// in the lift (WeatTip.tsx, which writes 「你知道吗：」 before each).
//
// They are written in Chinese. One that is synced is told in every other language too, in translation, which no one edits
// there; one that is not, being funny in Chinese alone, only there. Each other language may have lines of its own besides.
//
// Those there are by default are in src/i18n/tips.json, each with what it is in every other language; one that is only
// funny in Chinese (a pun, a saying of its internet) has none, and is told in Chinese alone. Most say one thing twice
// over, told quite seriously as if it were of use (the user's own: 「人被杀，就会死」, 2026-12-23), the rest a plain fact of
// everyday life of no use at all. Short enough for one line on a phone held upright, a comma only where it does not read
// without, and no full stop. What an admin has made of them on Weat's admin page (/weat/admin/, WeatAdmin.tsx) is kept on
// the server (worker/weatTips.ts) as what is not as by default, a new line told once it is translated
// (worker/weatTranslation.ts), to which those in the file are the examples.
//
// Among them, `by` whom, is what those who serve mutter to themselves beside an open window (WeatBust.tsx): edited, kept
// and translated as the rest, and told there alone. By default (src/i18n/grumbles.json) they are of whoever is at a till,
// armed in a gun shop, giving out the army's supplies, the aid station's doctor, and the alliance's four engineers: as
// short and deadpan, each of their own work since the machines turned. A language one is not in yet is told it in English,
// 繁體中文 in 简体中文.

import { ALL_LOCALES, isLocale, type Locale, SOURCE_LOCALE } from '../i18n/locales'
import GRUMBLES from '../i18n/grumbles.json'
import LINES from '../i18n/tips.json'

/** The languages the lines are translated into. */
export type OtherLocale = Exclude<Locale, typeof SOURCE_LOCALE>
export const OTHER_LOCALES = ALL_LOCALES.filter((l): l is OtherLocale => l !== SOURCE_LOCALE)

/** Who mutters. */
export type Role = keyof typeof GRUMBLES
export const ROLES = Object.keys(GRUMBLES) as Role[]
/** `base`: the text of the one by default that it is, or was made of. */
export type SourceTip = { text: string; isSynced: boolean; by?: Role; base?: string }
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
/** All as they are by default. */
export const PAGE_TIPS: EditedTips = {
  source: [
    ...LINES.map(({ [SOURCE_LOCALE]: text }): SourceTip => ({ text, isSynced: SAID.has(text), base: text })),
    ...ROLES.flatMap((by) => GRUMBLES[by].map(({ [SOURCE_LOCALE]: text }): SourceTip => ({ text, isSynced: true, by, base: text }))),
  ],
  own: {},
}
const PAGE_TIP: ReadonlyMap<string, SourceTip> = new Map(PAGE_TIPS.source.map((tip) => [tip.text, tip]))
/** What a line is by default; undefined: it is none of those. */
export const pageTipOf = ({ base }: SourceTip) => (base === undefined ? undefined : PAGE_TIP.get(base))
/** Whether two lines are told alike. */
export const isSameTip = (a: SourceTip, b: SourceTip) => a.text === b.text && a.isSynced === b.isSynced && a.by === b.by

/** As they are kept: what the lines by default, each by its text, were changed to (null: taken out), and those added. */
export type TipEdits = { changed: Record<string, Omit<SourceTip, 'base'> | null>; added: Omit<SourceTip, 'base'>[]; own: EditedTips['own'] }
export function tipEditsOf({ source, own }: EditedTips): TipEdits {
  // (One that says what one by default does is that one, whatever it was made of.)
  const madeOf = new Map<string, SourceTip>()
  for (const isItself of [true, false])
    for (const tip of source) {
      const base = isItself ? tip.text : tip.base
      if (base !== undefined && PAGE_TIP.has(base) && !madeOf.has(base) && ![...madeOf.values()].includes(tip)) madeOf.set(base, tip)
    }
  const isMade = new Set(madeOf.values())
  const plain = ({ base: _, ...tip }: SourceTip) => tip
  return {
    changed: Object.fromEntries(PAGE_TIPS.source.flatMap((page) => {
      const tip = madeOf.get(page.text)
      return tip && isSameTip(tip, page) ? [] : [[page.text, tip ? plain(tip) : null]]
    })),
    added: source.filter((tip) => !isMade.has(tip)).map(plain),
    own,
  }
}
/** The lines there are with those edits: what was added, then the rest in their order. (What was made of a line no longer there by default is one that was added.) */
export function tipsWith({ changed, added, own }: TipEdits): EditedTips {
  const orphans = Object.entries(changed).flatMap(([base, tip]) => (tip && !PAGE_TIP.has(base) ? [tip] : []))
  const page = PAGE_TIPS.source.flatMap((tip) => {
    const to = changed[tip.text]
    return to === undefined ? tip : to ? { ...to, base: tip.text } : []
  })
  // (One that was added, and is there by default since, is there once.)
  const texts = new Set(page.map((tip) => tip.text))
  return { source: [...[...added, ...orphans].filter((tip) => !texts.has(tip.text)), ...page], own }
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
export const grumblesOf = (tips: EditedTips, saidOf: (text: string) => Said | undefined) => Object.fromEntries(ROLES.map((by) => [by, toldOf(tips, saidOf, by)])) as Grumbles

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
  return { source: texts.map((text, i) => {
      const { isSynced, base } = (v.source as Record<string, unknown>[])[i]
      return { text, isSynced: isSynced === true, ...(bys[i] && { by: bys[i] }), ...(typeof base === 'string' && PAGE_TIP.has(base) && { base }) }
    }), own: Object.fromEntries(own.filter(([, list]) => list!.length)) }
}
/**
 * The lines as they were kept. What was kept before only the edits were is all of them: with no line of someone who mutters,
 * from before they did; and from before any was translated, a list for each language edited, or one alone, in Chinese,
 * synced but for those the page has in Chinese alone.
 */
export function readTips(kept: unknown): EditedTips | null {
  if (isRecord(kept) && 'changed' in kept) return tipsOf(tipsWith(kept as TipEdits))
  const all = isRecord(kept) && 'source' in kept ? tipsOf(kept) : oldTipsOf(kept)
  if (!all) return null
  const has = new Set(all.source.flatMap((tip) => [tip.by, tip.text]))
  return tipsWith(tipEditsOf({ ...all, source: [...all.source, ...PAGE_TIPS.source.filter((tip) => tip.by && !has.has(tip.by) && !has.has(tip.text))] }))
}
function oldTipsOf(kept: unknown) {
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
