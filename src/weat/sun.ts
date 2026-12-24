// Day and night in the world are those of the place it is made after, now: by the sun's own height there. The page and
// the server go by the same.

import { MIDDLE, turned } from './geo'

/** The clocks people there go by. */
export const TIME_ZONE = 'America/Los_Angeles'
const RAD = Math.PI / 180
const DAY_MS = 86_400_000
/** Noon of the first of January 2000, which the sun's numbers count from (UTC). */
const EPOCH_MS = Date.UTC(2000, 0, 1, 12)
/** The sun's middle as it sets: its edge at the horizon, and the air's bending of its light. */
const SET_DEG = -0.833
/** It is wholly night with the sun so far under the horizon, and wholly day with it so far over it. */
const DARK_DEG = -7
const LIGHT_DEG = 6
/** So high, the air takes little of its light. */
const CLEAR_DEG = 18

/** Where the sun stands (degrees), at a time (ms, as Date.now): how high, and which way, from north by east. The Astronomical Almanac's short formula, good to a hundredth. */
export function sunAt(ms: number): { height: number; azimuth: number } {
  const d = (ms - EPOCH_MS) / DAY_MS
  const g = (357.529 + 0.98560028 * d) * RAD
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD
  const e = (23.439 - 0.00000036 * d) * RAD
  const rise = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l))
  const tilt = Math.asin(Math.sin(e) * Math.sin(l))
  const hour = (280.46062 + 360.98564737 * d + MIDDLE.lon) * RAD - rise
  const lat = MIDDLE.lat * RAD
  const height = Math.asin(Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(hour)) / RAD
  const azimuth = Math.atan2(-Math.cos(tilt) * Math.sin(hour), Math.sin(tilt) * Math.cos(lat) - Math.cos(tilt) * Math.sin(lat) * Math.cos(hour)) / RAD
  return { height, azimuth: (azimuth + 360) % 360 }
}
export const sunHeight = (ms: number) => sunAt(ms).height
/** The way to it in the world, of a length of 1: along x, up, and along z. */
export function wayToSun({ height, azimuth }: { height: number; azimuth: number }): [x: number, y: number, z: number] {
  const flat = Math.cos(height * RAD)
  const [x, z] = turned(Math.sin(azimuth * RAD) * flat, -Math.cos(azimuth * RAD) * flat)
  return [x, Math.sin(height * RAD), z]
}
/** How much of its light comes through the air: none once it has set, the less the lower it stands. */
export function sunlightAt(height: number) {
  const k = Math.min(1, Math.max(0, (height - SET_DEG) / (CLEAR_DEG - SET_DEG)))
  return k * (2 - k)
}
/** How much of the night's own light there is: all of it once it is wholly night. */
export const moonlightAt = (height: number) => Math.min(1, Math.max(0, (SET_DEG - height) / (SET_DEG - DARK_DEG)))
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
let calendar: Intl.DateTimeFormat | null = null
/** The day there: as its date is written (2026-12-24). */
export function dateAt(ms: number) {
  calendar ??= new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
  return calendar.format(ms)
}
/** And of the week, Sunday the first (0 to 6). */
export const weekdayAt = (ms: number) => new Date(`${dateAt(ms)}T00:00Z`).getUTCDay()
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
let fullClock: Intl.DateTimeFormat | null = null
/** What a clock with its calendar says there. `weekday`: 1 to 7, from Monday on. */
export type Clock = { year: number; month: number; day: number; weekday: number; hour: number; minute: number }
export function clockAt(ms: number): Clock {
  fullClock ??= new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
  const of = Object.fromEntries(fullClock.formatToParts(ms).map(({ type, value }) => [type, value]))
  return { year: +of.year, month: +of.month, day: +of.day, weekday: DAYS.indexOf(of.weekday) + 1, hour: +of.hour, minute: +of.minute }
}
/** The time today, by those clocks, so many minutes into the day. */
export const timeAt = (ms: number, minutes: number) => ms + (minutes - minutesAt(ms)) * 60_000
