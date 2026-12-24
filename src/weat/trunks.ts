// The trunks of the wrecks in the streets (ruin.ts), as things to be searched: each is a fixture as those of a room are
// (rooms.ts), but out on the land, where it is itself: x and z are the map's. The page offers the one at hand (play.ts),
// the server searches it (indoors.ts, siteActs.ts); what is in one is in loot.ts.

import { BODIES, type ParkedCar } from './cars'
import type { Grid } from './grid'
import type { Fixture } from './rooms'
import { isBurntAt } from './ruin'

/** One reaches a trunk from so far off its middle (m), and no higher or lower than so much. */
const REACH = 1.7
const REACH_H = 1.6
/** The middle of it is so far in from the car's end, and it is so large (m). */
const IN = 0.45
const TRUNK_SIZE = 1.1
/** Between two as near, the one before them: turned all the way from one is as far as this (m). */
const UNFACED = 0.8

/** What is kept of them is kept by areas, so large (m). */
const KEPT_BY = 256
export const trunksPlace = ({ x, z }: { x: number; z: number }) => `trunks-${Math.floor(x / KEPT_BY)}-${Math.floor(z / KEPT_BY)}`

const middleOf = (car: ParkedCar) => ({ x: car.x - car.sin * (car.size.l / 2 - IN), z: car.z - car.cos * (car.size.l / 2 - IN) })
/** (A whole one is locked, and of one burnt out nothing is left.) */
const hasTrunk = (car: ParkedCar) => car.look >= BODIES && !isBurntAt(Math.floor(car.x), Math.floor(car.z))
const trunkOf = (car: ParkedCar): Fixture => {
  const { x, z } = middleOf(car)
  const faces = Math.abs(car.sin) > Math.abs(car.cos) ? (car.sin > 0 ? 'west' : 'east') : car.cos > 0 ? 'north' : 'south'
  return { id: `trunk ${Math.floor(car.x)} ${Math.floor(car.y)} ${Math.floor(car.z)}`, kind: 'trunk', name: 'weat.thing.trunk', does: 'search', x: x - TRUNK_SIZE / 2, z: z - TRUNK_SIZE / 2, w: TRUNK_SIZE, d: TRUNK_SIZE, faces }
}

type At = { x: number; y: number; z: number }
const farOf = (car: ParkedCar, at: At) => (Math.abs(at.y - car.y) > REACH_H ? Infinity : Math.hypot(at.x - middleOf(car).x, at.z - middleOf(car).z))
/** The trunk within reach of who stands there, the one they face before others; with an `id`, that one or none. */
export function trunkNear(grid: Grid, at: At & { facing?: number }, id?: string, slack = 0): { trunk: Fixture; car: ParkedCar } | null {
  let [best, least]: [ParkedCar | null, number] = [null, Infinity]
  for (const car of grid.carsNear(at.x - REACH, at.z - REACH, at.x + REACH, at.z + REACH)) {
    const far = farOf(car, at)
    if (far >= REACH + slack || !hasTrunk(car) || (id !== undefined && trunkOf(car).id !== id)) continue
    const { x, z } = middleOf(car)
    const rank = far + (at.facing === undefined ? 0 : (UNFACED * (1 - Math.cos(Math.atan2(x - at.x, z - at.z) - at.facing))) / 2)
    if (rank < least) [best, least] = [car, rank]
  }
  return best && { trunk: trunkOf(best), car: best }
}
