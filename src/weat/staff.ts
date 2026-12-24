// Those who work in a shop that has its own to guard it (rooms.ts, `staff`), on the server: a few at a time, armed,
// each at a post of theirs and now and then at another. Whoever holds a gun where they will have none is told to put
// it away, with theirs held on them, and has the time to; who does not, or fires, or strikes one of them, is shot at,
// until they have put it away, are gone or have fallen. Each is one of the world's own people (game.ts `Here`), as
// those out of the cars are (folk.ts). None are kept.

import type { Worn } from './clothes'
import type { Here } from './game'
import { countOf, gunAt, newStack, NO_SLOT, type Stack } from './gear'
import type { Grid } from './grid'
import type { News } from './net'
import { numbers } from './numbers'
import { entryOf, originOf, wayToPoint, roomZoneAt, type Post, type RoomPlan, type Side } from './rooms'
import { isOpen, MUZZLE_H } from './shot'
import type { Sight } from './sight'
import { WALK, walk, type Walker } from './walk'

type Spot = { x: number; z: number }
type One = {
  p: Here
  /** Which of the room's posts is theirs now, and when they think of another, or look elsewhere. */
  post: number
  restsUntil: number
  looksUntil: number
  looks: number
  way: Spot[]
  thinkAt: number
  strikeAt: number
  /** So much later than it might be is their first shot, each another. */
  late: number
  /** Their gun is told to be held on someone until then. */
  aimsUntil: number
  walker: Walker
  /** Gone, once they have lain for so long. */
  goneAt: number
}
/** One who holds a gun where none is to be, or has harmed one of them: fired at from then on; `isHostile`: is fired at; not before then is it all forgotten; and since when they have had no gun in hand. */
type Watched = { firesAt: number; isHostile: boolean; hasHurt: boolean; angryUntil: number; calmSince: number | null }
/** Who works in a room now; `isThere`: someone is in it, and sees them. */
type Crew = { plan: RoomPlan; slot: number; shift: number; ids: string[]; /** Who has fallen, and when another comes in their place (ms). */ gone: Map<string, number>; isThere: boolean; watched: Map<string, Watched>; /** Who was where no gun is to be, a moment ago. */ were: Set<string> }

type Host = {
  grid: () => Grid
  /** What is seen in a room now, through its doors. */
  sight: (slot: number, plan: RoomPlan) => Sight
  rnd: () => number
  now: () => number
  /** Those who are up and in a room. */
  players: () => Here[]
  /** Whether a player lies in that room who has fallen there. */
  isSeenByFallen: (slot: number) => boolean
  planOf: (place: string) => RoomPlan
  make: (id: string, at: { x: number; y: number; z: number; facing: number }, inside: { place: string; slot: number }, own: { health: number; pack: (Stack | null)[]; worn: Worn }) => Here
  shoot: (p: Here, facing: number) => void
  reload: (p: Here) => void
  tell: (news: News) => void
}

/** Those who keep a shop, or a place of the alliance's (allianceGuards.ts): their health, from one shot to the next (s), and from how far they fire (m), from its towers farther. */
export const GUARDS = numbers('guards', {
  staffHealth: [1, 10_000, 'whole'],
  staffEveryLeastS: [0.1, 60],
  staffEveryMostS: [0.1, 60],
  staffFar: [1, 100],
  health: [1, 10_000, 'whole'],
  everyLeastS: [0.1, 60],
  everyMostS: [0.1, 60],
  far: [1, 100],
  towerFar: [1, 100],
})
/** What each has on, the best there is (clothes.ts): whoever brings them down has it, as worn as that has made it. */
const ARMOUR: Worn = { head: 'ballisticHelmet', vest: 'plateCarrier' }
const GUN = 'pistol'
const ROUNDS_MOST = 60
/** Of one who has fallen: how much of all it lasts their gun still has (a share), and so many rounds. */
const GUN_LEFT = [0.15, 0.45] as const
const ROUNDS_LEFT = [4, 13] as const
/** Others work there after so long (ms); one who fell is replaced after so long (ms), and lies there for so long (s). */
const SHIFT_MS = 3_600_000
const REPLACED_MS = 300_000
const LIE_S = 45
/** Told to put a gun away, one has so long; and longer with one already in hand as they come in (s). */
const GRACE_S = 2.5
const GRACE_IN_S = 4
/** One who has harmed them is fired at so soon; who has only fired there, is again at peace no sooner than after so long; the guns go down so long after the last was put away (s). */
const STRUCK_S = 0.5
const FIRED_S = 6
const CALM_S = 3
/** Who has harmed them and got away is known again for so long (ms). */
const GRUDGE_MS = 600_000
/** From one shot to the next (s); and how far to either side it goes, at the most (rad). */
const ERROR_RAD = 0.19
/** They do not all begin at once (s). */
const LATE_S = [0.4, 2.2] as const
/** They fire from so far, and no nearer than they see. */
const AIMS_S = 1.2
/** At a post for so long (s), and looking one way. */
const REST_S = [14, 50] as const
const LOOK_S = [2.5, 8] as const
/** Someone so near is looked at. */
const NEAR_R = 3.4
const STROLL_K = 0.62
const RUSH_K = 0.72
const THINK_S = 0.6
/** Two of them keep so far apart (m). */
const APART = 0.7
const TURN_K = 7
/** So many are always behind the counter. */
const AT_COUNTER = 2

