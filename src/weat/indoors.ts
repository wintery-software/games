// Who is in which room behind the map's doors (rooms.ts), on the server: in and out, the robots in them, and what is
// kept of each room. Part of the world (game.ts), which asks it.

import type { Key, SaidArgs } from '../i18n/keys'
import type { GoalId } from './alliance'
import { doorAt, doorsOf, outOf, type Door } from './doors'
import { giverOf } from './errands'
import type { Here } from './game'
import { CHUNK, cornerOf, isAmongRooms, SQUARES, type Grid } from './grid'
import type { From, Horde } from './horde'
import { isOpenAt } from './hours'
import type { Land } from './land'
import type { Mood } from './mutter'
import type { FromWorld, Inside, News } from './net'
import type { CoinsBy } from './notes'
import { comeOut, gateOf, goIn, leaveRoom, roomGate, type Way } from './passage'
import { isInArea } from './places'
import { ROOM_ACTS } from './roomActs'
import type { Paper, PaperInfo } from './range'
import { cellsFarIn, entryOf, FLOOR_Y, isInUse, isLeaving, originOf, roomChunk, slotAt, type Fixture, type Place, type RoomAt, type RoomPlan } from './rooms'
import { PLACES, placeOfId, planOf } from './rooms/all'
import type { Rest } from './spots'
import type { Surgery } from './medical'
import { talkSaid } from './talk'
import { trunkNear, trunksPlace } from './trunks'
import { pick, type RobotKind } from './robots'
import { zoneAt, type ZoneId } from './zones'

export type InRoom = RoomAt & { /** Where they stand once out of it again. */ out: { x: number; y: number; z: number; facing: number }; /** The door they came in by (one of `doors`): they go out by it again. */ door?: number }
/** On their way through a door (passage.ts), or between the two sides of it (`away`: page and lift show them the way): until when at the latest; and whether nothing harms them the while. */
export type Passing = { way: Way | 'away'; until: number; isGuarded: boolean; door?: number }
/** As it is kept: where in the room, from its corner. */
export type KeptIn = { place: string; x: number; y: number; z: number }

const round = (v: number) => Math.round(v * 1000) / 1000
/** What one is served with at a shop, in its hours alone (hours.ts). */
const SERVED: ReadonlySet<string> = new Set(['shop', 'treat', 'surgery'])

/** The page may be so far from where the server has it (m). */
const SLACK = 1
/** Come in or out by the door, one is let be by the robots for so long (s). */
const COME_SPARED_S = 3
/** Down from a home one rides the lift (ride.ts), until the page says they are out of it, or for so long at the most (s). */
const RIDE_MOST_S = 12
const AWAY_MOST_S = 6
/** So long is a page given to show them come into a room; and it may be so far ahead of the server at the end of a way (s). */
const ARRIVE_MOST_S = 2.5
const EARLY_S = 0.35
/** Nothing harms them as they go through: so many times one after another, each to be had again after so long (s). (Through a door over and over, one is safe no more.) */
export const GUARDS_MOST = 2
export const GUARD_AGAIN_S = 8
/** A room has all its robots again so long after it last had (s), once no one is in it; and none is so near its door (cells). */
const HAUNT_AGAIN_S = 1200
const HAUNT_FAR = 5

