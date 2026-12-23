// Day and night in the world are those of the place it is made after, now: by the sun's own height there. The page and
// the server go by the same.

import { MIDDLE } from './geo'

/** The clocks people there go by. */
const TIME_ZONE = 'America/Los_Angeles'
const RAD = Math.PI / 180
const DAY_MS = 86_400_000
/** Noon of the first of January 2000, which the sun's numbers count from (UTC). */
const EPOCH_MS = Date.UTC(2000, 0, 1, 12)
/** The sun's middle as it sets: its edge at the horizon, and the air's bending of its light. */
const SET_DEG = -0.833
/** It is wholly night with the sun so far under the horizon, and wholly day with it so far over it. */
const DARK_DEG = -7
const LIGHT_DEG = 6

/** How high the sun stands (degrees), at a time (ms, as Date.now): the Astronomical Almanac's short formula, good to a hundredth. */
export function sunHeight(ms: number) {
  const d = (ms - EPOCH_MS) / DAY_MS
  const g = (357.529 + 0.98560028 * d) * RAD
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD
  const e = (23.439 - 0.00000036 * d) * RAD
  const rise = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l))
  const tilt = Math.asin(Math.sin(e) * Math.sin(l))
  const hour = (280.46062 + 360.98564737 * d + MIDDLE.lon) * RAD - rise
  const lat = MIDDLE.lat * RAD
  return Math.asin(Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(hour)) / RAD
}
export const isNight = (ms: number) => sunHeight(ms) < SET_DEG
/** 1 by day, 0 by night, and between at dusk and dawn. */
export function dayAt(ms: number) {
  const k = Math.min(1, Math.max(0, (sunHeight(ms) - DARK_DEG) / (LIGHT_DEG - DARK_DEG)))
  return k * k * (3 - 2 * k)
}

let clock: Intl.DateTimeFormat | null = null
/** What the clocks there say: minutes into the day. */
export function minutesAt(ms: number) {
  clock ??= new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const [h, m] = clock.format(ms).split(':').map(Number)
  return h * 60 + m
}
/** The time today, by those clocks, so many minutes into the day. */
export const timeAt = (ms: number, minutes: number) => ms + (minutes - minutesAt(ms)) * 60_000
