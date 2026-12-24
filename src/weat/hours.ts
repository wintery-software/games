// When the shops are open (shops.ts), by the clocks there (sun.ts): each day of the week its own hours, or none, and whether
// a shop trades at all for now; both are numbers of the economy (economy.ts), changed as the prices are. Out of its hours no
// one goes in or is served; whoever is in goes out as ever.

import { hourOf, valueOf } from './economy'
import { minutesAt, weekdayAt } from './sun'

const DAY_MIN = 24 * 60
/** From when to when (minutes into the day); `to` before `from`: of the day after. */
export type Hours = { from: number; to: number }
export const ALL_DAY: Hours = { from: 0, to: DAY_MIN }
export const isAllDay = (h: Hours | null) => h?.from === 0 && h.to === DAY_MIN

/** As they are kept, one number to be read: from 09:00 to 21:00 is 9002100; the whole day 2400; 0: shut that day. */
const clockNumber = (min: number) => Math.floor(min / 60) * 100 + (min % 60)
const minutesOf = (clock: number) => Math.floor(clock / 100) * 60 + (clock % 100)
export const hoursNumber = (h: Hours | null) => (h ? clockNumber(h.from) * 10_000 + clockNumber(h.to) : 0)
export const hoursFrom = (v: number): Hours | null => (v ? { from: minutesOf(Math.floor(v / 10_000)), to: minutesOf(v % 10_000) } : null)
export function isHoursNumber(v: number) {
  if (!Number.isInteger(v) || v < 0) return false
  const h = hoursFrom(v)
  return !h || (hoursNumber(h) === v && h.from < DAY_MIN && h.to > 0 && h.to <= DAY_MIN && h.from !== h.to)
}

const clockText = (min: number) => `${`${Math.floor(min / 60)}`.padStart(2, '0')}:${`${min % 60}`.padStart(2, '0')}`
export const hoursText = ({ from, to }: Hours) => `${clockText(from)}–${clockText(to)}`

/** (Of a shop none are told of: it is always open, as is what is no shop.) */
const hoursOn = (shop: string, day: number): Hours | null => {
  const v = valueOf(hourOf((day + 7) % 7), shop)
  return v === undefined ? ALL_DAY : hoursFrom(v)
}
/** Not trading for now, whatever its hours. */
export const isSuspended = (shop: string) => valueOf('shop/isOpen', shop) === 0
/** The hours it is open in at that time (ms, as Date.now); null: it is shut. */
export function openHoursAt(shop: string, ms: number): Hours | null {
  if (isSuspended(shop)) return null
  const [day, minute] = [weekdayAt(ms), minutesAt(ms)]
  const [today, yesterday] = [hoursOn(shop, day), hoursOn(shop, day - 1)]
  if (today && minute >= today.from && minute < (today.to > today.from ? today.to : DAY_MIN)) return today
  return yesterday && yesterday.to < yesterday.from && minute < yesterday.to ? yesterday : null
}
export const isOpenAt = (shop: string, ms: number) => !!openHoursAt(shop, ms)
/** When a shut shop is next open: so many days on, which day that is, and the time; null: not within the week, or not known. */
export function nextOpenAt(shop: string, ms: number): { inDays: number; day: number; time: string } | null {
  if (isSuspended(shop)) return null
  const [today, minute] = [weekdayAt(ms), minutesAt(ms)]
  for (let inDays = 0; inDays <= 7; inDays++) {
    const day = (today + inDays) % 7
    const h = hoursOn(shop, day)
    if (h && (inDays || h.from > minute)) return { inDays, day, time: clockText(h.from) }
  }
  return null
}

/** What a shop's hours come to over a day, as pieces of it (minutes), those from the night before too. */
export function piecesOf(today: Hours | null, yesterday: Hours | null): Hours[] {
  const early = yesterday && yesterday.to < yesterday.from ? [{ from: 0, to: yesterday.to }] : []
  return today ? [...early, { from: today.from, to: today.to > today.from ? today.to : DAY_MIN }] : early
}

