// A player's stamina: running uses it up, swinging a weapon and walking too, and it comes back while they stand. What
// is spent wears down how much there can be (`most`), which only a bed gives back. The server keeps it; the page goes
// by the same numbers until it hears.

export const STAMINA_MAX = 100
/** The least `most` is ever worn down to: tired out, one still walks, strikes, and runs a few steps. */
export const MOST_MIN = 15
/** What running and walking use, and what comes back to who stands, in a second. */
const RUN_COST = 1.2
const WALK_COST = 0.05
const REST_GAIN = 2
/** The share of what is spent that `most` loses: of a fresh one, and of one worn all the way. */
const WEAR = [0.1, 0.36] as const
/** Run out of it, one runs again only with so much back, or with this share of `most`: not a step at a time. */
const TIRED_UNTIL = 20
const TIRED_SHARE = 0.6

/** After a swing none comes back for so long (s): even a knife tires in the end. */
const BREATH_S = 1.2

export type Stamina = { left: number; /** As much as there can be for now. */ most: number; /** Run out, and not yet enough back to run. */ isTired: boolean; /** So long before it comes back (s). */ waitS?: number }
export type Gait = 'stand' | 'walk' | 'run'
export const rested = (): Stamina => ({ left: STAMINA_MAX, most: STAMINA_MAX, isTired: false })

export const canRun = (s: Stamina) => !s.isTired && s.left > 0

/** So much more, as far as it goes. */
export function addStamina(s: Stamina, n: number) {
  s.left = Math.min(s.most, s.left + n)
  if (s.left >= Math.min(TIRED_UNTIL, s.most * TIRED_SHARE)) s.isTired = false
}
/** So much less, as far as there is any; it wears. */
function take(s: Stamina, n: number) {
  const spent = Math.min(s.left, n)
  const worn = 1 - s.most / STAMINA_MAX
  s.most = Math.max(MOST_MIN, s.most - spent * (WEAR[0] + (WEAR[1] - WEAR[0]) * worn))
  s.left = Math.min(s.most, s.left - spent)
  if (!s.left) s.isTired = true
}
/** So much spent at once, on a swing. */
export function strain(s: Stamina, n: number) {
  take(s, n)
  s.waitS = BREATH_S
}
/** `dt` seconds on, at a gait; `rest`: how many times as fast it comes back. */
export function spend(s: Stamina, gait: Gait, dt: number, rest = 1) {
  if (gait !== 'stand') return take(s, (gait === 'run' ? RUN_COST : WALK_COST) * dt)
  if (s.waitS && (s.waitS -= dt) > 0) return
  delete s.waitS
  addStamina(s, REST_GAIN * rest * dt)
}