type Host = {
  grid: () => Grid
  horde: () => Horde
  levelIn: (zone: ZoneId) => number
  players: Map<string, Here>
  /** What lies on the ground, each since when. */
  drops: Map<number, { x: number; z: number; laidAt: number }>
  time: () => number
  now: () => number
  rnd: () => number
  luck: () => number
  /** Put somewhere at once, and told of it. */
  tell: (news: News) => void
  place: (p: Here, at: { x: number; y: number; z: number; facing: number }, inside: InRoom | null) => void
  no: <K extends Key>(p: Here, key: K, ...values: SaidArgs<K>) => void
  say: (p: Here, msg: FromWorld) => void
  packNew: (p: Here) => void
  ownNew: (p: Here) => void
  earn: (p: Here, coins: number, by: CoinsBy) => void
  spent: (p: Here, coins: number, by: CoinsBy) => void
  contribute: (p: Here, goal: GoalId, points: number) => void
  dailyMost: () => number
  mark: (p: Here, at: { x: number; z: number } | null) => void
  tellStamina: (p: Here) => void
  strain: (p: Here, n: number) => void
  rest: (p: Here, fixture: string, how: Rest) => void
  operate: (p: Here, what: Surgery) => void
  /** What is kept of a room has changed. */
  keep: (place: string) => void
  /** Why nothing is sold to them now, if nothing is (staff.ts). */
  refuses: (p: Here) => 'weat.no.staffRefuses' | 'weat.no.noStaff' | null
  /** The papers of a room's range, and the one before them there made otherwise (range.ts). */
  papersIn: (slot: number) => PaperInfo[]
  paper: (p: Here, to: Partial<Paper>) => void
  /** No one is in a room any more. */
  left: (slot: number) => void
}

export class Indoors {
  doors: Door[]
  readonly states = new Map<string, Record<string, unknown>>()
  /** The places of the rooms that are one player's. */
  private slots = new Map<number, { place: string; id: string }>()
  /** The robots of the rooms no one is in, as they were left; and when each room last had all of its own. */
  private asleep = new Map<string, ({ kind: RobotKind; x: number; z: number } & From)[]>()
  private hauntedAt = new Map<string, number>()

  constructor(
    land: Land,
    private host: Host,
  ) {
    this.doors = doorsOf(land, PLACES)
  }

  /** Where one stands before each way into the building over a point of the land, the nearest first; none: it has no room. */
  outsNear = (at: { x: number; z: number }) => {
    const farOf = (p: { x: number; z: number }) => Math.hypot(p.x - at.x, p.z - at.z)
    const ways = this.doors.filter((d) => {
      const { area } = placeOfId(d.place)!
      return !!area && isInArea(area, at.x, at.z)
    })
    return ways.flatMap((d) => outOf(this.host.grid(), d) ?? []).sort((a, b) => farOf(a) - farOf(b))
  }

  planFor = (p: Here): RoomPlan | null => (p.inside && !p.isDown ? planOf(p.inside.place) : null)
  /** For the page. */
  infoOf = ({ inside: r }: Here): Inside['room'] => {
    if (!r) return null
    const papers = this.host.papersIn(r.slot)
    return { place: r.place, slot: r.slot, out: { x: r.out.x, z: r.out.z }, ...(papers.length && { papers }) }
  }
  keptOf(p: Here): KeptIn | undefined {
    if (!p.inside || p.isDown) return undefined
    const { x, z } = originOf(p.inside.slot)
    return { place: p.inside.place, x: p.x - x, y: p.y - FLOOR_Y, z: p.z - z }
  }

  /** The cells of a square past the land's edge; null where there is no room. */
  chunk(c: number): Uint16Array | null {
    const [x, z] = cornerOf(c)
    if (!isAmongRooms(x, z)) return null
    const slot = slotAt(x + CHUNK / 2, z + CHUNK / 2)
    const plan = planOf(PLACES[slot]?.id ?? this.slots.get(slot)?.place ?? '')
    return plan ? roomChunk(plan, slot, c) : null
  }

  private slotFor(place: string, p: Here) {
    if (!planOf(place).isPrivate) return PLACES.findIndex((q) => q.id === place)
    let slot = PLACES.length
    while (this.slots.has(slot) && this.slots.get(slot)!.id !== p.id) slot++
    this.slots.set(slot, { place, id: p.id })
    return slot
  }
  private othersIn = (slot: number, p: Here) => [...this.host.players.values()].some((q) => q !== p && q.inside?.slot === slot)

