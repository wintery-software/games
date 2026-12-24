import type { Driver } from './carHarm'
import { numbers } from './numbers'

/** What slows a car lights its brake lamps from so much on (m/s²), and they stay lit until it is less than the second. Let roll, a car slows less than the first (`DRIVE.roll` in driving.ts, `COAST` in traffic.ts); let go of, the player's less than the second. */
export const BRAKE_LAMPS = numbers('brakeLamps', { on: 3, off: 2 }, { on: [0.5, 30], off: [0, 30] })
/** How soon what is felt of its slowing follows it (1/s): the server tells of a car's speed only in steps, ten a second. */
const FEEL_K = 12
/** So slow (m/s) it stands. */
const STAND_V = 0.3

/** A car's brake lamps, by how it slows: all that is known of it is its speed. */
export class BrakeLamps {
  isLit = false
  private was: number | null = null
  private half = 0
  /** How fast it slows, evened out (m/s²). */
  private slowing = 0
  /** On by `dt`, now going so fast, with `driver` at its wheel. */
  turn(v: number, driver: Driver | undefined, dt: number) {
    if (driver === 'dead' || driver === 'out') return void (Object.assign(this, { isLit: false, was: null, half: 0, slowing: 0 }))
    if (dt <= 0) return
    const now = Math.abs(v)
    const k = 1 - Math.exp(-dt * FEEL_K)
    this.half += (((this.was ?? now) - now) / dt - this.half) * k
    this.slowing += (this.half - this.slowing) * k
    this.was = now
    if (this.slowing > BRAKE_LAMPS.on) this.isLit = true
    // (Standing, it is held by what stopped it; the city's own drivers always keep a foot on it.)
    else if (now < STAND_V) this.isLit ||= !!driver && driver !== 'player'
    else if (this.slowing < Math.min(BRAKE_LAMPS.on, BRAKE_LAMPS.off)) this.isLit = false
  }
}
