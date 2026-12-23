// The languages the site is written in, and which of them a player reads.

/** Each language by its BCP 47 tag, with its own name for itself. The first is the one everything is written in first. */
export const LOCALES = { 'zh-CN': '简体中文', en: 'English' } as const

export type Locale = keyof typeof LOCALES

export const SOURCE_LOCALE = 'zh-CN' satisfies Locale

export const isLocale = (v: unknown): v is Locale => typeof v === 'string' && Object.hasOwn(LOCALES, v)

/** The first language of the player's (the browser's, in their order) that is `offered`, whatever its region; English for one who reads none of them, where there is English. */
export function localeFor(wanted: readonly string[], offered: readonly Locale[]): Locale {
  const languageOf = (tag: string) => tag.toLowerCase().split('-')[0]
  for (const w of wanted) {
    const found = offered.find((l) => languageOf(l) === languageOf(w))
    if (found) return found
  }
  return offered.includes('en') && wanted.length ? 'en' : offered[0]
}
