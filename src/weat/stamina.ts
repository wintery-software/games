// A player's stamina: running uses it up, and it comes back while they do not run.

export const STAMINA_MAX = 100
/** How much running uses, and how much comes back, in a second: five seconds' run, seven to be rested. */
const RUN_COST = 20
const REST_GAIN = 15
/** Run out of it, one runs again only with so much back: not a step at a time. */
const TIRED_UNTIL = 25

export type Stamina = { left: number; /** Run out, and not yet enough back to run. */ isTired: boolean }
export const rested = (): Stamina => ({ left: STAMINA_MAX, isTired: false })

export const canRun = (s: Stamina) => !s.isTired && s.left > 0

/** `dt` seconds on, run or not. */
export function spend(s: Stamina, isRunning: boolean, dt: number) {
  s.left = Math.max(0, Math.min(STAMINA_MAX, s.left + (isRunning ? -RUN_COST : REST_GAIN) * dt))
  if (!s.left) s.isTired = true
  else if (s.left >= TIRED_UNTIL) s.isTired = false
}
