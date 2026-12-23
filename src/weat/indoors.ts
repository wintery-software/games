// Who is in which room behind the map's doors (rooms.ts), on the server: in and out, the zombies in them, and what is
// kept of each room. Part of the world (game.ts), which asks it.

import { doorAt, doorsOf, outOf, type Door } from './doors'
import type { Here } from './game'
import { CHUNK, CHUNKS, cornerOf, ROOMS_X, type Grid } from './grid'
import type { Horde } from './horde'
import type { Land } from './land'
import type { FromWorld, Inside } from './net'
import { isInArea } from './places'
import { ROOM_ACTS } from './roomActs'
import { cellsFarIn, entryOf, FLOOR_Y, isInReach, isLeaving, originOf, roomChunk, slotAt, type Fixture, type Place, type RoomAt, type RoomPlan } from './rooms'
import { PLACES, placeOfId, planOf } from './rooms/all'
import type { Rest } from './spots'
import { trunkNear, trunksPlace } from './trunks'
import { pick, type ZombieKind } from './zombies'

export type InRoom = RoomAt & { /** Where they stand once out of it again. */ out: { x: number; y: number; z: number; facing: number } }
/** As it is kept: where in the room, from its corner. */
export type KeptIn = { place: string; x: number; y: number; z: number }

/** The page may be so far from where the server has it (m). */
const SLACK = 1
/** Come in or out by the door, one is let be by the zombies for so long (s). */
const COME_SPARED_S = 3
/** Down from a home one rides the lift (ride.ts), until the page says they are out of it, or for so long at the most (s). */
const RIDE_MOST_S = 12
/** A room has all its zombies again so long after it last had (s), once no one is in it; and none is so near its door (cells). */
const HAUNT_AGAIN_S = 1200
const HAUNT_FAR = 5

type Host = {
  grid: () => Grid
  horde: () => Horde
  players: Map<string, Here>
  /** What lies on the ground, each until when. */
  drops: Map<number, { x: number; z: number; until: number }>
  time: () => number
  now: () => number
  rnd: () => number
  /** Put somewhere at once, and told of it. */
  place: (p: Here, at: { x: number; y: number; z: number; facing: number }, inside: InRoom | null) => void
  no: (p: Here, text: string) => void
  say: (p: Here, msg: FromWorld) => void
  packNew: (p: Here) => void
  ownNew: (p: Here) => void
  tellStamina: (p: Here) => void
  rest: (p: Here, fixture: string, how: Rest) => void
  /** What is kept of a room has changed. */
  keep: (place: string) => void
}

export class Indoors {
  doors: Door[]
  readonly states = new Map<string, Record<string, unknown>>()
  /** The places of the rooms that are one player's. */
  private slots = new Map<number, { place: string; id: string }>()
  /** The zombies of the rooms no one is in, as they were left; and when each room last had all of its own. */
  private asleep = new Map<string, { kind: ZombieKind; x: number; z: number }[]>()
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
  infoOf = ({ inside: r }: Here): Inside['room'] => r && { place: r.place, slot: r.slot, out: { x: r.out.x, z: r.out.z } }
  keptOf(p: Here): KeptIn | undefined {
    if (!p.inside || p.isDown) return undefined
    const { x, z } = originOf(p.inside.slot)
    return { place: p.inside.place, x: p.x - x, y: p.y - FLOOR_Y, z: p.z - z }
  }

  /** The cells of a square past the land's edge; null where there is no room. */
  chunk(c: number): Uint16Array | null {
    const [x, z] = cornerOf(c)
    if (x < ROOMS_X) return null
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
    const door = !p.inside && doorAt(this.doors, p, SLACK)
    if (!door) return
    const plan = planOf(door.place)
    if (plan.isPrivate && !p.flat) return this.host.no(p, '尚未认领住所')
    this.put(p, door.place, outOf(this.host.grid(), door) ?? { x: p.x, y: p.y, z: p.z, facing: Math.atan2(door.nx, door.nz) })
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
  private put(p: Here, place: string, out: InRoom['out'], at?: KeptIn) {
    const slot = this.slotFor(place, p)
    const plan = planOf(place)
    const { x, z } = originOf(slot)
    const entry = entryOf(plan, slot)
    const isKeptGood = at && !this.host.grid().isBlocked(x + at.x - 0.2, FLOOR_Y, z + at.z - 0.2, x + at.x + 0.2, FLOOR_Y + 1.7, z + at.z + 0.2)
    if (!this.othersIn(slot, p)) this.wake(placeOfId(place)!, plan, slot)
    this.host.place(p, isKeptGood ? { x: x + at.x, y: FLOOR_Y, z: z + at.z, facing: p.facing } : entry, { place, slot, out })
    if (!at) p.sparedUntil = this.host.time() + COME_SPARED_S
  }
  /** Out by the door, to where they came in from. */
  leave(p: Here) {
    if (!p.inside) return
    const { place, slot, out } = p.inside
    if (!isLeaving(planOf(place), slot, p, SLACK)) return
    this.host.place(p, out, null)
    p.sparedUntil = this.host.time() + COME_SPARED_S
    if (planOf(place).isPrivate) p.rideUntil = this.host.time() + RIDE_MOST_S
  }
  /** Out of the lift, and let be a while. */
  alight(p: Here) {
    p.rideUntil = 0
    p.sparedUntil = this.host.time() + COME_SPARED_S
  }
  /** They are in it no more, however they went. */
  gone(p: Here, { place, slot }: RoomAt) {
    if (this.othersIn(slot, p)) return
    this.slots.delete(slot)
    const { x, z } = originOf(slot)
    const zombies = this.host.horde().clearIf((q) => slotAt(q.x, q.z) === slot && q.x >= ROOMS_X)
    this.asleep.set(place, zombies.map((q) => ({ kind: q.kind, x: q.x - x, z: q.z - z })))
    // (What was laid down in a room of one's own is not for the next to have it.)
    if (planOf(place).isPrivate) for (const d of this.host.drops.values()) if (d.x >= ROOMS_X && slotAt(d.x, d.z) === slot) d.until = 0
    this.host.grid().free((c) => c >= CHUNKS * CHUNKS && slotAt(cornerOf(c)[0], cornerOf(c)[1]) === slot)
  }
  private wake({ id, haunt }: Place, plan: RoomPlan, slot: number) {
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
        return { kind: pick(haunt.kinds, rnd), x: cx + 0.5, z: cz + 0.5 }
      })
    }
    for (const one of all) this.host.horde().add(one.kind, x + one.x, FLOOR_Y, z + one.z)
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
    return fixture && isInReach(plan, p.inside.slot, p, fixture, SLACK) ? { fixture, place: placeOfId(p.inside.place)! } : null
  }
  /** Something done with the thing they are at. */
  act(p: Here, id: unknown, ask: unknown) {
    const at = this.thingAt(p, id)
    if (!at) return
    const { fixture, place } = at
    const { host } = this
    const state = this.states.get(place.id) ?? {}
    this.states.set(place.id, state)
    if (fixture.does) ROOM_ACTS[fixture.does]?.(p, ask && typeof ask === 'object' ? (ask as Record<string, unknown>) : {}, {
      time: host.time(),
      now: host.now(),
      rnd: host.rnd,
      place,
      fixture,
      packNew: () => host.packNew(p),
      ownNew: () => host.ownNew(p),
      tellStamina: () => host.tellStamina(p),
      rest: (how) => host.rest(p, fixture.id, how),
      no: (text) => host.no(p, text),
      show: (what) => host.say(p, { t: 'shows', fixture: fixture.id, what }),
      state,
      stateNew: () => host.keep(place.id),
    })
  }
}
