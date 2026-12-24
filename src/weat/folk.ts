// The people who were in the cars (traffic.ts), once they are out of them: they run from whoever held them up, or turn
// on them, with what they have on them. Each is one of the world's own people (game.ts `Here`), struck, bitten and run
// over as a player is, and what they had lies where they fall. None are kept.

import { outOfCar, type CarInfo } from './cars'
import type { Here } from './game'
import { addTo, gunAt, countOf, newStack, weaponAt, PACK_SLOTS, type GearKind, type Pack } from './gear'
import type { Gun } from './guns'
import { HEIGHT, type Grid } from './grid'
import { isOpen } from './shot'
import { PLAYER_H, PLAYER_R, RUN_K, WALK_V, walk, type Walker } from './walk'
import { pick } from './zombies'

type Point = { x: number; y: number; z: number }
/** One of them. `from`: whom they are after, or run from (null: only the zombies). */
export type One = {
  p: Here
  mood: 'flees' | 'fights'
  from: string | null
  /** Thrown, this fast, and how soon that ends (1/s). */
  push: { x: number; z: number }
  fade: number
  /** The way they run, and when they think again. */
  way: number
  thinkAt: number
  strikeAt: number
  bornAt: number
  /** Gone, once they have lain for so long. */
  goneAt: number
  walker: Walker
}
type Host = {
  grid: () => Grid
  rnd: () => number
  players: () => Here[]
  /** Where players lie who have fallen. */
  lying: () => { x: number; z: number }[]
  zombies: () => Iterable<Point & { health: number }>
  cars: () => Iterable<CarInfo>
  /** Whether they are off their feet, or under a car. */
  isFloored: (p: Here) => boolean
  shoot: (p: Here, facing: number) => void
  swing: (p: Here, facing: number) => void
  reload: (p: Here) => void
  gone: (p: Here) => void
}

export const FOLK_MAX = 6
/** They are gone once no one is so near (m), and lie so long where they fell (s). */
const GONE_R = 42
const LIE_S = 45
/** They run somewhat slower than a player, those after someone a little less so. */
const FLEE_K = 0.8
const CHASE_K = 0.86
const THINK_EVERY_S = 0.4
/** They run from zombies so near; and strike at one that is in the way of whoever they are after (m). */
const MOB_R = 11
const MOB_NEAR = 2
/** They lose whoever is farther than this (m), or strike for no longer than this (s). */
const LOSE_R = 32
const FIGHT_S = 50
/** A gun is fired from so much of its range, and no farther than so (m); and so much slower than it can be. */
const GUN_K = 0.25
const GUN_FAR = 22
const GUN_EVERY = 2.2
const AIM_S = 0.7
const BLOW_FADE = 3.2
const SLIDE_FADE = 3.3
const ROUNDS = [6, 18] as const

/** What they have with them, and how often: to fight with, and besides. */
const ARMED = { calm: { none: 8, bat: 1, wrench: 1 }, plain: { none: 5, bat: 2, crowbar: 1.5, kitchenKnife: 1, pistol: 0.8 }, angry: { none: 1, bat: 3, crowbar: 2, machete: 1, pistol: 3, revolver: 1 } } as const
const POCKETS = { energyBar: 5, water: 5, chips: 4, soda: 4, bandage: 3, painkiller: 3, cap: 2, chocolate: 3, coldBrew: 2 } as const
export type FolkTemper = keyof typeof ARMED

export function packOf(temper: FolkTemper, now: number, rnd: () => number): Pack {
  const pack: Pack = Array<null>(PACK_SLOTS).fill(null)
  const arm = pick(ARMED[temper] as Record<string, number>, rnd) as GearKind | 'none'
  if (arm !== 'none') pack[0] = newStack(arm, now)
  const g = gunAt(pack, 0)
  if (g) (pack[0]!.loaded = g.holds), addTo(pack, newStack(g.ammo, now, ROUNDS[0] + Math.floor(rnd() * (ROUNDS[1] - ROUNDS[0]))), now)
  for (let n = Math.floor(rnd() * 3); n > 0; n--) addTo(pack, newStack(pick(POCKETS, rnd), now), now)
  return pack
}

