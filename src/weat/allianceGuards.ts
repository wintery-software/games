// Who keeps the alliance's combat centre (allianceBase.ts), on the server, and what holds within its fences: robots let
// whoever is there be, and people do one another no harm there, nor do cars or explosions (game.ts `isKept`,
// `isSheltered`). Those who keep it stand at its gates, on its towers and before its command tent, or walk round in it,
// and fire at the robots that come near its fences; at no one else, and nothing harms them. What they kill brings no one
// anything. They are there while a player is near enough to see any of it. Each is one of the world's own people
// (game.ts `Here`), as those who work in the shops are (staff.ts). None are kept.

import { isInBase } from './allianceBase'
import type { Here } from './game'
import { gunAt, newStack, type Stack } from './gear'
import { HEIGHT, type Grid } from './grid'
import type { News } from './net'
import { isOpen, MUZZLE_H } from './shot'
import { WALK_V, walk, type Walker } from './walk'

type Spot = readonly [x: number, z: number]
type Point = { x: number; y: number; z: number }

const [EAST, NORTH, SOUTH] = [Math.PI / 2, Math.PI, 0]
/** Where each is: at a post, looking that way, on the floor of a tower if it is one's; or on a round, from one place to the next and from the last to the first. */
export type Post = { at: Spot; faces: number; isUp?: true } | { round: readonly Spot[] }
export const POSTS: readonly Post[] = [
  { at: [497.4, 599.6], faces: NORTH },
  { at: [511.2, 602.4], faces: NORTH },
  { at: [450, 602], faces: NORTH, isUp: true },
  { at: [568, 602], faces: NORTH, isUp: true },
  { at: [450, 680], faces: SOUTH, isUp: true },
  { at: [568, 680], faces: SOUTH, isUp: true },
  { at: [478.6, 629.2], faces: EAST },
  { at: [509.2, 529], faces: NORTH },
  { at: [547.6, 569.8], faces: SOUTH },
  { round: [[505, 610], [505, 632], [524, 633], [566, 634], [566, 662], [506, 662]] },
  { round: [[490, 664], [454, 664], [454, 610], [490, 610]] },
  { round: [[514, 534], [540, 540], [560, 556], [539, 566], [512, 565], [484, 566], [456, 560], [456, 534], [476, 528.5], [500, 528.5]] },
]

type One = { p: Here; post: Post; /** On a round: which place is next, and since when they get no nearer to it. */ next: number; stuckS: number; restsUntil: number; looksUntil: number; looks: number; aimsUntil: number; strikeAt: number; lookAt: number; target: number | null; walker: Walker }
type Host = {
  grid: () => Grid
  rnd: () => number
  now: () => number
  /** Where on the land the players are; and those of them who stand on it. */
  whereabouts: () => { x: number; z: number }[]
  players: () => Here[]
  robots: () => ReadonlyMap<number, Point>
  make: (id: string, at: Point & { facing: number }, own: { health: number; pack: (Stack | null)[] }) => Here
  shoot: (p: Here, facing: number, rise: number) => void
  tell: (news: News) => void
}

/** They are there while someone is so near the fences, and gone once no one is so near (m). */
const COME_R = 90
const GO_R = 110
/** Higher than any ground there, and lower than a tower's floor. */
const UNDER_TOWERS_Y = 17
const HEALTH = 200
const GUN = 'ar15'
/** They fire at a robot so near the fences, and so far from themselves; from a tower, farther (m). */
const NEAR_FENCE_R = 8
const FIRE_R = 26
const TOWER_FIRE_R = 44
/** How often they look for one, and from one shot to the next (s); how far to either side it goes, at the most (rad). */
const LOOK_EVERY_S = 0.4
const EVERY_S = [0.9, 1.7] as const
const ERROR_RAD = 0.045
const AIMS_S = 1.2
/** Looking one way for so long, and on a round now and then standing still (s). */
const LOOKS_S = [3, 9] as const
const RESTS_S = [2, 7] as const
const LOOKS_ASIDE_RAD = 1.3
/** Someone so near is looked at (m). */
const NEAR_R = 3.2
const STROLL_K = 0.55
/** At a place of their round (m); getting no nearer to it, on to the next after so long (s). */
const THERE_R = 0.5
const STUCK_S = 1.5
const TURN_K = 5
/** Whoever has struck or fired is no longer let be by the robots for so long (s). */
export const SHELTER_LOST_S = 6

const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

export class Guards {
  all = new Map<string, One>()
  private time = 0

  constructor(private host: Host) {}

  private span = ([a, b]: readonly [number, number]) => a + this.host.rnd() * (b - a)

  tick(dt: number) {
    this.time += dt
    const r = this.all.size ? GO_R : COME_R
    const isSeen = this.host.whereabouts().some((p) => isInBase(p.x, p.z, r))
    if (!isSeen) return this.go()
    if (!this.all.size) this.come()
    const players = this.host.players()
    for (const o of this.all.values()) this.turn(o, players, dt)
  }

