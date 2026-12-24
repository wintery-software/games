// The robots: where they come from, whom they see and hear, how they get to them and strike, and what a blow does to
// them. The world (game.ts) moves them on and tells the pages; none are kept.

import { STRIKES } from './affixes'
import { ofCar, sizeOf } from './cars'
import { isByCordon } from './cordon'
import { GUARD } from './cordonGuns'
import { biteOf, effectOf, isBiteDue, type EffectKind } from './effectKinds'
import type { GearKind, Weapon } from './gear'
import { asideOf, type Gun, leftAt, leftOnPlayers, PIERCE, pierced } from './guns'
import { BLAST, blastAt, varied } from './harm'
import { HEIGHT, isLand, type Grid } from './grid'
import type { Cause, Means, News, RobotInfoNow } from './net'
import { numbers } from './numbers'
import { isOpen, MUZZLE_H, wayOfShot } from './shot'
import type { Sight } from './sight'
import { floorAt, PLAYER_H } from './walk'
import { nextKind, robotOf, ROBOT_KINDS, type RobotKind, SENTRY_MUZZLE, woundsBy } from './robots'
import { isSteady, zoneAt, type ZoneId, zoneOf } from './zones'

type Point = { x: number; y: number; z: number }
/** Someone they may go for. `livedS`: how long they have lived; `isSpared`: just come, and let be. */
export type Prey = Point & { id: string; isMoving: boolean; isRunning: boolean; livedS: number; isSpared: boolean; /** No player: none come for them. */ isFolk?: boolean; /** The car they are in: that is what is struck. */ car?: { x: number; z: number; facing: number; look: number } }
/** The place one holds (cordonArmy.ts), and the way it looks from there. `isFixed`: it stands on that for good. */
export type Post = { x: number; z: number; facing: number; isFixed: boolean }
export type Robot = Point & {
  id: number
  kind: RobotKind
  level: number
  /** The zone it came up in, or whose building it is in; null: none it counts for. */
  zone: ZoneId | null
  facing: number
  health: number
  /** Whom it is after, since when it last knew of them, and when it next looks about. */
  prey: string | null
  knownAt: number
  lookAt: number
  goal: { x: number; z: number } | null
  restS: number
  /** Thrown back, this fast; and for so long it does nothing. */
  push: { x: number; z: number }
  stunS: number
  /** How soon it comes to a stop, thrown (1/s). */
  fade: number
  /** Knocked off its feet: for so long yet (s); and the car it is dragged under. */
  downS: number
  under: number | null
  /** Its blow under way: when it lands, on whom, and what it is; and when it may strike again. */
  blow: { at: number; what: 'strike' | 'spray' | 'burst' | 'call'; to: string } | null
  /** It holds this place, and leaves it for no one. */
  post?: Post
  /** Of one with a gun: at whom it fires now, how many shots yet, and when the next is. */
  fires?: { to: string; left: number; at: number }
  readyAt: number
  callAt: number
  /** Its siren is on: from its first call on, until it is after no one. */
  isCalling: boolean
  stuckS: number
  isMoved: boolean
  /** Bleeding, for so long yet (s), felt next in so long, from whose weapon, and what more that brings in. */
  bleeds?: { s: number; nextS: number; by: string; moreXp?: number }
}
/** What a blow or a shot may strike: a robot, or a player (`id`); and how tall it is. */
type Body = { at: Point; h: number } & ({ robot: Robot } | { robot: null; id: string })
/** What it owes to where it comes from. */
export type From = Pick<Robot, 'level' | 'zone'>
type Host = {
  grid: () => Grid
  roads: readonly [x: number, z: number][]
  rnd: () => number
  /** The level of one that comes up in a zone, by lot. */
  levelIn: (zone: ZoneId) => number
  prey: () => Prey[]
  /** Where players lie who have fallen: no one's prey, but they see it. */
  lying: () => { x: number; z: number }[]
  /** The places far off that players look at along a gun, and how long each has lived. */
  eyes: () => { x: number; z: number; livedS: number }[]
  /** The other players someone's weapon may strike; and one of them struck by it, and thrown so far (m); `is`: with a critical blow. */
  foes: (by: string) => (Point & { id: string })[]
  /** The weapon someone has in hand; none: they strike with their fists. */
  weaponOf: (id: string) => GearKind | undefined
  strike: (id: string, by: string, damage: number, push: { x: number; z: number }, is?: 'critical') => void
  /** The first car a shot from there comes to, going (x, z) and up by `rise` for each metre: how far, and what it does to it. */
  car: (from: Point, x: number, z: number, rise: number, range: number) => { far: number; hit: (damage: number, by: string | null, pierce: number) => void } | null
  /** Struck from there; whether it got to them (the windows of a car keep it off). */
  hurt: (id: string, damage: number, cause: Cause, from: { x: number; z: number }) => boolean
  give: (id: string, effect: EffectKind, s: number) => void
  tell: (news: News) => void
  /** One is dead: by whom (null: no one's doing); it brings in so much more (a share). */
  slain: (z: Robot, by: string | null, moreXp: number) => void
  /** One burst there, so far round. */
  burst: (x: number, y: number, z: number, r: number) => void
}

