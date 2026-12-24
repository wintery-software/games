// What a gun's recoil does to whoever fires it, and to the picture: each shot throws both by as much as that gun's own
// recoil is (`recoil`, guns.json), a single shot as much as one of many.

import type { Gun } from './guns'
import { numbers } from './numbers'

/**
 * How hard one is thrown goes by the root of the energy, as the speed a gun comes back at does. `shake`: how far a recoil
 * of one joule throws the picture (a share of its height); `lastsS`: after so long a twentieth of that is left;
 * `climb`: how hard it throws the gun and the arms (1: a rifle's; motion.ts).
 */
export const RECOIL = numbers('recoil', { shake: [0, 0.02], lastsS: [0.05, 2], climb: [0, 2] })

type Kicks = Pick<Gun, 'recoil'>
export const shakeOf = (g: Kicks) => RECOIL.shake * Math.sqrt(g.recoil)
export const climbOf = (g: Kicks) => RECOIL.climb * Math.sqrt(g.recoil)

/** It swings so often in a second. */
const TURNS = 2 * Math.PI * 7
/** What is left of it after `lastsS`, as a power of e. */
const LEFT = Math.log(20)
const fades = () => LEFT / RECOIL.lastsS
/** The speed that carries it from rest just as far as 1. */
const pushFor = (fade: number) => Math.hypot(fade, TURNS) * Math.exp((fade / TURNS) * Math.atan2(TURNS, fade))

/** How far the picture is thrown so long after one shot that throws it as far as 1. */
export const thrownAfter = (s: number) => (pushFor(fades()) / TURNS) * Math.exp(-fades() * s) * Math.sin(TURNS * s)

/** One way the picture is thrown: a spring that swings and comes to rest; each shot adds to the speed it has, never to where it is. */
class Swing {
  at = 0
  private v = 0
  push(by: number) {
    this.v += by * pushFor(fades())
  }
  step(dt: number) {
    if (!this.at && !this.v) return
    // (Exact, however long the frame.)
    const a = fades()
    const [e, s, c] = [Math.exp(-a * dt), Math.sin(TURNS * dt) / TURNS, Math.cos(TURNS * dt)]
    const pull = this.v + a * this.at
    const at = e * (this.at * c + pull * s)
    this.v = e * (pull * c - this.at * TURNS * TURNS * s) - a * at
    this.at = at
    if (Math.abs(at) < 1e-6 && Math.abs(this.v) < 1e-5) this.at = this.v = 0
  }
  stop() {
    this.at = this.v = 0
  }
}

/** No two shots throw it quite the same way: so far to either side of straight back (rad). */
const ASIDE = 0.5
/** How far the picture is thrown now, to the right and up (shares of its height). */
export class Thrown {
  private x = new Swing()
  private y = new Swing()
  get right() {
    return this.x.at
  }
  get up() {
    return this.y.at
  }
  /** By a shot fired that way on the picture (to the right and up): back from it, as far as `by`. */
  kick(right: number, up: number, by: number, rnd: () => number = Math.random) {
    const way = Math.atan2(-up, -right) + (rnd() - rnd()) * ASIDE
    this.x.push(Math.cos(way) * by)
    this.y.push(Math.sin(way) * by)
  }
  step(dt: number) {
    this.x.step(dt)
    this.y.step(dt)
  }
  stop() {
    this.x.stop()
    this.y.stop()
  }
}