  private come() {
    const grid = this.host.grid()
    for (const [i, post] of POSTS.entries()) {
      const next = 'round' in post ? Math.floor(this.host.rnd() * post.round.length) : 0
      const [x, z] = 'round' in post ? post.round[next] : post.at
      // (The part of the land is not here yet: all of them come with it.)
      if (!grid.isKnown(x, z)) return this.go()
      const isUp = 'at' in post && post.isUp
      const y = grid.floorUnder(x, z, isUp ? HEIGHT : UNDER_TOWERS_Y)
      const faces = 'round' in post ? 0 : post.faces
      const gun = newStack(GUN, this.host.now())
      // (Nothing they have wears out, or is ever empty.)
      const p = this.host.make(`guard ${i}`, { x, y, z, facing: faces }, { health: HEALTH, pack: [{ ...gun, left: undefined, loaded: gunAt([gun], 0)!.holds }] })
      Object.assign(p, { isSafe: true, hasEndlessRounds: true })
      this.all.set(p.id, { p, post, next, stuckS: 0, restsUntil: 0, looksUntil: 0, looks: faces, aimsUntil: 0, strikeAt: 0, lookAt: this.host.rnd() * LOOK_EVERY_S, target: null, walker: { x, y, z, vy: 0, isGrounded: true, on: null } })
    }
  }
  private go() {
    for (const id of this.all.keys()) this.host.tell({ t: 'went', id })
    this.all.clear()
  }

  private turn(o: One, players: Here[], dt: number) {
    const { p } = o
    const { facing } = p
    if (this.time >= o.lookAt) (o.lookAt = this.time + LOOK_EVERY_S), (o.target = this.targetOf(o))
    const target = o.target === null ? undefined : this.host.robots().get(o.target)
    const way: { faces: number; to?: Spot } = target ? this.fires(o, target) : this.calm(o, players)
    this.walks(o, way, dt)
    p.facing = turnTo(p.facing, way.faces, 1 - Math.exp(-dt * TURN_K * (target ? 2 : 1)))
    if (Math.abs(p.facing - facing) > 0.01) p.isMoved = true
  }

  /** The nearest robot they may fire at, by its number. */
  private targetOf({ p, post }: One) {
    const isUp = 'at' in post && post.isUp
    let [near, best]: [number, number | null] = [isUp ? TOWER_FIRE_R : FIRE_R, null]
    for (const [id, z] of this.host.robots()) {
      const far = Math.hypot(z.x - p.x, z.z - p.z)
      if (far >= near || !isInBase(z.x, z.z, NEAR_FENCE_R) || !isOpen(this.host.grid(), { x: p.x, y: p.y + MUZZLE_H, z: p.z }, { x: z.x, y: z.y + 1, z: z.z })) continue
      ;[near, best] = [far, id]
    }
    return best
  }
  private fires(o: One, target: Point) {
    const { p } = o
    const [dx, dz] = [target.x - p.x, target.z - p.z]
    const faces = Math.atan2(dx, dz)
    // (First the gun is brought up.)
    if (this.time >= o.aimsUntil) o.strikeAt = Math.max(o.strikeAt, this.time + 0.35 + this.host.rnd() * 0.5)
    if (this.time >= o.aimsUntil - AIMS_S / 3) (o.aimsUntil = this.time + AIMS_S), this.host.tell({ t: 'aims', id: p.id, s: AIMS_S })
    if (this.time < o.strikeAt) return { faces }
    o.strikeAt = this.time + this.span(EVERY_S)
    p.facing = faces
    this.host.shoot(p, faces + (this.host.rnd() - this.host.rnd()) * ERROR_RAD, (target.y + 1 - p.y - MUZZLE_H) / Math.max(1, Math.hypot(dx, dz)))
    return { faces }
  }
  /** At their post, looking about; or on along their round. */
  private calm(o: One, players: Here[]): { faces: number; to?: Spot } {
    const { p, post } = o
    const near = players.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < NEAR_R && Math.abs(q.y - p.y) < 1.5)
    if (near) return { faces: Math.atan2(near.x - p.x, near.z - p.z) }
    if ('round' in post && this.time >= o.restsUntil) {
      const to = post.round[o.next]
      const [dx, dz] = [to[0] - p.x, to[1] - p.z]
      if (Math.hypot(dx, dz) > THERE_R && o.stuckS < STUCK_S) return { faces: Math.atan2(dx, dz), to }
      Object.assign(o, { next: (o.next + 1) % post.round.length, stuckS: 0, restsUntil: this.time + this.span(RESTS_S), looksUntil: 0, looks: p.facing })
    }
    if (this.time >= o.looksUntil) (o.looksUntil = this.time + this.span(LOOKS_S)), (o.looks = ('at' in post ? post.faces : p.facing) + (this.host.rnd() - 0.5) * LOOKS_ASIDE_RAD)
    return { faces: o.looks }
  }
  private walks(o: One, { to }: { to?: Spot }, dt: number) {
    const { p, walker } = o
    if (to) {
      const [dx, dz] = [to[0] - p.x, to[1] - p.z]
      const far = Math.hypot(dx, dz)
      Object.assign(walker, { x: p.x, z: p.z })
      walk(walker, dx / far, dz / far, false, false, dt, this.host.grid(), [], { gravity: 1, speed: STROLL_K })
      const left = Math.hypot(to[0] - walker.x, to[1] - walker.z)
      o.stuckS = far - left > WALK_V * STROLL_K * dt * 0.3 ? 0 : o.stuckS + dt
      Object.assign(p, { x: walker.x, y: walker.y, z: walker.z, fallFrom: walker.y, isMoved: true })
    }
    if (p.isMoving === !!to) return
    p.isMoving = !!to
    p.isMoved = true
  }
}