const R = 0.24
/** They come up out of sight, so far from everyone, and are let go once so far from all (m). */
const COME_R = [46, 72] as const
const GO_R = 100
/** So many round one in their first minute, and once they have lived so long (s); so many times as many by night; and the most there are. */
const ROUND = numbers('round', { first: [0, 60], full: [0, 60], fullS: [1, 7200], night: [0, 5] })
export const ROBOTS_MAX = 120
/** Those within so far of someone are round them (m). One more comes so often (s). */
const ROUND_R = 78
const COME_EVERY_S = 1.4
/** Round a place far off that someone looks at there are as many; a new one, so far from where they looked before (m), has them at once, no farther from its middle than that, and any after come up out of the picture, so far from its middle, and so often (s). */
const EYE_NEW_R = 60
const EYE_AT_ONCE_R = 45
const EYE_COME_R = [38, 72] as const
const EYE_EVERY_S = 0.4
/** How far they see (m), by day and by night, in front of them; and hear: someone who walks, who runs, and a blow. */
const SEE_R = [20, 13] as const
const SEE_COS = -0.2
const HEAR_WALK_R = 4.5
const HEAR_RUN_R = 13
const HEAR_BLOW_R = 9
/** How often one looks about (s), and how long it keeps after someone it has lost. */
const LOOK_EVERY_S = 0.4
const KEEP_S = 9
/** From raising its arms to the blow (s): time to step back; and how much farther than its reach one is still struck. */
const WINDUP_S = { strike: 0.45, spray: 0.7, burst: 0.9, call: 0.8 }
const LATE_REACH = 0.35
const SPRAY_V = 11
/** It sprays from so high (m). */
const NOZZLE_Y = 1
const SPRAY_R = 0.95
const CALL_EVERY_S = 14
/** One climbs so high (m), a crawler less, and drops so far. */
const CLIMB = 1.01
const CRAWL_CLIMB = 0.51
const DROP = 3
const CLIMB_S = 0.4
const FALL_V = 7
/** Struck from behind, unaware, it takes so many times the harm. */
/** (`sweep`: a swing through several does each after the first so many times what it did the one before; the one it is meant for, ahead, comes first: one to the side counts as `ASIDE_FAR` farther, m for each radian.) */
export const BLOWS = numbers('blows', { sneak: [1, 20], sweep: [0, 1] })
export const sweepAt = (i: number) => BLOWS.sweep ** i
const ASIDE_FAR = 0.6
const PUSH_FADE = 7
/** Knocked off its feet, it slides on so much farther; and is so much longer down than a man. */
const SLIDE_FADE = 3.3
const DOWN_TIMES = 1.35
/** How fast an explosion throws one at its middle (m/s). */
const BLAST_V = 11
/** A wound is felt so often (s). */
const BLEED_EVERY_S = 1
const APART = 0.55
/** From one shot of the wall's guns to the next (s). */
const SHOT_EVERY_S = 0.13
/** Those that hold the wall look at whoever is so near them (m), and turn once they are so far off that way (rad); one thrown off its place goes back to it. */
const GUARD_SEE_R = 42
const GUARD_TURN = 0.12
const OFF_POST = 0.3
/** So high on someone it aims (m). */
const CHEST_Y = 1.05
/** Razor wire stops none of them: it does to them what it does to a man. */
const WIRE = effectOf('wire')
/** Farther than this from all, out of sight, it comes on so fast (m/s), so that no one waits a minute for the first. */
const UNSEEN_R = 27
const UNSEEN_V = 2

// ── The way to someone ──

/** So far round someone the ways to them are known (cells each way), and found anew so often (s). */
const FIELD_R = 26
const FIELD_W = FIELD_R * 2 + 1
const FIELD_EVERY_S = 0.6
/** From each cell round someone, how far it is to them on foot, and the floor there. */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
class Field {
  at = -Infinity
  private far = new Float32Array(FIELD_W * FIELD_W)
  private floor = new Float32Array(FIELD_W * FIELD_W)
  /** The sides of each cell that something thin lies across, a fence, a bit each (SIDES): for whoever climbs, and for one that crawls. */
  private shut = new Uint8Array(FIELD_W * FIELD_W)
  private x0 = 0
  private z0 = 0

  find(grid: Grid, p: Point, at: number) {
    this.at = at
    this.x0 = Math.floor(p.x) - FIELD_R
    this.z0 = Math.floor(p.z) - FIELD_R
    this.far.fill(Infinity)
    this.shut.fill(0)
    const start = FIELD_R * FIELD_W + FIELD_R
    this.far[start] = 0
    this.floor[start] = p.y
    let ring = [start]
    // (Straight steps cost 1; the slant is made up as it is walked, from the middle of one cell to another.)
    for (let far = 1; ring.length; far++) {
      const next: number[] = []
      for (const i of ring) {
        const [cx, cz] = [Math.floor(i / FIELD_W), i % FIELD_W]
        for (const [side, [dx, dz]] of SIDES.entries()) {
          const [nx, nz] = [cx + dx, cz + dz]
          if (nx < 0 || nz < 0 || nx >= FIELD_W || nz >= FIELD_W) continue
          const j = nx * FIELD_W + nz
          const [x, z] = [this.x0 + nx, this.z0 + nz]
          if (!grid.isOpen(x, z)) continue
          // (Looked at from either side: which way is the shorter is not known yet.)
          const top = Math.max(this.floor[i], this.far[j] < Infinity ? this.floor[j] : 0)
          const isAcross = (over: number) => grid.isCrossed(x + 0.5 - Math.max(0, dx) - R, top + over, z + 0.5 - Math.max(0, dz) - R, x + 0.5 - Math.min(0, dx) + R, top + 1.6, z + 0.5 - Math.min(0, dz) + R)
          if (isAcross(CRAWL_CLIMB)) this.shut[i] |= 16 << side
          if (this.shut[i] & (16 << side) && isAcross(CLIMB)) {
            this.shut[i] |= 1 << side
            continue
          }
          if (this.far[j] < Infinity) continue
          // They come from there to here: down to it at most so far, or up a step.
          const y = grid.floorUnder(x + 0.5, z + 0.5, this.floor[i] + DROP - 1)
          if (this.floor[i] - y > CLIMB || grid.isBlocked(x + 0.5 - R, y, z + 0.5 - R, x + 0.5 + R, y + 1.6, z + 0.5 + R, true)) continue
          this.far[j] = far
          this.floor[j] = y
          next.push(j)
        }
      }
      ring = next
    }
  }
  /** (A floor over `top` is one they only come down from: a roof, the top of a wall.) */
  private farAt(x: number, z: number, top = Infinity) {
    const [cx, cz] = [x - this.x0, z - this.z0]
    const i = cx * FIELD_W + cz
    return cx < 0 || cz < 0 || cx >= FIELD_W || cz >= FIELD_W || this.floor[i] > top ? Infinity : this.far[i]
  }
  /** Whether nothing thin lies between a cell and the one beside it, so many on. */
  private isThrough(x: number, z: number, dx: number, dz: number, climb: number) {
    const [cx, cz] = [x - this.x0, z - this.z0]
    if (cx < 0 || cz < 0 || cx >= FIELD_W || cz >= FIELD_W) return false
    const side = SIDES.findIndex(([a, b]) => a === dx && b === dz)
    return !(this.shut[cx * FIELD_W + cz] & ((climb < CLIMB ? 16 : 1) << side))
  }
  /** Where to go next from (x, y, z), climbing no more than `climb`: the middle of the nearest cell to them; null: no way known. */
  next({ x, y, z }: Point, climb: number): { x: number; z: number } | null {
    const top = y + climb
    const [cx, cz] = [Math.floor(x), Math.floor(z)]
    let best = this.farAt(cx, cz)
    let to: { x: number; z: number } | null = null
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue
        // (Round no corner's edge.)
        if (dx && dz && (this.farAt(cx + dx, cz, top) === Infinity || this.farAt(cx, cz + dz, top) === Infinity)) continue
        if (dx && !this.isThrough(cx, cz, dx, 0, climb)) continue
        if (dz && !this.isThrough(cx, cz, 0, dz, climb)) continue
        if (dx && dz && !(this.isThrough(cx + dx, cz, 0, dz, climb) && this.isThrough(cx, cz + dz, dx, 0, climb))) continue
        const far = this.farAt(cx + dx, cz + dz, top)
        if (far < best) (best = far), (to = { x: cx + dx + 0.5, z: cz + dz + 0.5 })
      }
    return to
  }
}

