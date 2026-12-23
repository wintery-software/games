import { createElement, Fragment, isValidElement, type ReactNode, useSyncExternalStore } from 'react'
import { createTranslator, type ICUArgs, type ICUTags, type MessageKeys, type NestedKeyOf, type NestedValueOf } from 'use-intl/core'

import { settingsNow, watchSettings } from '@/components/useSettings'
import en from './en'
import { isLocale, type Locale, localeFor, SOURCE_LOCALE } from './locales'
import zhCN from './zh-CN'

// What the site says, in each of its languages (use-intl, with ICU messages: https://next-intl.dev/docs/usage/translations).
//
// No text a player reads is written in the code: it is a message, by its key, in `zh-CN/` (written first) and in each
// other language's folder, the same key in the same file. `t` says it in the player's language:
//
//   t('weat.pack.title')                              背包 · Backpack
//   t('weat.shop.restock', { minutes: 5 })            5 分钟后补货 · Restocks in 5 min
//   t.rich('weat.shop.restock', { minutes: 5 })       the same on the page, with what is between <v> and </v> as a value
//
// `t` is called while drawing, never kept: a text made once at the top of a module stays in the language it was made in.
// When the language changes the whole page is drawn again (App.tsx); what draws text itself, outside React, hears of it
// by `onLocale`. The server says keys, not text (`Said`): the page puts them into words (`textOf`).
//
// test/i18n.test.ts fails on a key a language lacks, and on text written in the code.

const MESSAGES = { 'zh-CN': zhCN, en } as const
type Messages = typeof zhCN

/** Every message's key. */
export type Key = MessageKeys<Messages, NestedKeyOf<Messages>>
type At<K extends string> = Extract<NestedValueOf<Messages, K>, string>

type Values<M extends string> = ICUArgs<M, { ICUArgument: string | number; ICUNumberArgument: number; ICUDateArgument: Date }>
type RichValues<M extends string> = ICUArgs<M, { ICUArgument: ReactNode; ICUNumberArgument: number; ICUDateArgument: Date }> & Omit<ICUTags<M, (inside: ReactNode) => ReactNode>, 'v'>
/** (Of a key that may be one of several, what any of them takes.) */
type All<T> = (T extends unknown ? (v: T) => void : never) extends (v: infer A) => void ? A : never
type ArgsOf<V> = Partial<V> extends V ? [values?: V] : [values: { [K in keyof V]: V[K] }]

type Translate = {
  <K extends Key>(key: K, ...args: ArgsOf<All<Values<At<K>>>>): string
  /** For the page: a value may be anything drawn, <v>…</v> is a value in the default text colour (its words round it are muted by what they are in), and any other tag is given as a function. */
  rich: <K extends Key>(key: K, ...args: ArgsOf<All<RichValues<At<K>>>>) => ReactNode
  /** Whether there is such a message: for a key made of what is not known here. */
  has: (key: string) => key is Key
}

const LOCALE_NAMES = Object.keys(MESSAGES) as Locale[]
type Loose = { (key: string, values?: object): string; rich: (key: string, values?: object) => ReactNode; has: (key: string) => boolean }
const translators = Object.fromEntries(LOCALE_NAMES.map((locale) => [locale, createTranslator({ locale, messages: MESSAGES[locale] as Record<string, unknown>, timeZone: 'America/Los_Angeles' })])) as unknown as Record<Locale, Loose>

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
export const useLocale = () => useSyncExternalStore(onLocale, localeNow, () => SOURCE_LOCALE)

function choose() {
  const chosen = settingsNow().locale
  const next = chosen && offered.includes(chosen) ? chosen : localeFor(navigator.languages, offered)
  document.documentElement.lang = next
  if (next === locale) return
  locale = next
  for (const l of listeners) l()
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

export const t = Object.assign((key: string, values?: object) => translators[locale](key, values), {
  rich: (key: string, values?: Record<string, unknown>) => translators[locale].rich(key, { v: VALUE, ...keyed(values) }),
  has: (key: string) => translators[locale].has(key),
}) as unknown as Translate

/** Several things named one after another. */
export const listOf = (words: readonly string[]) => words.join(t('shared.list.comma'))