export class Folk {
  all = new Map<string, One>()
  private time = 0

  constructor(private host: Host) {}

  add(p: Here, mood: One['mood'], from: string | null) {
    this.all.set(p.id, { p, mood, from, push: { x: 0, z: 0 }, fade: BLOW_FADE, way: p.facing, thinkAt: 0, strikeAt: this.time + AIM_S, bornAt: this.time, goneAt: Infinity, walker: { x: p.x, y: p.y, z: p.z, vy: 0, isGrounded: true, on: null } })
    // (The one farthest from everyone goes, if there are too many.)
    if (this.all.size > FOLK_MAX) this.drop([...this.all.values()].filter((o) => o.p !== p).sort((a, b) => this.farOf(b.p) - this.farOf(a.p))[0])
  }
  private farOf = (p: Point) => Math.min(...[...this.host.players(), ...this.host.lying()].map((q) => Math.hypot(q.x - p.x, q.z - p.z)))
  private drop(o: One) {
    this.all.delete(o.p.id)
    this.host.gone(o.p)
  }
  /** Struck by someone: they turn on them if they have it in them, or run; and are thrown so fast. */
  struck(id: string, by: string | null, push: { x: number; z: number }, isSliding = false) {
    const o = this.all.get(id)
    if (!o) return
    o.push = push
    o.fade = isSliding ? SLIDE_FADE : BLOW_FADE
    if (by) o.from = by
  }

  tick(dt: number) {
    this.time += dt
    for (const o of [...this.all.values()]) {
      const { p } = o
      if (p.isDown) {
        if (o.goneAt === Infinity) o.goneAt = this.time + LIE_S
        if (this.time >= o.goneAt) this.drop(o)
        continue
      }
      if (this.farOf(p) > GONE_R) {
        this.drop(o)
        continue
      }
      if (p.under !== null) continue
      Object.assign(o.walker, { x: p.x, z: p.z }, Math.abs(o.walker.y - p.y) > 0.6 ? { y: p.y, vy: 0 } : {})
      const { x, z } = p
      let run: { way: number; k: number } | null = null
      if (!this.host.isFloored(p)) run = o.mood === 'fights' ? this.fight(o) : this.flee(o)
      const grid = this.host.grid()
      const sin = run ? Math.sin(run.way) : 0
      const cos = run ? Math.cos(run.way) : 0
      walk(o.walker, sin, cos, false, !!run, dt, grid, [], { gravity: 1, speed: run ? RUN_K * run.k : 1 })
      if (o.push.x || o.push.z) {
        const v = Math.hypot(o.push.x, o.push.z)
        walk(o.walker, o.push.x / v, o.push.z / v, false, false, dt, grid, [], { gravity: 0, speed: v / WALK_V })
        const left = Math.exp(-dt * o.fade)
        o.push = v < 0.3 ? { x: 0, z: 0 } : { x: o.push.x * left, z: o.push.z * left }
      }
      if (!this.host.isFloored(p))
        for (const c of this.host.cars()) {
          const out = Math.abs(c.x - p.x) < 4 && Math.abs(c.z - p.z) < 4 && outOfCar(o.walker, PLAYER_R, PLAYER_H, c)
          if (!out) continue
          const far = Math.hypot(out.x, out.z)
          walk(o.walker, out.x / far, out.z / far, false, false, dt, grid, [], { gravity: 0, speed: far / dt / WALK_V })
        }
      const went = Math.hypot(o.walker.x - x, o.walker.z - z)
      if (run) p.facing = run.way
      Object.assign(p, { x: o.walker.x, y: o.walker.y, z: o.walker.z, fallFrom: o.walker.y, isMoving: !!run && went > 0.02, isRunning: !!run && went > 0.02 })
      p.isMoved = true
    }
  }

