// A player's stamina: running and swinging a weapon use it up, and it comes back while they do neither. The server
// keeps it; the page goes by the same numbers until it hears.

export const STAMINA_MAX = 100
/** How much running uses, and how much comes back, in a second: a run of twenty-five seconds, half a minute to be rested. */
const RUN_COST = 4
const REST_GAIN = 3
/** Run out of it, one runs again only with so much back: not a step at a time. */
const TIRED_UNTIL = 20

export type Stamina = { left: number; /** Run out, and not yet enough back to run. */ isTired: boolean }
export const rested = (): Stamina => ({ left: STAMINA_MAX, isTired: false })

export const canRun = (s: Stamina) => !s.isTired && s.left > 0

/** So much more, or less. */
export function addStamina(s: Stamina, n: number) {
  s.left = Math.max(0, Math.min(STAMINA_MAX, s.left + n))
  if (!s.left) s.isTired = true
  else if (s.left >= TIRED_UNTIL) s.isTired = false
}
/** `dt` seconds on, run or not; `rest`: how many times as fast it comes back. */
export const spend = (s: Stamina, isRunning: boolean, dt: number, rest = 1) => addStamina(s, (isRunning ? -RUN_COST : REST_GAIN * rest) * dt)
