// A player's stamina: running uses it up, swinging a weapon and walking too, and it comes back while they stand. What
// is spent wears down how much there can be (`most`), which only rest gives back, little by little: sleep, or, far slower, a seat. The server keeps it; the page goes
// by the same numbers until it hears. How much there can be of it, rested, grows with one's level (`full`); a trip does
// not grow with it: what is spent wears all of it down in the same time, however much that is.

import { numbers } from './numbers'

/** All there can be of it at the first level; the numbers below are for one who has so much. */
export const STAMINA_MAX = 100
/**
 * What running and walking use of who carries nothing (stats.ts `stepEffort`), and what comes back to who stands, in a second. Someone out for loot runs three quarters
 * of the time and fights every minute (as in the saves of real play): half an hour of it wears `most` all the way down.
 * `wear` and `wearMost`: the share of what is spent that `most` loses, of a fresh one, and of one worn all the way.
 * `mostMin`: the least `most` is ever worn down to, of `STAMINA_MAX`: tired out, one still walks, strikes, and runs a few steps.
 * Run out of it, one runs again only with `tiredUntil` back, or with `tiredShare` of `most`: not a step at a time.
 * `breathS`: after a swing none comes back for so long (s): even a knife tires in the end.
 */
export const STAMINA = numbers(
  'stamina',
  { run: [0, 20], walk: [0, 10], rest: [0.05, 50], wear: [0, 1], wearMost: [0, 1], mostMin: [5, 100], tiredUntil: [1, 100], tiredShare: [0.05, 1], breathS: [0, 20] },
)
/** Which numbers these are: one worn under others, before they were made what they are, begins rested. */
const NUMBERS = 2

export type Stamina = { left: number; /** As much as there can be for now. */ most: number; /** And rested. */ full: number; /** Run out, and not yet enough back to run. */ isTired: boolean; /** So long before it comes back (s). */ waitS?: number; /** `NUMBERS`, as it was kept. */ numbers?: number }
export type Gait = 'stand' | 'walk' | 'run'
export const rested = (full = STAMINA_MAX): Stamina => ({ left: full, most: full, full, isTired: false, numbers: NUMBERS })
/** As it was kept. */
export const resumed = (kept?: Omit<Stamina, 'full'> & Partial<Stamina>): Stamina => (kept?.numbers === NUMBERS ? { ...kept, full: kept.full ?? STAMINA_MAX } : rested())
/** There can be so much of it from now on, rested: as much of it is left, and is worn, as before, as a share. Whether that is any other than it was. */
export function growTo(s: Stamina, full: number) {
  if (s.full === full) return false
  const k = full / s.full
  Object.assign(s, { left: s.left * k, most: s.most * k, full })
  return true
}
/** The least it is ever worn down to. */
export const mostMinOf = ({ full }: Pick<Stamina, 'full'>) => (STAMINA.mostMin * full) / STAMINA_MAX

export const canRun = (s: Stamina) => !s.isTired && s.left > 0

/** So much more, as far as it goes. */
export function addStamina(s: Stamina, n: number) {
  s.left = Math.min(s.most, s.left + n)
  if (s.left >= Math.min(STAMINA.tiredUntil, s.most * STAMINA.tiredShare)) s.isTired = false
}
/** A sleep: so long before anything comes back (s); and how long it is in all for one worn all the way. Sat down, what there can be comes back too, only `sitTimes` slower than asleep. */
export const SLEEP = numbers('sleep', { dozeS: [0, 10], sleepS: [11, 600], sitTimes: [1, 100] })
export const isRested = (s: Stamina) => s.most >= s.full && s.left >= s.full
/** `dt` seconds more of a sleep that has gone on for `sleptS`. */
export function sleepOn(s: Stamina, sleptS: number, dt: number) {
  const k = Math.max(0, Math.min(dt, sleptS + dt - SLEEP.dozeS)) / (SLEEP.sleepS - SLEEP.dozeS)
  s.most = Math.min(s.full, s.most + k * (s.full - mostMinOf(s)))
  delete s.waitS
  addStamina(s, k * s.full)
}
/** `dt` seconds more on a seat. */
export function sitOn(s: Stamina, dt: number) {
  s.most = Math.min(s.full, s.most + (dt * (s.full - mostMinOf(s))) / (SLEEP.sleepS - SLEEP.dozeS) / SLEEP.sitTimes)
}
/** So much less, as far as there is any; it wears. */
function take(s: Stamina, n: number) {
  const spent = Math.min(s.left, n)
  const worn = 1 - s.most / s.full
  s.most = Math.max(mostMinOf(s), s.most - ((spent * s.full) / STAMINA_MAX) * (STAMINA.wear + (STAMINA.wearMost - STAMINA.wear) * worn))
  s.left = Math.min(s.most, s.left - spent)
  if (!s.left) s.isTired = true
}
/** So much spent on something that goes on: pedals trodden. */
export const exert = take
/** So much spent at once, on a swing. */
export function strain(s: Stamina, n: number) {
  take(s, n)
  s.waitS = STAMINA.breathS
}
/** `dt` seconds on, at a gait; `rest`: how many times as fast it comes back; `effort`: how many times as much a step takes. */
export function spend(s: Stamina, gait: Gait, dt: number, rest = 1, effort = 1) {
  if (gait !== 'stand') return take(s, (gait === 'run' ? STAMINA.run : STAMINA.walk) * dt * effort)
  if (s.waitS && (s.waitS -= dt) > 0) return
  delete s.waitS
  addStamina(s, STAMINA.rest * rest * dt)
}
