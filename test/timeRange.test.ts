// The stretch of time an admin page shows (src/shared/timeRange.ts): how it is written, and its days.

import { describe, expect, it } from 'vitest'

import { datesIn, stretchAsked, stretchOf, timeFrom, timeText } from '@/shared/timeRange'
import { stepOf } from '@/weat/performance'
import { dateAt } from '@/weat/sun'

const NOW = Date.parse('2026-12-24T12:00:00-08:00')
const HOUR = 3_600_000
const DAY = 24 * HOUR

it('is written as it is read', () => {
  for (const range of ['3h', '30d', { from: 5, to: 9 }] as const) expect(timeFrom(timeText(range))).toEqual(range)
  for (const text of [null, '', '2h', '9-5', '5-5', '-5', 'toString', '1-2-3']) expect(timeFrom(text), `${text}`).toBeNull()
  expect(stretchOf('3h', NOW)).toEqual({ from: NOW - 3 * HOUR, to: NOW })
  expect(stretchAsked(new URL('http://x/?time=1-2'))).toEqual({ from: 1, to: 2 })
  expect(stretchAsked(new URL('http://x/'))).toMatchObject({ from: 0 })
})

describe('its days', () => {
  it('are so many up to today', () => {
    expect(datesIn('1d', NOW, dateAt)).toEqual(['2026-12-24'])
    expect(datesIn('3h', NOW, dateAt)).toEqual(['2026-12-24'])
    expect(datesIn('3d', NOW, dateAt)).toEqual(['2026-12-22', '2026-12-23', '2026-12-24'])
    expect(datesIn('30d', NOW, dateAt)).toHaveLength(30)
  })
  it('are those another touches, by the clocks there, none to come and none no longer kept', () => {
    const midnight = Date.parse('2026-12-21T00:00:00-08:00')
    expect(datesIn({ from: midnight, to: midnight + DAY }, NOW, dateAt)).toEqual(['2026-12-21'])
    expect(datesIn({ from: midnight - 1, to: midnight + DAY + 1 }, NOW, dateAt)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22'])
    expect(datesIn({ from: midnight + 2 * DAY, to: NOW + 9 * DAY }, NOW, dateAt)).toEqual(['2026-12-23', '2026-12-24'])
    expect(datesIn({ from: 0, to: NOW }, NOW, dateAt, 2)).toEqual(['2026-12-23', '2026-12-24'])
    expect(datesIn({ from: 0, to: midnight }, NOW, dateAt, 2)).toEqual([])
  })
})

it('is told by the minute only while that is kept', () => {
  const of = (from: number, to = NOW) => stepOf({ from, to }, NOW) / 60_000
  expect([of(NOW - HOUR), of(NOW - 3 * HOUR), of(NOW - 12 * HOUR), of(NOW - DAY)]).toEqual([1, 1, 5, 5])
  expect([of(NOW - 3 * DAY), of(NOW - 7 * DAY), of(NOW - 30 * DAY), of(NOW - 90 * DAY)]).toEqual([60, 60, 180, 720])
  expect(of(NOW - 5 * DAY, NOW - 5 * DAY + HOUR)).toBe(60)
})
