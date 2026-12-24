// Those of The Creator's machines that hold the wall round the land (cordon.ts): a gun on every pylon, and robots drawn
// up in ranks behind the wall, closer where a street goes through. They are there wherever a player is near enough to
// see them, and nowhere else. What they do: horde.ts.

import { CORDON_SIDES, isWithinCordon, placeBy, sidesNear, type Side } from './cordon'
import { isByStreet, openGround } from './cordonLand'
import { chunkOf, type Grid } from './grid'
import type { Post, Robot } from './horde'
import type { Land } from './land'
import { ROBOT_LEVEL_MAX, robotOf, type RobotKind } from './robots'
import { PYLON_H } from './ruinModel'

type Host = {
  grid: () => Grid
  land: Land
  rnd: () => number
  /** Where the players are, and look. */
  whereabouts: () => { x: number; z: number }[]
  robots: () => ReadonlyMap<number, Robot>
  add: (kind: RobotKind, x: number, y: number, z: number, from: { level: number; zone: null }, post: Post) => Robot
  drop: (z: Robot) => void
}

/** They come as a player is so near, and are let go once none is within so much (m). */
const COME_R = 84
const GO_R = 104
const LOOK_EVERY_S = 0.5
/** So many places are looked at anew at a time, at the most: each may have the ground there made. */
const AT_ONCE = 10
/** One done for is made up for after so long (s), if no one is so near its place (m). */
const BACK_S = { sentry: 150, rank: 50 }
const BACK_R = 30
/** Behind the wall by so much the first rank stands, and at a street the second; one every so many metres (m). */
const RANK_AT = 4
const SECOND_AT = 7.5
const APART = 8
const APART_STREET = 4
/** So far from where a lane goes through the wall is at the street (m). */
const STREET_R = 11
/** Who stands there: by how many shares each has. */
const RANKS: readonly RobotKind[] = ['humanoid', 'humanoid', 'riot', 'humanoid', 'hound', 'humanoid', 'riot', 'patrol']
const AT_STREETS: readonly RobotKind[] = ['riot', 'humanoid', 'riot', 'demolisher', 'humanoid', 'riot', 'hound', 'humanoid']

type Place = Post & { key: string; kind: RobotKind }
/** Where one stands who is there, or stood; `y` null: no one can stand there. */
type Known = { place: Place; y: number | null; id: number | null; backAt: number }

/** A number between 0 and 1 that is a place's own. */
const lotOf = (x: number, z: number) => {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return v - Math.floor(v)
}

/** The places on a side of the wall between two of its metres, the same whoever asks. */
export function placesOn(side: Side, from: number, to: number): Place[] {
  const all: Place[] = []
  const inward = Math.atan2(-side.uz, side.ux)
  const n = CORDON_SIDES.indexOf(side)
  const first = Math.max(0, Math.ceil(from / APART_STREET))
  for (let along = first * APART_STREET; along <= Math.min(side.l - 1, to); along += APART_STREET) {
    const on = placeBy(side, along)
    if (!(along % 32)) all.push({ key: `${n}/${along}/on`, kind: 'sentry', ...on, facing: inward, isFixed: true })
    const isStreet = isByStreet(on.x, on.z, STREET_R)
    if (!isStreet && along % APART) continue
    for (const at of isStreet ? [RANK_AT, SECOND_AT] : [RANK_AT]) {
      const { x, z } = placeBy(side, along + (at === SECOND_AT ? APART_STREET / 2 : 0) + (isStreet ? 0 : (lotOf(on.x, on.z) - 0.5) * 2), -at)
      const kinds = isStreet ? AT_STREETS : RANKS
      if (!isWithinCordon(x, z, -1)) all.push({ key: `${n}/${along}/${at}`, kind: kinds[Math.floor(lotOf(x, z) * kinds.length)], x, z, facing: inward, isFixed: false })
    }
  }
  return all
}

export class CordonArmy {
  private known = new Map<string, Known>()
  private time = 0
  private lookAt = 0
  private groundAt: ReturnType<typeof openGround>

  constructor(private host: Host) {
    this.groundAt = openGround(host.land)
  }

  tick(dt: number) {
    this.time += dt
    if (this.time < this.lookAt) return
    this.lookAt = this.time + LOOK_EVERY_S
    const { robots, drop } = this.host
    const near = this.host.whereabouts().filter((p) => sidesNear(p.x, p.z, COME_R + LOOK_EVERY_S).length)
    const farOf = ({ x, z }: { x: number; z: number }) => Math.min(Infinity, ...near.map((p) => Math.hypot(p.x - x, p.z - z)))
    for (const [key, k] of this.known) {
      const one = k.id === null ? undefined : robots().get(k.id)
      if (k.id !== null && !one) (k.id = null), (k.backAt = this.time + BACK_S[k.place.kind === 'sentry' ? 'sentry' : 'rank'])
      if (farOf(k.place) < GO_R) continue
      if (one) drop(one), (k.id = null), (k.backAt = 0)
      // (One done for is not made up for by going away for a moment.)
      if (this.time >= k.backAt) this.known.delete(key)
    }
    let left = AT_ONCE
    for (const p of near)
      for (const { side, along } of sidesNear(p.x, p.z, COME_R))
        for (const place of placesOn(side, along - COME_R, along + COME_R)) {
          if (left <= 0) return
          const far = farOf(place)
          if (far > COME_R) continue
          let k = this.known.get(place.key)
          if (!k) {
            if (!this.host.grid().isKnown(place.x, place.z)) continue
            left--
            this.known.set(place.key, (k = { place, y: this.floorOf(place), id: null, backAt: 0 }))
          }
          if (k.y === null || k.id !== null || this.time < k.backAt || (k.backAt && far < BACK_R)) continue
          k.backAt = 0
          k.id = this.host.add(place.kind, place.x, k.y, place.z, { level: ROBOT_LEVEL_MAX, zone: null }, { x: place.x, z: place.z, facing: place.facing, isFixed: place.isFixed }).id
        }
  }

  /** How high one stands there; null: a house is there, or a car, or no pylon. */
  private floorOf({ x, z, kind }: Place) {
    if (kind === 'sentry') {
      const pylon = this.host.land.standsOf?.(chunkOf(x, z)).find((s) => s.kind === 'pylon' && Math.hypot(s.x - x, s.z - z) < 0.5)
      return pylon ? pylon.y + PYLON_H : null
    }
    const ground = this.groundAt(x, z)
    if (!ground) return null
    const grid = this.host.grid()
    const y = grid.floorUnder(x, z, ground.y + 0.8)
    const r = 0.3
    return grid.isBlocked(x - r, y + 0.05, z - r, x + r, y + robotOf(kind).h, z + r) ? null : y
  }
}