const FACING: Record<Side, number> = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 }
const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

export class Staff {
  all = new Map<string, One>()
  private crews = new Map<string, Crew>()
  private grudges = new Map<string, { place: string; until: number }>()
  private time = 0

  constructor(private host: Host) {}

  /** Those of a room who are up. */
  private upIn = (slot: number) => [...this.all.values()].filter((o) => o.p.inside!.slot === slot && !o.p.isDown)
  private span = ([a, b]: readonly [number, number]) => a + this.host.rnd() * (b - a)
  private isGunFree = ({ plan, slot }: Crew, p: Here) => roomZoneAt(plan, slot, p) === plan.staff!.zone
  private placeOf = ({ plan, slot }: Crew, { x, z }: Post): Spot => ({ x: originOf(slot).x + x, z: originOf(slot).z + z })

  /** Whom a shot of theirs, or one at them, may strike: they, those who are fired at; those, them. */
  foesOf(by: Here): Here[] {
    const crew = by.inside && this.crews.get(by.inside.place)
    if (!crew) return []
    return this.all.has(by.id) ? this.host.players().filter((p) => p.inside!.slot === crew.slot && crew.watched.get(p.id)?.isHostile) : this.upIn(crew.slot).map((o) => o.p)
  }
  /** Why they sell nothing to someone now; null: they do. */
  refuses(p: Here) {
    const crew = p.inside && this.crews.get(p.inside.place)
    if (!crew) return null
    return crew.watched.has(p.id) ? 'weat.no.staffRefuses' as const : this.upIn(crew.slot).length ? null : 'weat.no.noStaff' as const
  }

  /** What one who has fallen had with them, but for what they wore. */
  leaves({ pack: [gun] }: Here): Stack[] {
    const left = Math.max(1, Math.round(gun!.left! * this.span(GUN_LEFT)))
    return [{ ...gun!, left }, newStack('pistolRounds', this.host.now(), Math.floor(this.span(ROUNDS_LEFT)))]
  }

  tick(dt: number) {
    this.time += dt
    const players = this.host.players()
    const places = new Map(players.map((p) => [p.inside!.place, p.inside!.slot]))
    for (const [place, slot] of places) if (this.host.planOf(place).staff) this.come(place, slot)
    for (const [place, crew] of this.crews) {
      if (!crew.isThere) continue
      const here = players.filter((p) => p.inside!.slot === crew.slot)
      if (!here.length && !this.host.isSeenByFallen(crew.slot)) this.leave(place, crew)
      else this.guard(place, crew, here), this.replace(place, crew)
    }
    for (const o of [...this.all.values()]) {
      const crew = this.crews.get(o.p.inside!.place)!
      if (o.p.isDown) this.lies(o, crew)
      else this.turn(o, crew, players, dt)
    }
  }

