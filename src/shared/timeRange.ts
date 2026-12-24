// The stretch of time that is looked at on the admin pages (components/TimeRangePicker.tsx): up to now, so far back, or
// from one moment up to another. In the address, and in what the server is asked for, it is written as `time`: `3h`, or
// two moments (ms), `1766534400000-1766620800000`.

const HOUR_MS = 3_600_000
export const DAY_MS = 24 * HOUR_MS
/** How long each is (ms), from the shortest on. */
export const SPANS = { '1h': HOUR_MS, '3h': 3 * HOUR_MS, '12h': 12 * HOUR_MS, '1d': DAY_MS, '3d': 3 * DAY_MS, '1w': 7 * DAY_MS, '30d': 30 * DAY_MS } as const
export type Span = keyof typeof SPANS
export const SPAN_IDS = Object.keys(SPANS) as Span[]
/** `to` is no longer of it. */
export type Stretch = { from: number; to: number }
export type TimeRange = Span | Stretch

export const timeText = (range: TimeRange) => (typeof range === 'string' ? range : `${range.from}-${range.to}`)
/** What is written so; null: nothing that is. */
export function timeFrom(text: string | null): TimeRange | null {
  if (text && Object.hasOwn(SPANS, text)) return text as Span
  const [, from, to] = text?.match(/^(\d{1,15})-(\d{1,15})$/) ?? []
  return from && +from < +to ? { from: +from, to: +to } : null
}
export const stretchOf = (range: TimeRange, now: number): Stretch => (typeof range === 'string' ? { from: now - SPANS[range], to: now } : range)
/** What a request asks for; all the time there is, if it says nothing. */
export const stretchAsked = (url: URL, now = Date.now()): Stretch => {
  const range = timeFrom(url.searchParams.get('time'))
  return range ? stretchOf(range, now) : { from: 0, to: Number.MAX_SAFE_INTEGER }
}

const dayAfter = (date: string, days: number) => new Date(Date.parse(`${date}T00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
/**
 * Its days, by whichever calendar `dateAt` tells the date of a moment (2026-12-24): of one up to now so many, today the
 * last; of any other each it touches. `keptDays`: none from before the last so many.
 */
export function datesIn(range: TimeRange, now: number, dateAt: (ms: number) => string, keptDays = Infinity): string[] {
  const { from, to } = stretchOf(range, now)
  const today = dateAt(now)
  const last = dateAt(Math.min(to - 1, now))
  let date = typeof range === 'string' ? dayAfter(today, 1 - Math.max(1, SPANS[range] / DAY_MS)) : dateAt(Math.max(from, 0))
  if (Number.isFinite(keptDays)) date = [date, dayAfter(today, 1 - keptDays)].sort()[1]
  const dates: string[] = []
  for (; date <= last; date = dayAfter(date, 1)) dates.push(date)
  return dates
}
