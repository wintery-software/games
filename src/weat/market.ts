// Which real prices those of Weat's food follow: each thing an index of the US consumer price index (CPI-U, the average
// of US cities, not seasonally adjusted), told by the Bureau of Labor Statistics once a month. As many hundredths as an
// index moves, so many does the price (worker/weatMarket.ts).

import { EVERYWHERE } from './economy'
import type { GearKind } from './gear'
import DATA from './market.json'
import { numbers } from './numbers'

/** The indexes, by the codes of what they are of, and their names as they are told on the admin page. */
export const SERIES = DATA.series
export type Series = keyof typeof SERIES

export const FOLLOWED = DATA.followed as Partial<Record<GearKind, Series>>

/** Whether the price of a thing everywhere goes by the real one: by none that a person has set. */
export const isFollowing = (place: string, item: string, isHeld: boolean) => place === EVERYWHERE && Object.hasOwn(FOLLOWED, item) && !isHeld

/** More than this share at once is not followed before an admin has agreed. */
export const MARKET = numbers('market', { changeMost: [0, 1] })

/** A month of an index: `2026M11`. */
export type Month = string
export const monthText = (m: Month) => `${+m.slice(0, 4)} 年 ${+m.slice(5)} 月`

/** Of one thing: the index its price goes by now, and one it is still to be agreed to; what it costs, and whether a person has set that (it then follows nothing). */
export type MarketRow = { item: GearKind; series: Series; month: Month; level: number; nextMonth: Month | null; nextLevel: number | null; value: number | null; isHeld: boolean }
/** What it would cost by the index that is next. */
export const nextValue = ({ value, level, nextLevel }: Pick<MarketRow, 'level' | 'nextLevel'> & { value: number }) => +((value * nextLevel!) / level).toFixed(4)
/** By what share an index moved, up or down; and whether it is followed only once an admin has agreed. */
export const changeOf = ({ level, nextLevel }: Pick<MarketRow, 'level' | 'nextLevel'>) => Math.abs(nextLevel! / level - 1)
export const isToAgree = (r: Pick<MarketRow, 'level' | 'nextLevel'>) => changeOf(r) > MARKET.changeMost
/** `month`: the one it was seen to be offered for. */
export type MarketAct = { act: 'take' | 'leave'; item: GearKind; month: Month } | { act: 'follow' | 'hold'; item: GearKind }