  /** Someone comes into the room: those who work there now are at their posts. */
  private come(place: string, slot: number) {
    const shift = Math.floor(this.host.now() / SHIFT_MS)
    let crew = this.crews.get(place)
    if (crew?.isThere) return
    const plan = this.host.planOf(place)
    if (!crew || crew.shift !== shift) {
      const [least, most] = plan.staff!.n
      const n = least + Math.floor(this.host.rnd() * (most - least + 1))
      crew = { plan, slot, shift, ids: Array.from({ length: n }, (_, i) => `staff ${place} ${shift}-${i}`), gone: new Map(), isThere: false, watched: new Map(), were: new Set() }
      this.crews.set(place, crew)
    }
    crew.isThere = true
    for (const [id, at] of crew.gone) if (this.host.now() >= at) crew.gone.delete(id)
    for (const [i, id] of crew.ids.entries()) if (!crew.gone.has(id)) this.add(place, crew, id, this.freePost(crew, i < AT_COUNTER))
  }
  private freePost(crew: Crew, isAtCounter = false) {
    const taken = new Set(this.upIn(crew.slot).map((o) => o.post))
    const free = crew.plan.staff!.posts.flatMap((post, i) => (taken.has(i) || (isAtCounter && !post.isAtCounter) ? [] : [i]))
    return free[Math.floor(this.host.rnd() * free.length)] ?? 0
  }
  /** `at`: where they come in, on the way to their post; none: they are at it. */
  private add(place: string, crew: Crew, id: string, post: number, at?: { x: number; y: number; z: number; facing: number }) {
    const own = crew.plan.staff!.posts[post]
    const there = at ?? { ...this.placeOf(crew, own), y: entryOf(crew.plan, crew.slot).y, facing: FACING[own.faces] }
    const gun = newStack(GUN, this.host.now())
    const p = this.host.make(id, there, { place, slot: crew.slot }, { health: GUARDS.staffHealth, pack: [{ ...gun, loaded: gunAt([gun], 0)!.holds }, null], worn: { ...ARMOUR } })
    this.all.set(id, { p, post, restsUntil: this.time + this.span(REST_S), looksUntil: 0, looks: there.facing, way: at ? (wayToPoint(crew.plan, crew.slot, there, this.placeOf(crew, own)) ?? []) : [], thinkAt: 0, strikeAt: 0, late: this.span(LATE_S), aimsUntil: 0, walker: { x: there.x, y: there.y, z: there.z, vy: 0, isGrounded: true, on: null }, goneAt: Infinity })
  }
  private drop(o: One) {
    this.all.delete(o.p.id)
    this.host.tell({ t: 'went', id: o.p.id })
  }
  /** No one is left in the room: nor are they to be seen. */
  private leave(place: string, crew: Crew) {
    for (const o of this.all.values()) if (o.p.inside!.slot === crew.slot) this.drop(o)
    for (const id of crew.watched.keys()) this.gets(place, crew, id)
    crew.isThere = false
    crew.were.clear()
  }
  /** Someone they watch is no longer in the room: who has harmed them is known for a while. */
  private gets(place: string, crew: Crew, id: string) {
    if (crew.watched.get(id)?.hasHurt) this.grudges.set(id, { place, until: this.host.now() + GRUDGE_MS })
    crew.watched.delete(id)
  }
  /** One has fallen: whoever did it is even with them. */
  fell(id: string) {
    this.grudges.delete(id)
    for (const crew of this.crews.values()) crew.watched.delete(id), crew.were.delete(id)
  }
  private replace(place: string, crew: Crew) {
    if (crew.watched.size) return
    for (const [id, at] of crew.gone) if (this.host.now() >= at) crew.gone.delete(id), this.add(place, crew, id, this.freePost(crew), entryOf(crew.plan, crew.slot))
  }
  private lies(o: One, crew: Crew) {
    if (o.goneAt === Infinity) (o.goneAt = this.time + LIE_S), crew.gone.set(o.p.id, this.host.now() + REPLACED_MS)
    if (this.time >= o.goneAt) this.drop(o)
  }

  // ── Who holds a gun ──