  /** After whoever they are after: with a gun from some way off, or up to them. */
  private fight(o: One): { way: number; k: number } | null {
    const { p } = o
    const target = this.host.players().find((q) => q.id === o.from && !q.isDown && !q.inside)
    if (!target || Math.hypot(target.x - p.x, target.z - p.z) > LOSE_R || this.time - o.bornAt > FIGHT_S) return (o.mood = 'flees'), null
    // (What is about to bite them comes first.)
    let at: Point = target
    let near = Math.min(MOB_NEAR, Math.hypot(target.x - p.x, target.z - p.z))
    for (const z of this.host.zombies()) {
      const far = Math.hypot(z.x - p.x, z.z - p.z)
      if (far < near && Math.abs(z.y - p.y) < 1.5) (near = far), (at = z)
    }
    const [dx, dz] = [at.x - p.x, at.z - p.z]
    const far = Math.hypot(dx, dz)
    const way = Math.atan2(dx, dz)
    const g: Gun | null = gunAt(p.pack, p.hand)
    if (g && p.pack[p.hand]!.loaded! + countOf(p.pack, g.ammo) > 0) {
      if (p.reload) return null
      const isSeen = far < Math.min(GUN_FAR, g.range * GUN_K) && isOpen(this.host.grid(), { x: p.x, y: p.y + 1.2, z: p.z }, { x: at.x, y: at.y + 1, z: at.z })
      if (!isSeen) return { way: this.wayRound(o, way), k: CHASE_K }
      if (Math.abs(p.facing - way) > 0.02) (p.facing = way), (p.isMoved = true)
      if (!p.pack[p.hand]!.loaded) this.host.reload(p)
      else if (this.time >= o.strikeAt) (o.strikeAt = this.time + Math.max(0.6, g.everyS * GUN_EVERY)), this.host.shoot(p, way)
      return null
    }
    // (An empty gun strikes like a fist.)
    const w = weaponAt(p.pack, p.hand)
    if (far > w.reach * 0.8) return { way: this.wayRound(o, way), k: CHASE_K }
    p.facing = way
    if (this.time >= o.strikeAt) (o.strikeAt = this.time + w.everyS + 0.25 + this.host.rnd() * 0.3), this.host.swing(p, way)
    return null
  }
  /** Away from whoever they fear and from what is after them, where there is room to run. */
  private flee(o: One) {
    const { p } = o
    if (this.time >= o.thinkAt) {
      o.thinkAt = this.time + THINK_EVERY_S
      let [x, z] = [Math.sin(o.way) * 0.25, Math.cos(o.way) * 0.25]
      const from = (q: Point, r: number, k: number) => {
        const [dx, dz] = [p.x - q.x, p.z - q.z]
        const far = Math.hypot(dx, dz) || 1
        if (far < r) (x += (dx / far) * k * (1 - far / r)), (z += (dz / far) * k * (1 - far / r))
      }
      for (const q of this.host.players()) if (q.id === o.from) from(q, GONE_R * 1.3, 1.6)
      for (const q of this.host.zombies()) from(q, MOB_R, 1.4)
      o.way = this.wayRound(o, Math.atan2(x, z))
    }
    return { way: o.way, k: FLEE_K }
  }
  /** As near that way as there is room to go. */
  private wayRound({ walker: { x, y, z } }: One, way: number) {
    const grid = this.host.grid()
    let best = { way, score: -Infinity }
    for (let i = 0; i < 13; i++) {
      const off = (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI) / 7
      const [sin, cos] = [Math.sin(way + off), Math.cos(way + off)]
      let far = 0
      let floor = y
      for (let r = 0.7; r <= 4.2; r += 0.7) {
        const [nx, nz] = [x + sin * r, z + cos * r]
        const at = grid.floorUnder(nx, nz, Math.min(HEIGHT, floor + 0.6))
        if (floor - at > 1.6 || grid.isBlocked(nx - PLAYER_R, at + 0.02, nz - PLAYER_R, nx + PLAYER_R, at + PLAYER_H, nz + PLAYER_R)) break
        floor = at
        far = r
      }
      const score = far / 4.2 - Math.abs(off) * 0.42
      if (score > best.score) best = { way: way + off, score }
      if (!i && far > 4) break
    }
    return best.way
  }
}
