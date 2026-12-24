// What a shop is called, where an admin has given it a name (worker/weatShops.ts): in Chinese, and in every other language.
// Without one it is called what the game calls it (say.ts). The signs on the walls say the same (signs.ts).

import type { Locale } from '../i18n/locales'

export type ShopName = { zh: string | null; other: string | null }
export type ShopNames = Record<string, ShopName>
export const NAME_MOST = 40
/** What else is given one so, by its place (rooms/all.ts): no shop, but a business all the same. */
export const NAMED = ['costco', 'mcdonalds', 'fiorillos', 'cramers', 'bank', 'orlo', 'alba'] as const
export const isNamed = (id: unknown): id is (typeof NAMED)[number] => (NAMED as readonly unknown[]).includes(id)

let names: ShopNames = {}
let changes = 0
export const setShopNames = (all: ShopNames) => void ((names = all), changes++)
/** How many times they have been given anew: what is laid out by them asks whether it still is so. */
export const shopNamesAt = () => changes
/** (The page says which language is read: say.ts.) */
let localeNow: () => Locale = () => 'zh-CN'
export const namesIn = (now: () => Locale) => void (localeNow = now)
/** The name it was given; undefined: none. */
export const givenName = (id: string): string | undefined => names[id]?.[localeNow() === 'zh-CN' ? 'zh' : 'other'] ?? undefined