  private says(crew: Crew, to: Here, what: Extract<News, { t: 'says' }>['what']) {
    const [near] = this.upIn(crew.slot).sort((a, b) => Math.hypot(a.p.x - to.x, a.p.z - to.z) - Math.hypot(b.p.x - to.x, b.p.z - to.z))
    if (near) this.host.tell({ t: 'says', id: near.p.id, what })
  }
  private guard(place: string, crew: Crew, here: Here[]) {
    for (const id of [...crew.watched.keys()]) if (!here.some((p) => p.id === id)) this.gets(place, crew, id)
    for (const p of here) {
      // (On their way in or out, they are let be.)
      if (p.passing) continue
      const isThere = this.isGunFree(crew, p)
      const isArmed = isThere && !!gunAt(p.pack, p.hand)
      const grudge = this.grudges.get(p.id)
      let w = crew.watched.get(p.id)
      if (!w && grudge?.place === place && isThere) {
        this.grudges.delete(p.id)
        if (this.host.now() < grudge.until) this.watch(crew, p, GRACE_S).hasHurt = true, this.says(crew, p, 'getOut')
      } else if (!w && isArmed) this.watch(crew, p, crew.were.has(p.id) ? GRACE_S : GRACE_IN_S), this.says(crew, p, 'putAway')
      if (isThere) crew.were.add(p.id)
      else crew.were.delete(p.id)
      w = crew.watched.get(p.id)
      if (!w) continue
      if (isArmed || w.hasHurt || this.time < w.angryUntil) {
        w.calmSince = null
        if (this.time >= w.firesAt) w.isHostile = true
        continue
      }
      w.isHostile = false
      w.calmSince ??= this.time
      if (this.time < w.calmSince + CALM_S) continue
      crew.watched.delete(p.id)
      this.says(crew, p, 'thanks')
    }
  }
  private watch(crew: Crew, p: Here, graceS: number) {
    const w: Watched = { firesAt: this.time + graceS, isHostile: false, hasHurt: false, angryUntil: 0, calmSince: null }
    crew.watched.set(p.id, w)
    return w
  }
  /** Fired at, or struck: by whom. */
  private angers(by: Here, isHurt: boolean) {
    const crew = by.inside && this.crews.get(by.inside.place)
    if (!crew?.isThere || by.isFolk) return
    const w = crew.watched.get(by.id) ?? this.watch(crew, by, STRUCK_S)
    w.firesAt = Math.min(w.firesAt, this.time + STRUCK_S)
    w.angryUntil = this.time + FIRED_S
    w.hasHurt ||= isHurt
  }
  struck = (by: Here) => this.angers(by, true)
  /** A shot by someone in the room, where no gun is to be. */
  heard(by: Here) {
    const crew = by.inside && this.crews.get(by.inside.place)
    if (crew && this.isGunFree(crew, by)) this.angers(by, false)
  }

  // ── What each does ──

  private turn(o: One, crew: Crew, players: Here[], dt: number) {
    const { p } = o
    const farOf = (q: Spot) => Math.hypot(q.x - p.x, q.z - p.z)
    const watched = players.filter((q) => q.inside!.slot === crew.slot && crew.watched.has(q.id)).sort((a, b) => +crew.watched.get(b.id)!.isHostile - +crew.watched.get(a.id)!.isHostile || farOf(a) - farOf(b))
    const target = watched[0]
    const hand = target ? 0 : NO_SLOT
    if (p.hand !== hand) {
      Object.assign(p, { hand, reload: null })
      this.host.tell({ t: 'holds', id: p.id, kind: target ? GUN : null })
      if (!target) o.way = this.wayBack(o, crew)
    }
    const { facing } = p
    const goes = target ? this.after(o, crew, target) : this.calm(o, crew, players)
    this.goOn(o, crew, goes, dt)
    if (goes.faces !== undefined) p.facing = turnTo(p.facing, goes.faces, 1 - Math.exp(-dt * TURN_K * (target ? 2 : 1)))
    if (Math.abs(p.facing - facing) > 0.01) p.isMoved = true
  }
  private wayBack = (o: One, crew: Crew) => wayToPoint(crew.plan, crew.slot, o.p, this.placeOf(crew, crew.plan.staff!.posts[o.post])) ?? []