  /** In at the door they are at. */
  enter(p: Here) {
    const door = !p.inside && !p.passing && doorAt(this.doors, p, SLACK)
    if (!door) return
    const plan = planOf(door.place)
    if (plan.isPrivate && !p.flat) return this.host.no(p, 'weat.no.noHome')
    if (!isOpenAt(door.place, this.host.now())) return this.host.no(p, 'weat.no.closed')
    this.pass(p, 'in', goIn(gateOf(door), p).takes, this.guard(p), this.doors.indexOf(door))
  }
  /** Whether nothing harms them on a way they begin now. */
  private guard(p: Here) {
    const time = this.host.time()
    const n = Math.min(GUARDS_MOST, p.guards.n + (time - p.guards.at) / GUARD_AGAIN_S)
    const isGuarded = n >= 1
    p.guards = { n: isGuarded ? n - 1 : n, at: time }
    return isGuarded
  }
  private pass(p: Here, way: Way, s: number, isGuarded: boolean, door?: number) {
    p.passing = { way, until: this.host.time() + s, isGuarded, door }
    this.tell(p, way, door)
  }
  private tell(p: Here, way: Way, door?: number) {
    this.host.tell({ t: 'passes', id: p.id, way, ...(p.inside ? { slot: p.inside.slot } : { door }), from: [round(p.x), round(p.z)] })
  }
  /** On with whoever is on their way through a door. */
  turn(p: Here) {
    const { passing } = p
    if (!passing) return
    const time = this.host.time()
    if (p.isDown) p.passing = null
    else if (time >= passing.until) this.passed(p, passing)
  }
  /** At the end of a way, or of a part of it. */
  private passed(p: Here, { way, isGuarded, door }: Passing) {
    const time = this.host.time()
    p.passing = null
    if (way === 'in') {
      const d = this.doors[door!]
      if (!d) return
      this.put(p, d.place, outOf(this.host.grid(), d) ?? { x: p.x, y: p.y, z: p.z, facing: Math.atan2(d.nx, d.nz) }, undefined, door)
      p.passing = { way: 'arrive', until: time + ARRIVE_MOST_S, isGuarded }
      this.tell(p, 'arrive')
    } else if (way === 'leave') this.putOut(p, isGuarded)
    else if (way === 'away') this.alight(p, { isGuarded, door })
    if (!isGuarded) p.sparedUntil = Math.min(p.sparedUntil, time)
  }
  /** Something they say while on their way: whether it is heard. (Their page may be at its end a little sooner.) */
  hears(p: Here) {
    const { passing } = p
    if (!passing) return true
    if (passing.way !== 'arrive' && (passing.way !== 'out' || this.host.time() < passing.until - EARLY_S)) return false
    p.passing = null
    return true
  }
  /** The flats at whose door they are are where they live from now on. */
  claim(p: Here) {
    const door = !p.inside && !p.flat && doorAt(this.doors, p, SLACK)
    if (!door || !planOf(door.place).isPrivate) return
    p.flat = door.place
    this.host.ownNew(p)
    this.enter(p)
  }
  /** Come back to where they were when they went, if that was a room. */
  back(p: Here, kept: KeptIn | undefined) {
    if (!kept || !planOf(kept.place)) return
    this.put(p, kept.place, { x: p.x, y: p.y, z: p.z, facing: p.facing }, kept)
  }
  private put(p: Here, place: string, out: InRoom['out'], at?: KeptIn, door?: number) {
    const slot = this.slotFor(place, p)
    const plan = planOf(place)
    const { x, z } = originOf(slot)
    const entry = entryOf(plan, slot)
    const isKeptGood = at && !this.host.grid().isBlocked(x + at.x - 0.2, FLOOR_Y, z + at.z - 0.2, x + at.x + 0.2, FLOOR_Y + 1.7, z + at.z + 0.2)
    if (!this.othersIn(slot, p)) this.wake(placeOfId(place)!, plan, slot, zoneAt(out.x, out.z))
    this.host.place(p, isKeptGood ? { x: x + at.x, y: FLOOR_Y, z: z + at.z, facing: p.facing } : entry, { place, slot, out, door })
    if (!at) p.sparedUntil = this.host.time() + COME_SPARED_S
  }
  /** Out by the door, to where they came in from. */
  leave(p: Here) {
    if (!p.inside || (p.passing && p.passing.way !== 'arrive')) return
    const { place, slot } = p.inside
    const plan = planOf(place)
    if (!isLeaving(plan, slot, p, SLACK)) return
    this.pass(p, 'leave', leaveRoom(roomGate(plan, slot), p).takes, this.guard(p))
  }
  private putOut(p: Here, isGuarded: boolean) {
    const { place, out, door } = p.inside!
    this.host.place(p, out, null)
    p.rideUntil = this.host.time() + (planOf(place).isPrivate ? RIDE_MOST_S : AWAY_MOST_S)
    const by = this.doors[door ?? -1] ?? doorAt(this.doors, out)
    p.passing = { way: 'away', until: p.rideUntil, isGuarded, door: by ? this.doors.indexOf(by) : undefined }
  }
  /** Their page has them at the door they come out by (out of the lift, where there is one): out they walk, and are let be a while. */
  alight(p: Here, { isGuarded, door }: Pick<Passing, 'isGuarded' | 'door'> = p.passing ?? { isGuarded: true }) {
    p.rideUntil = 0
    p.passing = null
    p.isMoved = true
    const d = this.doors[door ?? -1]
    if (d) this.pass(p, 'out', comeOut(gateOf(d), p).takes, isGuarded, door)
    if (isGuarded) p.sparedUntil = (p.passing as Passing | null ?? { until: this.host.time() }).until + COME_SPARED_S
  }
  /** They are in it no more, however they went. */
  gone(p: Here, { place, slot }: RoomAt) {
    if (this.othersIn(slot, p)) return
    this.host.left(slot)
    this.slots.delete(slot)
    const { x, z } = originOf(slot)
    const robots = this.host.horde().clearIf((q) => isAmongRooms(q.x, q.z) && slotAt(q.x, q.z) === slot)
    this.asleep.set(place, robots.map((q) => ({ kind: q.kind, level: q.level, zone: q.zone, x: q.x - x, z: q.z - z })))
    // (What was laid down in a room of one's own is not for the next to have it.)
    if (planOf(place).isPrivate) for (const d of this.host.drops.values()) if (isAmongRooms(d.x, d.z) && slotAt(d.x, d.z) === slot) d.laidAt = 0
    this.host.grid().free((c) => c >= SQUARES && slotAt(cornerOf(c)[0], cornerOf(c)[1]) === slot)
  }
  private wake({ id, haunt }: Place, plan: RoomPlan, slot: number, zone: ZoneId | null) {
    if (!haunt) return
    const { rnd, time } = this.host
    const { x, z } = originOf(slot)
    let all = this.asleep.get(id) ?? []
    if (time() - (this.hauntedAt.get(id) ?? -Infinity) > HAUNT_AGAIN_S) {
      this.hauntedAt.set(id, time())
      const cells = cellsFarIn(plan, HAUNT_FAR)
      const n = haunt.n[0] + Math.floor(rnd() * (haunt.n[1] - haunt.n[0] + 1))
      all = Array.from({ length: Math.min(n, cells.length) }, () => {
        const [[cx, cz]] = cells.splice(Math.floor(rnd() * cells.length), 1)
        return { kind: pick(haunt.kinds, rnd), level: zone ? this.host.levelIn(zone) : 1, zone, x: cx + 0.5, z: cz + 0.5 }
      })
    }
    for (const one of all) this.host.horde().add(one.kind, x + one.x, FLOOR_Y, z + one.z, one)
    this.asleep.delete(id)
  }

