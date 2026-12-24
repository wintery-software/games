// Where what moves over the land is drawn. The land is walked in the half steps of its cells, and drawn as it slopes
// (fine.ts): whoever is on it is drawn on that slope, up and down it evenly.

import { axleOf } from './cars'
import { slopeAt, type FineSquare } from './fine'
import { chunkOf, cornerOf, HEIGHT, isLand, type Grid } from './grid'
import { isCube, isTiledSlab, toneOf } from './kinds'
import type { Land } from './land'
import { hasModel } from './model'
import { deepAt, type Scar } from './scar'
import { PLAYER_R } from './walk'

type Place = { x: number; y: number; z: number }
/** What moves over the land, and how high it is drawn now (not told: not drawn yet). */
export type Stood = Place & { drawnY?: number }
/** A car, and how much higher or lower, and more or less at a slant, it is drawn. */
export type Driven = Place & { look: number; facing: number; tilt: number; lift?: { y: number; tilt: number } }

/** So many squares' slopes are kept. */
const KEPT = 96
/** The ground under someone is looked for so far up and down (m). */
const UP = 0.9
const DOWN = 1.6
/** No farther from it than this, they are on it (m): on the way from one half step to the next. */
const HELD_BY = 0.55
/** The same of the player's own, of whom it is known that they do not jump. */
const HELD_BY_SURELY = 1.1
/** So fast is one drawn up or down to it at the most (m/s), over an edge or a kerb. */
const RISE_V = 6
/** Farther than this they are there at once (m): brought there. */
const FAR = 3
const EASE_K = 9
/** A car's wheels are on the ground no farther from it than this (m). */
const WHEELS_BY = 0.85
const CAR_K = 30

export class Footing {
  private kept = new Map<number, FineSquare>()
  constructor(
    private grid: Grid,
    private land: Pick<Land, 'fineOf'>,
    private scarOf: (c: number) => Scar | null,
  ) {}

  private slopesOf(c: number) {
    const was = this.kept.get(c)
    if (was !== undefined) return was
    const fine = this.land.fineOf(c)
    // (Its part of the land may not be here yet.)
    if (!fine) return null
    // (Of all that is in a square only how it slopes.)
    const slopes = { high: fine.high, over: fine.over, tops: new Map(), pieces: [], boxes: [], slopes: [] }
    if (this.kept.size >= KEPT) this.kept.delete(this.kept.keys().next().value!)
    this.kept.set(c, slopes)
    return slopes
  }
  /** The top of the ground's cells nearest to a height; null: none near. */
  private topNear(i: number, y: number, k: number) {
    if (!isLand(i, k)) return null
    let top: number | null = null
    let above = this.grid.get(i, Math.min(HEIGHT - 1, Math.ceil(y + UP)), k)
    for (let up = Math.min(HEIGHT - 1, Math.ceil(y + UP)) - 1; up >= Math.max(0, Math.floor(y - DOWN) - 1); up--) {
      const cell = this.grid.get(i, up, k)
      const isTop = !!toneOf(cell) && (isCube(cell) || isTiledSlab(cell)) && (!above || hasModel(above))
      above = cell
      if (!isTop) continue
      const here = up + (isTiledSlab(cell) ? 0.5 : 1)
      if (here <= y + UP && here >= y - DOWN && (top === null || Math.abs(here - y) < Math.abs(top - y))) top = here
    }
    return top
  }
  /** The ground nearest to a height: where the cells have it (`top`), and where it is drawn (`at`); null: none near. */
  under(x: number, y: number, z: number): { top: number; at: number } | null {
    const [i, k] = [Math.floor(x), Math.floor(z)]
    const top = this.topNear(i, y, k)
    if (top === null) return null
    const c = chunkOf(i, k)
    const [x0, z0] = cornerOf(c)
    const scar = this.scarOf(c)
    const deep = scar ? deepAt(scar, x - x0, z - z0) : 0
    const fine = this.slopesOf(c)
    // (Where an explosion has taken it down, its cells are lower by half steps, and what is drawn by as much as it is.)
    const was = deep ? (slopeAt(fine, x - x0, z - z0, Math.round((top + deep) * 2) / 2) ?? top + deep) : (slopeAt(fine, x - x0, z - z0, top) ?? top)
    return { top, at: was - deep }
  }
  /** How high what lies still at a place is drawn. */
  lying(x: number, y: number, z: number) {
    const on = this.under(x, y, z)
    return on ? y + on.at - on.top : y
  }