/** How many are round one who has lived so long. */
export const roundOf = (livedS: number, night: boolean) => (ROUND.first + (ROUND.full - ROUND.first) * Math.min(1, livedS / ROUND.fullS)) * (night ? ROUND.night : 1)

/** Nearer than this (m), they come straight on. */
const NEAR_R = 2.5
/** Whether nothing one does not climb stands between two on foot: a fence lets the eye through, not a blow. */
function isClear(grid: Grid, a: Point, b: Point) {
  const y = Math.max(a.y, b.y)
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25)
  for (let i = 1; i < n; i++) {
    const [x, z] = [a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n]
    if (grid.isCrossed(x - 0.13, y + CLIMB, z - 0.13, x + 0.13, y + 1.5, z + 0.13)) return false
  }
  return true
}
const climbOf = (z: Robot) => (z.kind === 'courier' ? CRAWL_CLIMB : CLIMB)
const round = (v: number) => Math.round(v * 100) / 100

export class Horde {
  all = new Map<number, Robot>()
  private sprays: { at: number; x: number; y: number; z: number; damage: number; kind: RobotKind; from: { x: number; z: number } }[] = []
  private fields = new Map<string, Field>()
  private time = 0
  private comeAt = 0
  private eyeAt = 0
  /** The places looked at that have had theirs. */
  private met: { x: number; z: number }[] = []
  private ids = 1
  /** Until when those that hold the wall fire at each who has struck one of them. */
  private angry = new Map<string, number>()

  constructor(private host: Host) {}

  infoOf = (z: Robot): RobotInfoNow => ({ id: z.id, kind: z.kind, level: z.level, x: round(z.x), y: round(z.y), z: round(z.z), facing: round(z.facing), health: Math.ceil(z.health), ...(z.isCalling && { isCalling: true }) })

  add(kind: RobotKind, x: number, y: number, z: number, { level, zone }: From = { level: 1, zone: null }, post?: Post): Robot {
    const one: Robot = { id: this.ids++, kind, level, zone, x, y, z, facing: post?.facing ?? this.host.rnd() * 6, health: robotOf(kind, level).health, prey: null, knownAt: 0, lookAt: this.time + this.host.rnd() * LOOK_EVERY_S, goal: null, restS: this.host.rnd() * 2, push: { x: 0, z: 0 }, stunS: 0, fade: PUSH_FADE, downS: 0, under: null, blow: null, readyAt: 0, callAt: 0, isCalling: false, stuckS: 0, isMoved: false, ...(post && { post }) }
    this.all.set(one.id, one)
    this.host.tell({ t: 'robot', robot: this.infoOf(one) })
    return one
  }
  /** One let go. */
  drop(z: Robot) {
    if (!this.all.delete(z.id)) return
    this.host.tell({ t: 'robotGone', id: z.id })
  }
  /** Those near a place let go, but for any that hold theirs: someone comes back to life there. */
  clear(p: Point, r: number) {
    for (const z of [...this.all.values()]) if (!z.post && Math.hypot(z.x - p.x, z.z - p.z) < r) this.drop(z)
  }
  /** Those `isOne` says let go; who they were. */
  clearIf(isOne: (z: Robot) => boolean) {
    const gone = [...this.all.values()].filter(isOne)
    for (const z of gone) this.drop(z)
    return gone
  }
  /** A noise: those who hear it come to see. */
  noise(p: Point & { id: string }, r: number) {
    for (const z of this.all.values()) if (Math.hypot(z.x - p.x, z.z - p.z) < r) this.know(z, p.id)
  }
  private know(z: Robot, id: string) {
    if (z.post) return
    z.knownAt = this.time
    if (z.prey) return
    z.prey = id
    z.goal = null
    z.restS = 0
  }

