// A door in a room that swings either way on its hinges (rooms.ts, `swings`): whoever walks against it pushes it open
// before them, it stays open while they are in it, and shuts by itself behind them. How far it is open comes of who
// stands where, so every page and the server have it alike with nothing told of it.

import { originOf, type RoomPlan, type Swing } from './rooms'

type At = { x: number; z: number }

const { abs, atan2, max, min, sign } = Math

/** A leaf wide open is turned so far (rad). */
export const SWING_RAD = 1.5
/** So far before the middle of who walks are their hands (m); and so far beyond it they are clear of the leaves. */
const HANDS = 0.5
const CLEAR = 1.15
/** One who passes nearer a hinge than that is taken to push there (m). */
const ARM_LEAST = 0.3
/** The most a leaf is pushed in a second; and how it goes back: so fast at the least, and faster the wider it is (of all its way). */
const PUSHED = 7
const SHUTS = { least: 0.22, more: 1.15 }
/** Nearly shut, it may be pushed the other way. */
const NEARLY = 0.1

/** One of them, its two leaves together. */
export class SwingDoor {
  /** How far it is open, 0 to 1: more than 0 to the south or the east, less to the north or the west. */
  at = 0

  constructor(readonly swing: Swing) {}

  /** On by `dt`, with these about it (from the room's corner); what is heard of it. */
  step(dt: number, people: Iterable<At>): 'opens' | 'shuts' | null {
    const { x, z, w, d } = this.swing
    const half = max(w, d) / 2
    /** How far each is past it, to the south or the east, and beside its middle. */
    const near = [...people]
      .map((p) => (w > d ? { past: p.z - z - d / 2, beside: abs(p.x - x - half) } : { past: p.x - x - w / 2, beside: abs(p.z - z - half) }))
      .filter((p) => p.beside < half && abs(p.past) < CLEAR)
    const was = this.at
    const first = near.filter((p) => p.past * was <= 0 || abs(was) > NEARLY).sort((a, b) => abs(a.past) - abs(b.past))[0] ?? near[0]
    const way = abs(was) > NEARLY || !first ? sign(was) || 1 : -sign(first.past) || 1
    const pushed = max(0, ...near.map((p) => (p.past * way + HANDS <= 0 ? 0 : min(1, atan2(p.past * way + HANDS, max(ARM_LEAST, half - p.beside)) / SWING_RAD))))
    const k = was * way
    const next = pushed > k ? min(pushed, k + PUSHED * dt) : max(pushed, 0, k - (SHUTS.least + SHUTS.more * k) * dt)
    this.at = next * way
    return was === 0 && next > 0 ? 'opens' : was !== 0 && next === 0 ? 'shuts' : null
  }
}

/** All of a room's. */
export class SwingDoors {
  readonly doors: SwingDoor[]
  private corner: At

  constructor(plan: RoomPlan, slot: number) {
    this.doors = (plan.swings ?? []).map((s) => new SwingDoor(s))
    this.corner = originOf(slot)
  }
  /** On by `dt`, with these in the room (in the world); told what is heard of each. */
  step(dt: number, people: Iterable<At>, heard?: (what: 'opens' | 'shuts', at: At, swing: Swing) => void) {
    if (!this.doors.length) return
    const { x, z } = this.corner
    const there = [...people].map((p) => ({ x: p.x - x, z: p.z - z }))
    for (const door of this.doors) {
      const what = door.step(dt, there)
      const s = door.swing
      if (what) heard?.(what, { x: x + s.x + s.w / 2, z: z + s.z + s.d / 2 }, s)
    }
  }
  /** How far each is open, 0 to 1, by its id. */
  get open(): ReadonlyMap<string, number> {
    return new Map(this.doors.map((d) => [d.swing.id, abs(d.at)]))
  }
}