  /** A gun held on someone, and fired once they are to be; to where they are seen, if they are to be fired at. */
  private after(o: One, crew: Crew, target: Here): { k?: number; faces?: number } {
    const { p } = o
    const { isHostile } = crew.watched.get(target.id)!
    const faces = Math.atan2(target.x - p.x, target.z - p.z)
    const far = Math.hypot(target.x - p.x, target.z - p.z)
    const isSeen = far < GUARDS.staffFar && isOpen(this.host.sight(crew.slot, crew.plan), { x: p.x, y: p.y + MUZZLE_H, z: p.z }, { x: target.x, y: target.y + 1.1, z: target.z })
    if (!isSeen && isHostile) {
      if (this.time >= o.thinkAt) (o.thinkAt = this.time + THINK_S), (o.way = wayToPoint(crew.plan, crew.slot, p, target) ?? [])
      if (o.way.length) return { k: WALK.runTimes * RUSH_K }
    } else o.way = []
    if (this.time >= o.aimsUntil - AIMS_S / 3 && !p.reload) (o.aimsUntil = this.time + AIMS_S), this.host.tell({ t: 'aims', id: p.id, s: AIMS_S })
    if (!isHostile) o.strikeAt = this.time + o.late
    if (!isHostile || !isSeen || p.reload || this.time < o.strikeAt) return { faces }
    const gun = p.pack[0]!
    // (They never run out: what is in the pack is for the gun to be filled from.)
    const { ammo } = gunAt(p.pack, 0)!
    if (!countOf(p.pack, ammo)) p.pack[1] = newStack(ammo, this.host.now(), ROUNDS_MOST)
    if (!gun.loaded) return this.host.reload(p), { faces }
    o.strikeAt = this.time + this.span([GUARDS.staffEveryLeastS, GUARDS.staffEveryMostS])
    p.facing = faces
    this.host.shoot(p, faces + (this.host.rnd() - this.host.rnd()) * ERROR_RAD)
    return { faces }
  }
  /** At their post, or on the way to it; now and then to another. */
  private calm(o: One, crew: Crew, players: Here[]): { k?: number; faces?: number } {
    const { p } = o
    if (o.way.length) return { k: STROLL_K }
    if (this.time >= o.restsUntil) {
      o.restsUntil = this.time + this.span(REST_S)
      const { posts } = crew.plan.staff!
      const isNeeded = !!posts[o.post].isAtCounter && this.upIn(crew.slot).filter((q) => posts[q.post].isAtCounter).length <= AT_COUNTER
      o.post = this.freePost(crew, isNeeded)
      o.way = this.wayBack(o, crew)
      return {}
    }
    const ahead = FACING[crew.plan.staff!.posts[o.post].faces]
    const near = players.filter((q) => q.inside!.slot === crew.slot && Math.hypot(q.x - p.x, q.z - p.z) < NEAR_R)[0]
    if (near) return { faces: Math.atan2(near.x - p.x, near.z - p.z) }
    if (this.time >= o.looksUntil) (o.looksUntil = this.time + this.span(LOOK_S)), (o.looks = ahead + (this.host.rnd() - 0.5) * 1.5)
    return { faces: o.looks }
  }
  /** On along their way, if they go anywhere, and clear of one another. */
  private goOn(o: One, crew: Crew, { k }: { k?: number }, dt: number) {
    const { p, walker } = o
    const [x, z] = [p.x, p.z]
    Object.assign(walker, { x, z })
    let [dx, dz] = [0, 0]
    if (k !== undefined) {
      while (o.way.length && Math.hypot(o.way[0].x - x, o.way[0].z - z) < Math.max(0.12, WALK.v * k * dt * 0.6)) o.way.shift()
      if (o.way.length) {
        const far = Math.hypot(o.way[0].x - x, o.way[0].z - z)
        ;[dx, dz] = [(o.way[0].x - x) / far, (o.way[0].z - z) / far]
        p.facing = turnTo(p.facing, Math.atan2(dx, dz), 1 - Math.exp(-dt * TURN_K * 1.6))
      }
    }
    for (const q of this.upIn(crew.slot)) {
      const far = Math.hypot(q.p.x - x, q.p.z - z)
      if (q === o || far > APART) continue
      const [ux, uz] = far > 0.01 ? [(x - q.p.x) / far, (z - q.p.z) / far] : [Math.sin(o.post), Math.cos(o.post)]
      ;(dx += ux * (1 - far / APART)), (dz += uz * (1 - far / APART))
    }
    const v = Math.hypot(dx, dz)
    if (v > 0.05) walk(walker, dx / v, dz / v, false, false, dt, this.host.grid(), [], { gravity: 1, speed: (k ?? STROLL_K) * Math.min(1, v) })
    const went = Math.hypot(walker.x - x, walker.z - z)
    const isMoving = went > 0.004
    if (isMoving || p.isMoving !== isMoving) p.isMoved = true
    Object.assign(p, { x: walker.x, z: walker.z, fallFrom: p.y, isMoving, isRunning: isMoving && (k ?? 0) > 1 })
  }
}