  private bodiesFor(by: string): Body[] {
    return [...[...this.all.values()].map((z) => ({ at: z, h: robotOf(z.kind, z.level).h, robot: z })), ...this.host.foes(by).map((p) => ({ at: p, h: PLAYER_H, robot: null, id: p.id }))]
  }
  /** A weapon swung by someone at `p` toward `facing`: how many it struck, robots and players alike. `k`: how hard; `isLeap`: coming down from a jump, told with it. */
  swing(p: Point & { id: string }, facing: number, w: Weapon, k: number, isLeap = false): number {
    const grid = this.host.grid()
    const [fx, fz] = [Math.sin(facing), Math.cos(facing)]
    const struck: { body: Body; ux: number; uz: number; after: number }[] = []
    for (const body of this.bodiesFor(p.id)) {
      const { at, h } = body
      const [dx, dz] = [at.x - p.x, at.z - p.z]
      const far = Math.hypot(dx, dz)
      if (far > w.reach + R || at.y - p.y > 1.7 || p.y - at.y > 1.3) continue
      // (One right against them is struck whichever way.)
      const aside = far > 0.01 ? Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / far))) : 0
      if (far > 0.45 && aside > (w.arcDeg / 2) * (Math.PI / 180)) continue
      if (!isOpen(grid, { x: p.x, y: p.y + 1.1, z: p.z }, { x: at.x, y: at.y + h * 0.6, z: at.z }) || !isClear(grid, p, at)) continue
      // (Each is thrown back from them, not all one way.)
      const [ux, uz] = far > 0.01 ? [dx / far, dz / far] : [fx, fz]
      struck.push({ body, ux, uz, after: far + aside * ASIDE_FAR })
    }
    struck.sort((a, b) => a.after - b.after).splice(w.most)
    for (const [i, { body, ux, uz }] of struck.entries()) {
      const hard = k * sweepAt(i)
      const harm = w.damage * hard * varied(this.host.rnd)
      const isCritical = this.happens(w.critical)
      if (!body.robot) {
        this.host.strike(body.id, p.id, isCritical ? harm * STRIKES.critical : harm, { x: ux * w.push * hard, z: uz * w.push * hard }, isCritical ? 'critical' : undefined)
        continue
      }
      const z = body.robot
      // (One before it burst, and took it along.)
      if (!this.all.has(z.id)) continue
      const info = robotOf(z.kind, z.level)
      // (Its front to them: how much of the blow its guard takes.)
      const isFront = Math.sin(z.facing) * ux + Math.cos(z.facing) * uz < -0.3
      const isUnaware = !z.prey && !z.post
      const damage = harm * (isCritical ? STRIKES.critical : 1) * (isUnaware ? BLOWS.sneak : 1) * (info.guard && isFront ? info.guard : 1)
      const push = (w.push * hard * PUSH_FADE) / info.mass
      Object.assign(z.push, { x: ux * push, z: uz * push })
      z.stunS = Math.max(z.stunS, ((0.18 + w.push * 0.35) * sweepAt(i)) / info.mass)
      const isStunned = this.happens(w.stunning)
      if (isStunned) z.stunS = Math.max(z.stunS, STRIKES.stunS)
      if ((info.mass < 1.7 || isStunned) && z.blow?.what !== 'burst') z.blow = null
      if (this.happens(w.rending)) z.bleeds = { s: STRIKES.bleedS, nextS: BLEED_EVERY_S, by: p.id, moreXp: w.moreXp }
      this.strike(z, damage, p.id, this.byHand(p.id), { moreXp: w.moreXp, ...(isCritical && { is: 'critical' }), ...(isStunned && { isStunned }), ...(isLeap && { isLeap }) })
    }
    this.noise(p, HEAR_BLOW_R)
    return struck.length
  }
  /** A gun fired by someone at `p` toward `facing`, and up by `rise` for each metre, straying `stray` times as far as it does: where each of its pellets ends. `sight`: what stops it, where that is not all there is (sight.ts). `isInAir`: they have jumped, and are not down yet. */
  shoot(p: Point & { id: string }, facing: number, g: Gun, stray: number, rise = 0, sight: Sight = this.host.grid(), isInAir = false): Point[] {
    const bodies = this.bodiesFor(p.id)
    const struck = new Map<Body, { damage: number; fx: number; fz: number }>()
    const ends = Array.from({ length: g.pellets }, () => {
      const way = facing + asideOf(g, stray, isInAir, this.host.rnd)
      const [fx, fz] = [Math.sin(way), Math.cos(way)]
      const up = rise + ((this.host.rnd() - this.host.rnd()) * stray * g.spreadDeg * (Math.PI / 180)) / 2
      const shot = wayOfShot(sight, p, way, up, g, bodies, this.host.car)
      for (const { target: body, far } of shot.struck) {
        const z = body.robot
        const guard = z && Math.sin(z.facing) * fx + Math.cos(z.facing) * fz < -0.3 ? pierced(robotOf(z.kind, z.level).guard ?? 1, PIERCE[g.ammo]) : 1
        const damage = g.damage * varied(this.host.rnd) * leftAt(g, far) * (z ? guard : leftOnPlayers(far))
        const was = struck.get(body)
        struck.set(body, { damage: (was?.damage ?? 0) + damage, fx, fz })
      }
      shot.car?.hit(g.damage * varied(this.host.rnd) * leftAt(g, shot.car.far), p.id, PIERCE[g.ammo])
      return shot.end
    })
    for (const [body, { damage, fx, fz }] of struck) {
      const thrown = g.push * Math.min(1, damage / (g.damage * g.pellets * 0.6))
      const isCritical = this.happens(g.critical)
      const harm = isCritical ? damage * STRIKES.critical : damage
      if (!body.robot) {
        this.host.strike(body.id, p.id, harm, { x: fx * thrown, z: fz * thrown }, isCritical ? 'critical' : undefined)
        continue
      }
      const z = body.robot
      const { mass } = robotOf(z.kind, z.level)
      const push = (thrown * PUSH_FADE) / mass
      Object.assign(z.push, { x: fx * push, z: fz * push })
      z.stunS = Math.max(z.stunS, (0.12 + g.push * 0.2) / mass)
      if (this.happens(g.rending)) z.bleeds = { s: STRIKES.bleedS, nextS: BLEED_EVERY_S, by: p.id, moreXp: g.moreXp }
      this.strike(z, harm, p.id, this.byHand(p.id), { moreXp: g.moreXp, ...(isCritical && { is: 'critical' }) })
    }
    this.noise(p, g.heard)
    return ends
  }
  /** One struck by no one's hand (a car, an explosion of someone's doing): so hard, and thrown so fast; knocked off its feet for `downS`, if that is any. */
  knock(z: Robot, damage: number, push: { x: number; z: number }, downS = 0, by: string | null = null, means: Means = { what: 'car' }) {
    if (z.post?.isFixed) return this.strike(z, damage, by, means)
    const { mass } = robotOf(z.kind, z.level)
    Object.assign(z.push, { x: push.x / mass, z: push.z / mass })
    z.stunS = Math.max(z.stunS, 0.9 / mass)
    if (z.blow?.what !== 'burst') z.blow = null
    if (downS) {
      z.downS = Math.max(z.downS, downS * DOWN_TIMES)
      z.fade = SLIDE_FADE
      this.host.tell({ t: 'knocked', id: z.id, x: round(z.push.x), z: round(z.push.z), s: round(z.downS) })
    }
    this.strike(z, damage, by, means)
  }
  /** An explosion there, reaching so far, `force` of a bomb's: they are hurt, and thrown from it. */
  blast(x: number, y: number, z: number, r: number, force: number, by: string | null, means: Means) {
    for (const o of [...this.all.values()]) {
      const k = blastAt(Math.hypot(o.x - x, o.y + 0.5 - y, o.z - z), r, force)
      if (k <= 0 || !this.all.has(o.id)) continue
      const far = Math.hypot(o.x - x, o.z - z) || 1
      this.knock(o, BLAST.robots * k, { x: ((o.x - x) / far) * BLAST_V * k, z: ((o.z - z) / far) * BLAST_V * k }, k > 0.2 ? 1.4 + k : 0, by, means)
    }
  }
  /** One dragged under a car from now on; or let go of (null), down for `s` more. */
  pin(z: Robot, car: number | null, s: number) {
    z.under = car
    z.downS = car === null ? s * DOWN_TIMES : Infinity
    z.push = { x: 0, z: 0 }
    z.blow = null
    this.host.tell({ t: 'under', id: z.id, car, s: car === null ? round(z.downS) : 0 })
  }
  /** Dragged there, and hurt so much by it; whether there is anything left to drag. */
  drag(z: Robot, to: Point, facing: number, damage: number, by: string | null = null) {
    if (this.all.get(z.id) !== z) return false
    Object.assign(z, to, { facing, isMoved: true })
    if (damage) this.strike(z, damage, by, { what: 'car' })
    return z.health > 0
  }
  /** One moved aside by so much, where there is room. */
  shove(z: Robot, dx: number, dz: number) {
    this.step(z, dx, dz, 0)
  }
  /** Whether something does that comes about so often (a share; none: never). */
  private happens = (often = 0) => often > 0 && this.host.rnd() < often
  /** What a wound goes on doing to one, once a second. */
  private bleed(z: Robot, dt: number) {
    const b = z.bleeds!
    b.s -= dt
    b.nextS -= dt
    if (b.s <= 0) z.bleeds = undefined
    if (b.nextS > 0) return
    b.nextS += BLEED_EVERY_S
    this.strike(z, STRIKES.bleedHarm * BLEED_EVERY_S, b.by, { what: 'effect', effect: 'bleeding' }, { moreXp: b.moreXp, is: 'bleeding' })
  }
  private byHand = (id: string): Means => ({ what: 'player', gear: this.host.weaponOf(id) })
  /** `moreXp`: so much more it brings in, killed by this. */
  private strike(z: Robot, damage: number, by: string | null, means: Means, { moreXp, ...how }: Pick<Extract<News, { t: 'robotHurt' }>, 'is' | 'isStunned' | 'isLeap'> & { moreXp?: number } = {}) {
    z.health -= damage
    if (by && how.is !== 'bleeding') this.know(z, by), z.post && this.angry.set(by, this.time + GUARD.angryS)
    this.host.tell({ t: 'robotHurt', id: z.id, damage: Math.max(1, Math.round(damage)), health: Math.max(0, Math.ceil(z.health)), by, ...how })
    if (z.health <= 0) this.die(z, by, how.is === 'critical' ? { ...means, is: how.is } : means, moreXp)
  }
  private die(z: Robot, by: string | null, means?: Means, moreXp = 0) {
    if (!this.all.delete(z.id)) return
    this.host.tell({ t: 'robotDied', id: z.id, by, ...(by && means && { means }) })
    this.host.slain(z, by, moreXp)
    this.burst(z, by)
  }
  private burst(z: Robot, by: string | null) {
    const { burst } = robotOf(z.kind, z.level)
    if (!burst) return
    this.host.tell({ t: 'burst', x: round(z.x), y: round(z.y), z: round(z.z), r: burst.r })
    this.host.burst(z.x, z.y, z.z, burst.r)
    const hard = (p: Point) => Math.max(0, 1 - Math.hypot(p.x - z.x, p.y - z.y, p.z - z.z) / (burst.r + 0.6)) ** 0.7
    for (const p of this.host.prey()) {
      if (!hard(p)) continue
      if (this.host.hurt(p.id, burst.damage * hard(p), { what: 'robot', kind: z.kind, by: null }, z)) this.host.give(p.id, 'poison', 0)
    }
    for (const o of [...this.all.values()]) if (o !== z && hard(o)) this.strike(o, burst.damage * 1.5 * hard(o), by, { what: 'robot', kind: z.kind })
  }

  /** `isPlaced`: none come, or go, by themselves. */
  tick(dt: number, night: boolean, isPlaced = false) {
    this.time += dt
    const prey = this.host.prey()
    if (!isPlaced) this.come(prey.filter((p) => !p.isFolk), night), this.comeFar(prey, night)
    for (const id of this.fields.keys()) if (!prey.some((p) => p.id === id)) this.fields.delete(id)
    for (const z of [...this.all.values()]) if (z.bleeds) this.bleed(z, dt)
    // (Told as a wound's: it breaks off no blow of theirs.)
    if (isBiteDue(WIRE, this.time, dt)) for (const z of [...this.all.values()]) if (this.all.has(z.id) && z.under === null && this.isInWire(z)) this.strike(z, biteOf(WIRE), null, { what: 'effect', effect: 'wire' }, { is: 'bleeding' })
    for (const z of [...this.all.values()]) if (this.all.has(z.id)) this.turn(z, prey, night, dt)
    this.part(prey)
    for (const s of [...this.sprays]) {
      if (this.time < s.at) continue
      this.sprays.splice(this.sprays.indexOf(s), 1)
      for (const p of prey) if (Math.hypot(p.x - s.x, p.z - s.z) < SPRAY_R && Math.abs(p.y + 0.8 - s.y) < 1.6) this.bite(s.kind, p, s.damage, s.from)
    }
  }

  // ── Coming and going ──

  /** How many come and go by themselves. */
  private get many() {
    let n = 0
    for (const z of this.all.values()) if (!z.post) n++
    return n
  }
  private come(prey: Prey[], night: boolean) {
    const { rnd, roads } = this.host
    const farOf = (p: { x: number; z: number }) => Math.min(...prey.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))
    const eyes = [...this.host.eyes(), ...this.host.lying()]
    for (const z of [...this.all.values()]) if (!z.post && farOf(z) > GO_R && eyes.every((e) => Math.hypot(e.x - z.x, e.z - z.z) > GO_R)) this.drop(z)
    if (this.time < this.comeAt || this.many >= ROBOTS_MAX) return
    this.comeAt = this.time + COME_EVERY_S
    for (const p of prey) {
      const most = roundOf(p.livedS, night)
      let n = 0
      for (const z of this.all.values()) if (!z.post && Math.hypot(z.x - p.x, z.z - p.z) < ROUND_R) n++
      if (n >= most) continue
      const near = roads.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) < COME_R[1] && farOf({ x, z }) > COME_R[0])
      if (!near.length) continue
      const [x, z] = near[Math.floor(rnd() * near.length)]
      this.comeAt += rnd() * COME_EVERY_S
      // Alone, or a few together.
      const many = Math.min(Math.ceil(most - n), rnd() < 0.3 ? 3 : rnd() < 0.5 ? 2 : 1)
      // (Whoever is where the levels stand still meets none of the next zone's.)
      const here = zoneAt(p.x, p.z)
      for (let i = 0; i < many && this.many < ROBOTS_MAX; i++) this.comeUp(x, z, p.livedS, night, here && isSteady(here) ? here : null)
    }
  }
  /** Those round a place far off that is looked at along a gun: they are no nearer to anyone than any others come up. */
  private comeFar(prey: Prey[], night: boolean) {
    const eyes = this.host.eyes()
    this.met = this.met.filter((m) => eyes.some((e) => Math.hypot(e.x - m.x, e.z - m.z) <= EYE_NEW_R))
    const isDue = this.time >= this.eyeAt
    if (isDue) this.eyeAt = this.time + EYE_EVERY_S
    for (const e of eyes) {
      const isMet = this.met.some((m) => Math.hypot(e.x - m.x, e.z - m.z) <= EYE_NEW_R)
      if (isMet ? !isDue : !this.host.grid().isKnown(e.x, e.z)) continue
      if (!isMet) this.met.push({ x: e.x, z: e.z })
      let left = Math.ceil(roundOf(e.livedS, night))
      for (const z of this.all.values()) if (!z.post && Math.hypot(z.x - e.x, z.z - e.z) < ROUND_R) left--
      if (left <= 0) continue
      const near = this.host.roads.filter(([x, z]) => {
        const far = Math.hypot(x - e.x, z - e.z)
        return (isMet ? far > EYE_COME_R[0] && far < EYE_COME_R[1] : far < EYE_AT_ONCE_R) && this.host.grid().isKnown(x, z) && prey.every((p) => Math.hypot(p.x - x, p.z - z) > COME_R[0])
      })
      for (let i = 0; i < (isMet ? 1 : left) && near.length && this.many < ROBOTS_MAX; i++) {
        const [x, z] = near[Math.floor(this.host.rnd() * near.length)]
        this.comeUp(x, z, e.livedS, night)
      }
    }
  }
  /** One more on the road there, or beside it, where there is room; `steady`: of that zone, whatever zone it comes up in. */
  private comeUp(x: number, z: number, livedS: number, night: boolean, steady: ZoneId | null = null) {
    const { rnd } = this.host
    const [zx, zz] = [x + 0.5 + (rnd() - 0.5) * 3, z + 0.5 + (rnd() - 0.5) * 3]
    const y = this.host.grid().floorUnder(zx, zz, HEIGHT)
    if (!this.isRoom(zx, y, zz, 1.7)) return
    const zone = steady ?? zoneAt(zx, zz)
    this.add(nextKind(livedS, night, rnd, zone ? zoneOf(zone).kinds : undefined), zx, y, zz, { level: zone ? this.host.levelIn(zone) : 1, zone })
  }
  private isRoom(x: number, y: number, z: number, h: number, isOnFoot = false) {
    return !this.host.grid().isBlocked(x - R, y, z - R, x + R, y + h, z + R, isOnFoot)
  }
  private isInWire = ({ x, y, z, kind, level }: Robot) => this.host.grid().hasWire(x - R, y, z - R, x + R, y + robotOf(kind, level).h, z + R)

  // ── One of them ──

  private turn(z: Robot, all: Prey[], night: boolean, dt: number) {
    const info = robotOf(z.kind, z.level)
    if (z.under !== null) return
    if (z.post?.isFixed) return this.guard(z, z.post, all, dt)
    this.fall(z, dt)
    if (z.push.x || z.push.z) {
      this.step(z, z.push.x * dt, z.push.z * dt, 0)
      const left = Math.exp(-dt * z.fade)
      Object.assign(z.push, Math.hypot(z.push.x, z.push.z) < 0.15 ? { x: 0, z: 0 } : { x: z.push.x * left, z: z.push.z * left })
    } else z.fade = PUSH_FADE
    if (z.blow) return this.blow(z, all)
    if (z.downS > 0) return void (z.downS -= dt)
    if ((z.stunS -= dt) > 0) return
    z.stunS = 0
    if (z.post) return this.guard(z, z.post, all, dt)
    if (this.time >= z.lookAt) (z.lookAt = this.time + LOOK_EVERY_S), this.look(z, all, night)
    const p = z.prey ? all.find((q) => q.id === z.prey && !q.isSpared) : undefined
    if (!p) {
      z.prey = null
      this.callOn(z, false)
      return this.stroll(z, all, dt)
    }
    const [dx, dz] = [p.x - z.x, p.z - z.z]
    const far = farTo(z, p)
    const isLevel = Math.abs(p.y - z.y) < 1.5
    const isSeen = far < 14 && isOpen(this.host.grid(), eyesOf(z), eyesOf(p))
    // (Seen through a fence, one is not come at through it.)
    const isNear = far < NEAR_R && isSeen && isLevel && isClear(this.host.grid(), z, p)
    if (this.time >= z.readyAt && isSeen) {
      if (info.callR && this.time >= z.callAt && far < 16) return this.begin(z, 'call', p)
      if (far < info.reach && isNear) return this.begin(z, info.burst ? 'burst' : 'strike', p)
      if (info.sprayR && far < info.sprayR && far > 2) return this.begin(z, 'spray', p)
    }
    if (far < info.reach * 0.8 && isNear) return this.face(z, dx, dz)
    // (One that sprays keeps its distance; so near, they come straight on.)
    if (info.sprayR && isSeen && far < info.sprayR * 0.8 && far > 3) return this.face(z, dx, dz)
    const to = isNear ? p : (this.fieldTo(p).next(z, climbOf(z)) ?? p)
    this.go(z, to.x - z.x, to.z - z.z, info.v, dt)
  }
  /** One that holds its place: it looks at whoever is nearest, and goes nowhere; one with a gun fires at whoever it may. */
  private guard(z: Robot, post: Post, all: Prey[], dt: number) {
    if (z.fires) return this.fire(z, z.fires, all)
    const [dx, dz] = [post.x - z.x, post.z - z.z]
    if (!post.isFixed && Math.hypot(dx, dz) > OFF_POST) return void this.go(z, dx, dz, robotOf(z.kind, z.level).v, dt)
    if (this.time < z.lookAt) return
    z.lookAt = this.time + LOOK_EVERY_S
    const target = z.kind === 'sentry' && this.time >= z.readyAt ? this.targetOf(z, all) : null
    const near = target ?? nearestOf(z, all.filter((p) => !p.isFolk), GUARD_SEE_R)
    if (near) this.face(z, near.x - z.x, near.z - z.z, GUARD_TURN)
    else this.face(z, Math.sin(post.facing), Math.cos(post.facing), GUARD_TURN)
    if (!target) return
    z.fires = { to: target.id, left: GUARD.shots, at: this.time + GUARD.aimS }
    this.host.tell({ t: 'robotBlow', id: z.id, what: 'aim', s: GUARD.aimS })
  }
  /** The nearest a gun of the wall's fires at, and has in sight. */
  private targetOf(z: Robot, all: Prey[]) {
    const from = muzzleOf(z)
    const may = all.filter((p) => {
      if (p.isFolk || p.isSpared) return false
      const far = Math.hypot(p.x - z.x, p.z - z.z)
      const isAngry = (this.angry.get(p.id) ?? 0) > this.time
      return (isAngry && far < GUARD.angryM) || (far < GUARD.rangeM && isByCordon(p.x, p.z, GUARD.wallM))
    })
    return nearestOf(z, may.filter((p) => isOpen(this.host.grid(), from, { x: p.x, y: p.y + CHEST_Y, z: p.z })), Infinity)
  }
  /** Its next shot, once it is due; and after the last, some time until it takes aim again. */
  private fire(z: Robot, fires: NonNullable<Robot['fires']>, all: Prey[]) {
    if (this.time < fires.at) return
    const { damage, everyS } = robotOf(z.kind, z.level)
    const p = all.find((q) => q.id === fires.to && !q.isSpared)
    if (!p || !fires.left) {
      z.fires = undefined
      z.readyAt = this.time + everyS * (0.85 + this.host.rnd() * 0.3)
      return
    }
    fires.left--
    fires.at = this.time + SHOT_EVERY_S
    this.face(z, p.x - z.x, p.z - z.z)
    const from = muzzleOf(z)
    const far = Math.hypot(p.x - z.x, p.z - z.z) || 1e-6
    const stray = ((this.host.rnd() - this.host.rnd()) * GUARD.strayDeg * Math.PI * (p.isRunning ? GUARD.running : 1)) / 180
    const bodies = all.filter((q) => !q.isSpared && !q.car).map((q) => ({ at: q, h: PLAYER_H, who: q }))
    const shot = wayOfShot(this.host.grid(), { ...from, y: from.y - MUZZLE_H }, Math.atan2(p.x - z.x, p.z - z.z) + stray, (p.y + CHEST_Y - from.y) / far, { range: GUARD.angryM * 1.5, through: 1 }, bodies, this.host.car)
    for (const { target } of shot.struck) this.bite(z.kind, target.who, damage, z)
    shot.car?.hit(damage * varied(this.host.rnd), null, 0)
    this.host.tell({ t: 'robotShot', id: z.id, to: [round(shot.end.x), round(shot.end.y), round(shot.end.z)] })
  }
  /** (`least`: it is let be, so little off that way.) */
  private face(z: Robot, dx: number, dz: number, least = 0.05) {
    const facing = Math.atan2(dx, dz)
    if (Math.abs(Math.atan2(Math.sin(facing - z.facing), Math.cos(facing - z.facing))) < least) return
    z.facing = facing
    z.isMoved = true
  }
  private fieldTo(p: Prey) {
    let f = this.fields.get(p.id)
    if (!f) this.fields.set(p.id, (f = new Field()))
    if (this.time - f.at > FIELD_EVERY_S) f.find(this.host.grid(), p, this.time)
    return f
  }

  private look(z: Robot, all: Prey[], night: boolean) {
    const grid = this.host.grid()
    let best: Prey | null = null
    let near = Infinity
    for (const p of all) {
      if (p.isSpared) continue
      const [dx, dz] = [p.x - z.x, p.z - z.z]
      const far = Math.hypot(dx, dz)
      if (far >= near || Math.abs(p.y - z.y) > 12) continue
      const isHeard = p.isMoving && far < (p.isRunning ? HEAR_RUN_R : HEAR_WALK_R)
      const isBefore = z.prey === p.id || (dx * Math.sin(z.facing) + dz * Math.cos(z.facing)) / (far || 1) > SEE_COS
      if (!isHeard && !(far < SEE_R[night ? 1 : 0] && isBefore && isOpen(grid, eyesOf(z), eyesOf(p)))) continue
      best = p
      near = far
    }
    if (best) (z.prey = z.prey && z.prey !== best.id && near > 6 ? z.prey : best.id), (z.knownAt = this.time)
    else if (z.prey && this.time - z.knownAt > KEEP_S) z.prey = null
  }

  /** With no one to go for: from place to place, with rests, and by and by nearer to whoever is there, or lies there. */
  private stroll(z: Robot, prey: Prey[], dt: number) {
    if ((z.restS -= dt) > 0) return
    const { rnd } = this.host
    const all: { x: number; z: number }[] = [...prey, ...this.host.lying()]
    if (!z.goal) {
      const to = all.reduce<{ x: number; z: number } | null>((a, b) => (!a || Math.hypot(b.x - z.x, b.z - z.z) < Math.hypot(a.x - z.x, a.z - z.z) ? b : a), null)
      const way = to && rnd() < 0.65 ? Math.atan2(to.x - z.x, to.z - z.z) + (rnd() - 0.5) * 1.6 : rnd() * Math.PI * 2
      const far = 5 + rnd() * 10
      z.goal = { x: z.x + Math.sin(way) * far, z: z.z + Math.cos(way) * far }
    }
    const [dx, dz] = [z.goal.x - z.x, z.goal.z - z.z]
    // (Far from all, it comes at its own pace: they are not met one by one a minute apart.)
    const isFar = all.every((p) => Math.hypot(p.x - z.x, p.z - z.z) > UNSEEN_R)
    const { strollV } = robotOf(z.kind, z.level)
    if (Math.hypot(dx, dz) > 0.4 && this.go(z, dx, dz, isFar ? Math.max(strollV, UNSEEN_V) : strollV, dt)) return
    z.goal = null
    z.restS = isFar ? 0.3 : 1 + rnd() * 4
  }

  /** On its way along (dx, dz); whether it gets on. */
  private go(z: Robot, dx: number, dz: number, v: number, dt: number) {
    const far = Math.hypot(dx, dz)
    if (far < 1e-3) return false
    if (this.isInWire(z)) v *= WIRE.pace!
    const k = Math.min(1, (v * dt) / far)
    this.face(z, dx, dz)
    const { x, z: was } = z
    this.step(z, dx * k, dz * k, climbOf(z))
    const isOn = Math.hypot(z.x - x, z.z - was) > v * dt * 0.25
    z.stuckS = isOn ? 0 : z.stuckS + dt
    return z.stuckS < 0.8
  }
  /** Moved by so much, up a step of `climb` at most, along what is in its way if need be. */
  private step(z: Robot, dx: number, dz: number, climb: number) {
    if (z.post?.isFixed) return
    const grid = this.host.grid()
    const { h } = robotOf(z.kind, z.level)
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      if (!mx && !mz) continue
      const [x, k] = [z.x + mx, z.z + mz]
      // (Those that hold the wall are beyond it, where no one else gets.)
      if (!grid.isOpen(x, k) && !(z.post && isLand(x, k))) continue
      let { y } = z
      if (grid.isBlocked(x - R, y, k - R, x + R, y + h, k + R, true)) {
        y = floorAt(grid, [], x, k, z.y + climb, R).y
        if (y <= z.y || !this.isRoom(x, y, k, h, true)) continue
        if (y - z.y > CRAWL_CLIMB) z.stunS = CLIMB_S
      } else if (z.y - floorAt(grid, [], x, k, z.y + 0.05, R).y > DROP) continue
      Object.assign(z, { x, y, z: k, isMoved: true })
      return
    }
  }
  private fall(z: Robot, dt: number) {
    const { y } = floorAt(this.host.grid(), [], z.x, z.z, z.y + 0.05, R)
    if (y > z.y - 0.001) return
    z.y = Math.max(y, z.y - FALL_V * dt)
    z.isMoved = true
  }
  /** None stands in another, nor in someone. */
  private part(prey: Prey[]) {
    const all = [...this.all.values()]
    const from = (z: Robot, p: Point & { downS?: number }, k: number) => {
      // (Over one that lies there, the others go on.)
      if (z.downS > 0 || p.downS! > 0) return
      const [dx, dz] = [z.x - p.x, z.z - p.z]
      const far = Math.hypot(dx, dz)
      if (far >= APART || Math.abs(z.y - p.y) > 1) return
      const by = (APART - far) * k
      this.step(z, far > 0.01 ? (dx / far) * by : by, far > 0.01 ? (dz / far) * by : 0, 0)
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) if (Math.abs(all[i].x - all[j].x) < APART && Math.abs(all[i].z - all[j].z) < APART) from(all[i], all[j], 0.5), from(all[j], all[i], 0.5)
      for (const p of prey) from(all[i], p, 1)
    }
  }

  // ── Its blow ──

  private begin(z: Robot, what: NonNullable<Robot['blow']>['what'], p: Prey) {
    this.face(z, p.x - z.x, p.z - z.z)
    z.blow = { at: this.time + WINDUP_S[what], what, to: p.id }
    this.host.tell({ t: 'robotBlow', id: z.id, what, s: WINDUP_S[what] })
    if (what === 'call') this.callOn(z, true)
  }
  /** Its siren, on or off. */
  private callOn(z: Robot, is: boolean) {
    if (is === z.isCalling) return
    z.isCalling = is
    this.host.tell({ t: 'robotCalls', id: z.id, is })
  }
  private blow(z: Robot, all: Prey[]) {
    const { at, what, to } = z.blow!
    if (this.time < at) return
    const info = robotOf(z.kind, z.level)
    const p = all.find((q) => q.id === to)
    z.blow = null
    z.readyAt = this.time + info.everyS * (0.85 + this.host.rnd() * 0.3)
    if (what === 'burst') {
      z.health = 0
      return this.die(z, null)
    }
    if (what === 'call') {
      z.callAt = this.time + CALL_EVERY_S
      return p && this.noise({ ...p, x: z.x, z: z.z }, info.callR!)
    }
    if (!p) return
    const far = what === 'strike' ? farTo(z, p) : Math.hypot(p.x - z.x, p.z - z.z)
    if (what === 'strike') return far < info.reach + LATE_REACH && Math.abs(p.y - z.y) < 1.6 ? this.bite(z.kind, p, info.damage, z) : undefined
    // It sprays at where they are now: who moves on is missed.
    const s = Math.max(0.35, far / SPRAY_V)
    this.sprays.push({ at: this.time + s, x: p.x, y: p.y + 0.8, z: p.z, damage: info.damage, kind: z.kind, from: { x: z.x, z: z.z } })
    this.host.tell({ t: 'spray', from: [round(z.x), round(z.y + NOZZLE_Y), round(z.z)], to: [round(p.x), round(p.y + 0.3), round(p.z)], s: round(s) })
  }
  private bite(kind: RobotKind, p: Prey, damage: number, from: { x: number; z: number }) {
    if (!this.host.hurt(p.id, damage * varied(this.host.rnd), { what: 'robot', kind, by: null }, from)) return
    for (const g of woundsBy(kind, this.host.rnd)) this.host.give(p.id, g.effect, g.s)
  }
}

