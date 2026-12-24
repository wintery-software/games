import { createElement, Fragment, isValidElement, type ReactNode, useSyncExternalStore } from 'react'
import { createTranslator } from 'use-intl/core'

import { settingsNow, watchSettings } from '@/components/useSettings'
import en from './en'
import type { Args, ArgsRich, Key, Said } from './keys'
import { isLocale, type Locale, localeFor, SOURCE_LOCALE, standInOf, type WrittenLocale } from './locales'
import zhCN from './zh-CN'

export type { Key, Said } from './keys'

// What the site says, in each of its languages (use-intl, with ICU messages: https://next-intl.dev/docs/usage/translations).
//
// No text a player reads is written in the code: it is a message, by its key, in `zh-CN/` (written first) and in `en/`,
// the same key in the same file. `t` says it in the player's language:
//
//   t('weat.pack.title')                              背包 · Backpack
//   t('weat.shop.restock', { n: 5 })                  下次补货时间：5 分钟后 · Next restock: in 5 min
//   t.rich('weat.shop.restock', { n: 5 })             the same on the page, with what is between <v> and </v> as a value
//
// `t` is called while drawing, never kept: a text made once at the top of a module stays in the language it was made in.
// When the language changes the whole page is drawn again (App.tsx); what draws text itself, outside React, hears of it
// by `onLocale`. The server says keys, not text (`said`, keys.ts): the page puts them into words (`textOf`).
//
// The other languages (`zh-TW/`, `ja/`, `ko/`, `es/`) follow later: a message one of them has not yet, or cannot say with
// the values it is given, is said in its stand-in (`standInOf`: English; for 繁體中文, 简体中文). So a new message needs no
// more than its Chinese and its English. `npm run translations` lists what the others lack, and what was changed since.
//
// test/i18n.test.ts fails on a key that Chinese or English lacks, and on text written in the code.

const WRITTEN = { 'zh-CN': zhCN, en } as const satisfies Record<WrittenLocale, unknown>
/** The others are fetched by those who read them. */
const FETCHED: Record<Exclude<Locale, WrittenLocale>, () => Promise<{ default: object }>> = {
  'zh-TW': () => import('./zh-TW'),
  ja: () => import('./ja'),
  ko: () => import('./ko'),
  es: () => import('./es'),
}

type Translate = {
  <K extends Key>(key: K, ...args: Args<K, string | number>): string
  /** For the page: a value may be anything drawn, <v>…</v> is a value in the default text colour (its words round it are muted by what they are in), and any other tag is given as a function. */
  rich: <K extends Key>(key: K, ...args: ArgsRich<K>) => ReactNode
  /** Whether there is such a message: for a key made of what is not known here. */
  has: (key: string) => key is Key
}

type Loose = { (key: string, values?: object): string; rich: (key: string, values?: object) => ReactNode; has: (key: string) => boolean }
const translatorOf = (locale: Locale, messages: object, onError?: () => never) => createTranslator({ locale, messages: messages as Record<string, unknown>, timeZone: 'America/Los_Angeles', onError }) as unknown as Loose
const translators: Partial<Record<Locale, Loose>> & Record<WrittenLocale, Loose> = { 'zh-CN': translatorOf('zh-CN', WRITTEN['zh-CN']), en: translatorOf('en', WRITTEN.en) }

/** A language that is fetched, saying what it lacks in its stand-in. */
function withStandIn(locale: Locale, messages: object): Loose {
  const own = translatorOf(locale, messages, () => {
    throw new Error('not said')
  })
  const standIn = translators[standInOf(locale)]
  const either = <T>(key: string, say: (of: Loose) => T) => {
    if (!own.has(key)) return say(standIn)
    try {
      return say(own)
    } catch {
      return say(standIn)
    }
  }
  return Object.assign((key: string, values?: object) => either(key, (of) => of(key, values)), {
    rich: (key: string, values?: object) => either(key, (of) => of.rich(key, values)),
    has: (key: string) => own.has(key) || standIn.has(key),
  })
}

let locale: Locale = SOURCE_LOCALE
/** The languages the screen in front is written in (nav.ts). */
let offered: readonly Locale[] = [SOURCE_LOCALE]
const listeners = new Set<() => void>()

/** The language now. */
export const localeNow = () => locale
/** The languages there are to choose from now. */
export const localesNow = () => offered

/** Hears the language change; undone by what it returns. */
export function onLocale(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** The language now, and draws again when it changes. */
export const useLocale = (): Locale => useSyncExternalStore(onLocale, localeNow, () => SOURCE_LOCALE)

/** What is said from now on. */
function use(next: Locale) {
  document.documentElement.lang = next
  if (next === locale) return
  locale = next
  for (const l of listeners) l()
}

let hasChosen = false
/** The player's language: at once, or as soon as it is here; until then the one now goes on (its stand-in, on a page only just opened). */
function choose() {
  const next = localeWanted()
  if (translators[next]) use(next)
  else {
    if (!hasChosen) use(standInOf(next))
    void FETCHED[next as keyof typeof FETCHED]().then(
      ({ default: messages }) => {
        translators[next] ??= withStandIn(next, messages)
        if (next === localeWanted()) use(next)
      },
      // (Not to be had now: asked for again with the next choice, or the next page.)
      () => {},
    )
  }
  hasChosen = true
}
function localeWanted() {
  const chosen = settingsNow().locale
  return chosen && offered.includes(chosen) ? chosen : localeFor(navigator.languages, offered)
}

let isWatching = false
/** A screen comes up that is written in these languages: the player's, or the browser's, of them is what is said. (On the page only; before it, and on the server, all is in the first language.) */
export function offerLocales(locales: readonly Locale[] = [SOURCE_LOCALE]) {
  // (A dev build: ?locale=en, for a language not offered yet.)
  const tried = import.meta.env.PUBLIC_DEV_PANEL_ENABLED && new URLSearchParams(location.search).get('locale')
  offered = isLocale(tried) ? [tried] : locales
  if (!isWatching) watchSettings(choose)
  isWatching = true
  choose()
}

/** A value among its words. */
const VALUE = (inside: ReactNode) => createElement('span', { className: 'text-foreground' }, inside)

const keyed = (values: Record<string, unknown> = {}) => Object.fromEntries(Object.entries(values).map(([name, v]) => [name, isValidElement(v) ? createElement(Fragment, { key: name }, v) : v]))

export const t = Object.assign((key: string, values?: object) => translators[locale]!(key, values), {
  rich: (key: string, values?: Record<string, unknown>) => translators[locale]!.rich(key, { v: VALUE, ...keyed(values) }),
  has: (key: string) => translators[locale]!.has(key),
}) as unknown as Translate

/** Several things named one after another. */
export const listOf = (words: readonly string[]) => words.join(t('shared.list.comma'))

/** Its values, those that are messages themselves put into words. */
const inWords = (values: NonNullable<Said[1]> = {}) => Object.fromEntries(Object.entries(values).map(([name, v]) => [name, typeof v === 'object' ? textOf(v) : v]))
/** What the server said, in words. */
export const textOf = ([key, values]: Said): string => (t as (key: Key, values: object) => string)(key, inWords(values))
/** The same on the page, as `t.rich` says it (`v`: how a value is drawn, where not in the default text colour). */
export const richOf = ([key, values]: Said, v: (inside: ReactNode) => ReactNode = VALUE): ReactNode => (t.rich as (key: Key, values: object) => ReactNode)(key, { ...inWords(values), v })
