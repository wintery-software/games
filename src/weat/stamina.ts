// A player's stamina: running and swinging a weapon use it up, and it comes back while they do neither. The server
// keeps it; the page goes by the same numbers until it hears.

export const STAMINA_MAX = 100
/** How much running uses, and how much comes back, in a second: a run of twenty-five seconds, half a minute to be rested. */
const RUN_COST = 4
const REST_GAIN = 3
/** Run out of it, one runs again only with so much back: not a step at a time. */
const TIRED_UNTIL = 20

/** After a swing none comes back for so long (s): even a knife tires in the end. */
const BREATH_S = 1.2

export type Stamina = { left: number; /** Run out, and not yet enough back to run. */ isTired: boolean; /** So long before it comes back (s). */ waitS?: number }
export const rested = (): Stamina => ({ left: STAMINA_MAX, isTired: false })

export const canRun = (s: Stamina) => !s.isTired && s.left > 0

/** So much more, or less. */
export function addStamina(s: Stamina, n: number) {
  s.left = Math.max(0, Math.min(STAMINA_MAX, s.left + n))
  if (!s.left) s.isTired = true
  else if (s.left >= TIRED_UNTIL) s.isTired = false
}
/** So much spent at once, on a swing. */
export function strain(s: Stamina, n: number) {
  addStamina(s, -n)
  s.waitS = BREATH_S
}
/** `dt` seconds on, run or not; `rest`: how many times as fast it comes back. */
export function spend(s: Stamina, isRunning: boolean, dt: number, rest = 1) {
  if (isRunning) return addStamina(s, -RUN_COST * dt)
  if (s.waitS && (s.waitS -= dt) > 0) return
  delete s.waitS
  addStamina(s, REST_GAIN * rest * dt)
}