  /** The thing they are at, by its id, and what it is kept with: one of the room's, or out on the land a wreck's trunk. */
  private thingAt(p: Here, id: unknown): { fixture: Fixture; place: Pick<Place, 'id'> } | null {
    if (p.isDown) return null
    if (!p.inside) {
      const trunk = typeof id === 'string' && trunkNear(this.host.grid(), p, id, SLACK)?.trunk
      return trunk ? { fixture: trunk, place: { id: trunksPlace(trunk) } } : null
    }
    const plan = planOf(p.inside.place)
    const fixture = plan.fixtures.find((f) => f.id === id)
    return fixture && isInUse(plan, p.inside.slot, p, fixture, SLACK) ? { fixture, place: placeOfId(p.inside.place)! } : null
  }
  /** Something done with the thing they are at. */
  act(p: Here, id: unknown, ask: unknown) {
    const at = this.thingAt(p, id)
    if (!at) return
    const { fixture, place } = at
    const { host } = this
    const refused = fixture.does === 'shop' && host.refuses(p)
    if (refused) {
      if (refused === 'weat.no.staffRefuses') this.talks(p, fixture, place, 'refuses')
      return host.no(p, refused)
    }
    // (Whoever is still in as it shuts is served no more; what is of the talk, or their own work, goes on.)
    if (SERVED.has(fixture.does ?? '') && (ask as { talks?: unknown } | null)?.talks !== true && !isOpenAt(place.id, host.now())) {
      this.talks(p, fixture, place, 'refuses')
      return host.no(p, 'weat.no.closed')
    }
    const state = this.states.get(place.id) ?? {}
    this.states.set(place.id, state)
    const asked = ask && typeof ask === 'object' ? (ask as Record<string, unknown>) : {}
    const does = fixture.giver && asked.talks === true ? 'talk' : fixture.does
    // (What they say to it: to one who comes, asked for nothing yet; that it will not be; or that it is settled.)
    let mood: Mood | null = ask === undefined || (does === 'talk' && Object.keys(asked).length === 1) ? 'greets' : null
    const settled = () => void (mood ??= 'thanks')
    if (does) ROOM_ACTS[does]?.(p, asked, {
      time: host.time(),
      now: host.now(),
      rnd: host.rnd,
      luck: host.luck(),
      place,
      fixture,
      packNew: () => (settled(), host.packNew(p)),
      ownNew: () => (settled(), host.ownNew(p)),
      earn: (coins, by) => host.earn(p, coins, by),
      spent: (coins, by) => host.spent(p, coins, by),
      contribute: (goal, points) => host.contribute(p, goal, points),
      dailyMost: host.dailyMost(),
      mark: (at) => host.mark(p, at),
      tellStamina: () => host.tellStamina(p),
      strain: (n) => host.strain(p, n),
      rest: (how) => host.rest(p, fixture.id, how),
      operate: (what) => host.operate(p, what),
      no: (key, ...values) => ((mood = 'refuses'), host.no(p, key, ...values)),
      show: (what) => host.say(p, { t: 'shows', fixture: fixture.id, what }),
      paper: (to) => host.paper(p, to),
      state,
      stateNew: () => host.keep(place.id),
    })
    if (mood) this.talks(p, fixture, place, mood, does === 'talk')
  }
  /** Whoever is there says something to them, if anyone is: heard by all in the room. `isTold`: it is there to be read, too. */
  private talks(p: Here, fixture: Fixture, place: Pick<Place, 'id'>, mood: Mood, isTold = false) {
    if (!fixture.giver || !p.inside) return
    const said = isTold && mood !== 'refuses' ? talkSaid(giverOf(place.id, fixture), p.id, { ...p, errand: p.errand ?? null, job: p.job ?? null }, this.host.now(), this.host.dailyMost()) : undefined
    this.host.tell({ t: 'talks', slot: p.inside.slot, fixture: fixture.id, to: p.id, mood: mood === 'greets' && said === 'weat.talk.asks' ? 'asks' : mood, said })
  }
}