/** One stands so far from what they strike, against it (m). */
const AGAINST = 0.5
/** How far one is from someone; of someone in a car, from its side. */
function farTo(z: Point, p: Prey) {
  if (!p.car) return Math.hypot(p.x - z.x, p.z - z.z)
  const { along, across } = ofCar(p.car, z)
  const { l, w } = sizeOf(p.car.look)
  return Math.hypot(Math.max(0, Math.abs(along) - l / 2), Math.max(0, Math.abs(across) - w / 2)) + AGAINST
}
/** Where the gun of one on the wall is. */
const muzzleOf = (z: Point) => ({ x: z.x, y: z.y + SENTRY_MUZZLE.h, z: z.z })
function nearestOf<P extends { x: number; z: number }>(z: Point, all: readonly P[], within: number): P | null {
  let [near, best]: [number, P | null] = [within, null]
  for (const p of all) {
    const far = Math.hypot(p.x - z.x, p.z - z.z)
    if (far < near) [near, best] = [far, p]
  }
  return best
}
const eyesOf = (p: Point & { kind?: RobotKind }) => ({ x: p.x, y: p.y + (p.kind ? robotOf(p.kind).h * 0.88 : 1.45), z: p.z })
export const isRobotKind = (k: unknown): k is RobotKind => ROBOT_KINDS.includes(k as RobotKind)
