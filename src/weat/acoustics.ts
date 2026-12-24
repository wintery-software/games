// How what sounds in one part of a room is heard in another (rooms.ts, `zones`): through the doors between, as far as
// each is open. Shut, one takes most of a sound, and its highs above all; two of them leave a dull thud. And, out on the
// land, how much of its buildings lies between. Worked out here, for the sounds to go through (sound.ts).

import { stuffOf } from './hear'
import { heightOf } from './kinds'
import type { Place } from './mixer'
import type { RoomPlan, RoomZoneId } from './rooms'
import type { Sight } from './sight'

/** How loud, of what it was; and dull above so much (Hz). */
export type Heard = { gain: number; hz: number }
/** What a sound in each zone is to who listens now. */
export type Acoustics = ReadonlyMap<RoomZoneId, Heard>

/** Nothing between. */
export const PLAIN: Heard = { gain: 1, hz: 9000 }
/** Through one door, shut and wide open. */
const SHUT: Heard = { gain: 0.3, hz: 620 }
const OPEN: Heard = { gain: 0.92, hz: 6000 }
/** A gap lets through more than its share of the opening. */
const GAP = 0.6

const between = (a: number, b: number, k: number) => a * (b / a) ** k
/** Through a door open so far, 0 to 1. */
export function throughDoor(open: number): Heard {
  const k = Math.max(0, Math.min(1, open)) ** GAP
  return { gain: between(SHUT.gain, OPEN.gain, k), hz: between(SHUT.hz, OPEN.hz, k) }
}
/** One after the other. */
const then = (a: Heard, b: Heard): Heard => ({ gain: a.gain * b.gain, hz: (a.hz ** -2 + b.hz ** -2) ** -0.5 })

/** How each zone of a room is heard from one of them, with its doors open so far (by their ids). */
export function acousticsOf(plan: RoomPlan, from: RoomZoneId, open: ReadonlyMap<string, number>): Acoustics {
  const heard = new Map<RoomZoneId, Heard>([[from, PLAIN]])
  // (The best way there is to each: there are few of either.)
  for (const zone of heard.keys())
    for (const s of plan.swings ?? []) {
      const to = s.joins[0] === zone ? s.joins[1] : s.joins[1] === zone ? s.joins[0] : null
      if (!to) continue
      const by = then(heard.get(zone)!, throughDoor(open.get(s.id) ?? 0))
      if (by.gain > (heard.get(to)?.gain ?? 0)) heard.set(to, by)
    }
  return heard
}

/** As much as this of what is solid, between, lets through no less than more of it would (m); the last of the way, where a bullet strikes a wall, is not between. */
const WALL_M = 2.5
const AT_IT_M = 0.8
/** It is looked for so often on the way, and no more than so many times (m). */
const LOOKS_M = 0.5
const LOOKS_MOST = 160
/** How high an ear is, and most of what is heard (m). */
const EAR_H = 1.5
const SOUND_H = 1
const isSolid = (grid: Sight, x: number, y: number, z: number) => y - Math.floor(y) < heightOf(grid.get(Math.floor(x), Math.floor(y), Math.floor(z)))
/** How much stands between who hears, their feet at `ear`, and a sound out on the land: 0 (nothing) to 1 (a wall or a house). A hedge is nothing to a sound. */
export function veilBetween(grid: Sight, ear: Place, at: Place) {
  const [x, y, z] = [at.x - ear.x, at.y + SOUND_H - ear.y - EAR_H, at.z - ear.z]
  const far = Math.hypot(x, y, z)
  const n = Math.min(LOOKS_MOST, Math.ceil(far / LOOKS_M))
  let solid = 0
  for (let i = 1; i < n && solid < WALL_M && far * (1 - i / n) > AT_IT_M; i++) {
    const [px, py, pz] = [ear.x + (x * i) / n, ear.y + EAR_H + (y * i) / n, ear.z + (z * i) / n]
    if (isSolid(grid, px, py, pz) && stuffOf(grid.get(Math.floor(px), Math.floor(py), Math.floor(pz))) !== 'plant') solid += far / n
  }
  return Math.min(1, solid / WALL_M)
}
