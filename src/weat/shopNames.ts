// What a shop is called, where an admin has given it a name (worker/weatShops.ts): in Chinese, and in every other language.
// Without one it is called what the game calls it (say.ts). The sign on its wall stays as it was made (signs.ts).

import type { Locale } from '../i18n/locales'

export type ShopName = { zh: string | null; other: string | null }
export type ShopNames = Record<string, ShopName>
export const NAME_MOST = 40

let names: ShopNames = {}
export const setShopNames = (all: ShopNames) => void (names = all)
/** (The page says which language is read: say.ts.) */
let localeNow: () => Locale = () => 'zh-CN'
export const namesIn = (now: () => Locale) => void (localeNow = now)
/** The name it was given; undefined: none. */
export const givenName = (id: string): string | undefined => names[id]?.[localeNow() === 'zh-CN' ? 'zh' : 'other'] ?? undefined
