// The languages the site is written in, and which of them a player reads.

/** Each language by its BCP 47 tag, with its own name for itself. The first is the one everything is written in first. */
export const LOCALES = { 'zh-CN': '简体中文', en: 'English', 'zh-TW': '繁體中文', ja: '日本語', ko: '한국어', es: 'Español' } as const

export type Locale = keyof typeof LOCALES

export const SOURCE_LOCALE = 'zh-CN' satisfies Locale
/** Every new message is written in these two at once; the others are put into words later (scripts/translations.mjs). */
export const WRITTEN_LOCALES = ['zh-CN', 'en'] as const satisfies readonly Locale[]
export type WrittenLocale = (typeof WRITTEN_LOCALES)[number]
/** What a message is said in until it is in the player's language. */
export const standInOf = (locale: Locale): WrittenLocale => (locale === 'zh-CN' || locale === 'zh-TW' ? 'zh-CN' : 'en')

export const ALL_LOCALES = Object.keys(LOCALES) as readonly Locale[]

export const isLocale = (v: unknown): v is Locale => typeof v === 'string' && Object.hasOwn(LOCALES, v)

const languageOf = (tag: string) => tag.toLowerCase().split('-')[0]
/** Chinese is written in two ways: by the script a tag names, or its region's. */
const isTraditional = (tag: string) => /^zh-(?:hant|(?!hans)(?:.*-)?(?:tw|hk|mo))(?:-|$)/i.test(tag)

/** The first language of the player's (the browser's, in their order) that is `offered`, whatever its region (Chinese in the script they read, where there is one); English for one who reads none of them, where there is English. */
export function localeFor(wanted: readonly string[], offered: readonly Locale[]): Locale {
  for (const w of wanted) {
    const found = offered.filter((l) => languageOf(l) === languageOf(w))
    if (found.length) return found.find((l) => isTraditional(l) === isTraditional(w)) ?? found[0]
  }
  return offered.includes('en') && wanted.length ? 'en' : offered[0]
}