  /** How high someone is drawn, moved on by `dt`: on the ground while they are on it. `isUp`: they jump, or stand on what is not ground; not told: as it looks. */
  stand(p: Stood, dt: number, isUp?: boolean) {
    const on = this.under(p.x, p.y, p.z)
    const isOnThing = !!on && Math.abs(this.grid.solidUnder(p.x - 0.2, p.z - 0.2, p.x + 0.2, p.z + 0.2, p.y + 0.05) - p.y) < 0.06
    const isHeld = !!on && !isUp && !isOnThing && (Math.abs(p.y - on.at) < (isUp === false ? HELD_BY_SURELY : HELD_BY) || this.isStepping(p, on.at))
    const lift = on ? on.at - on.top : 0
    const was = p.drawnY
    if (was === undefined || Math.abs(was - p.y) > FAR) p.drawnY = isHeld ? on.at : p.y + lift
    else if (isHeld) p.drawnY = was + Math.max(-RISE_V * dt, Math.min(RISE_V * dt, on.at - was))
    else p.drawnY = p.y + this.eased(p, lift, dt)
    this.lifts.set(p, p.drawnY - p.y)
    return p.drawnY
  }
  /** Whether they are up on the next step of a steep slope already, with their middle not over it yet. */
  private isStepping(p: Stood, at: number) {
    if (p.y < at) return false
    for (const dx of [-PLAYER_R, PLAYER_R])
      for (const dz of [-PLAYER_R, PLAYER_R]) {
        const top = this.topNear(Math.floor(p.x + dx), p.y, Math.floor(p.z + dz))
        if (top !== null && p.y <= top + 0.06) return true
      }
    return false
  }
  /** How much higher than they are those in the air, or on something, are drawn: as much as they were on the ground, and less and less. */
  private lifts = new WeakMap<Stood, number>()
  private eased(p: Stood, to: number, dt: number) {
    const lift = this.lifts.get(p) ?? to
    return lift + (to - lift) * (1 - Math.exp(-dt * EASE_K))
  }

  /** How a car is drawn, moved on by `dt`: its wheels on the ground, before and behind. */
  drive(c: Driven, dt: number) {
    const axle = axleOf(c.look)
    const [sin, cos] = [Math.sin(c.facing) * axle, Math.cos(c.facing) * axle]
    const nose = Math.sin(c.tilt) * axle
    const front = this.under(c.x + sin, c.y - nose, c.z + cos)
    const back = this.under(c.x - sin, c.y + nose, c.z - cos)
    const isOn = !!front && !!back && Math.abs(front.at - c.y + nose) < WHEELS_BY && Math.abs(back.at - c.y - nose) < WHEELS_BY
    const to = isOn ? { y: (front.at + back.at) / 2 - c.y, tilt: Math.atan2(back.at - front.at, axle * 2) - c.tilt } : { y: 0, tilt: 0 }
    const k = c.lift ? 1 - Math.exp(-dt * (isOn ? CAR_K : EASE_K)) : 1
    const was = c.lift ?? to
    c.lift = { y: was.y + (to.y - was.y) * k, tilt: was.tilt + (to.tilt - was.tilt) * k }
    return { x: c.x, y: c.y + c.lift.y, z: c.z, facing: c.facing, tilt: c.tilt + c.lift.tilt }
  }
}
