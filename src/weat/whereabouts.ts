// What tells a player, at the lower right, where they are as they come there (components/WeatWhereabouts.tsx): the place
// they go into, the car they get into, the part of the city they come to and the great street they are on. A name is
// told once as one comes to it, not again while they go to and fro over its edge, and not at all of what is only crossed.
// Nothing here draws, or knows of the page: `turn` is called every so often, and says what stands there now.

import { cityOf } from './cities'
import { isInArea } from './places'
import type { Road } from './roads'
import ROADS from './roads.json'
import { zoneAt, zoneOf } from './zones'

/** What is told, from the top down. */
export const LINES = ['vehicle', 'place', 'area', 'street'] as const
export type Line = (typeof LINES)[number]
export type Told = Partial<Record<Line, string>>
/** `place`: what they are in is called; '' for what has no name. `isInside`: in a room, away from the streets. */
export type Here = { x: number; z: number; place: string | null; isInside: boolean; vehicle: string | null }

/** So long it stands there, and so long it fades (ms). */
export const SHOWN_MS = 4000
export const FADE_MS = 700
/** One has come to a part of the city, or to a street, once they have been there so long (ms): a street crossed is none. */
export const DWELL_MS = 2500
/** So long there is at the least from one such to the next (ms), however fast they drive. */
const REST_MS = 10_000
/** Once they have been away so long (ms), its name is told again. */
const AGAIN_MS: Record<Line, number> = { vehicle: 60_000, place: 60_000, area: 120_000, street: 120_000 }

// ── Where a place in the city is ──

/** Grounds that anyone there knows by name, and no zone (zones.ts) is called after. */
const GROUNDS = ['Santa Clara University', 'Mission College', 'Central Park', 'Ulistac Natural Area']
/** Most of the zones go by a street that runs through them, which is no name of a part of the city. */
const STREET_NAME = /\b(Street|Avenue|Boulevard|Expressway|Freeway|Parkway|Road|Drive)$/
/** The part of the city: grounds, a zone with a name of its own, or else the city itself. */
export function areaAt(x: number, z: number): string | null {
  const ground = GROUNDS.find((name) => isInArea(name, x, z))
  if (ground) return ground
  const zone = zoneAt(x, z)
  const name = zone && zoneOf(zone).name
  return name && !STREET_NAME.test(name) ? name : cityOf(x, z)
}

/** A great street is driven faster than this, one stretch of it with another (m/s; 25 mph is told as 8), and is so long in all (m). */
const GREAT_V = 9
const GREAT_L = 800
/** So far beside its lanes is still on it (m): at its edge. */
const BESIDE = 3
const CELL = 64
type Piece = readonly [name: string, ax: number, az: number, bx: number, bz: number, r: number]
let pieces: Map<string, Piece[]> | null = null
/** The great streets, piece by piece, by the squares they run through. */
function greatStreets() {
  const all = new Map<string, { length: number; v: number }>()
  const lengthOf = (at: readonly number[]) => at.reduce((sum, _, i) => (i % 2 || i + 3 >= at.length ? sum : sum + Math.hypot(at[i + 2] - at[i], at[i + 3] - at[i + 1])), 0)
  for (const { name, at, v } of ROADS as readonly Road[]) {
    if (!name) continue
    const [was, length] = [all.get(name) ?? { length: 0, v: 0 }, lengthOf(at)]
    all.set(name, { length: was.length + length, v: was.v + length * v })
  }
  const isGreat = (name: string) => all.get(name)!.length >= GREAT_L && all.get(name)!.v / all.get(name)!.length > GREAT_V
  const byCell = new Map<string, Piece[]>()
  for (const { name, at, w } of ROADS as readonly Road[]) {
    if (!name || !isGreat(name)) continue
    for (let i = 0; i + 3 < at.length; i += 2) {
      const piece: Piece = [name, at[i], at[i + 1], at[i + 2], at[i + 3], w + BESIDE]
      const [, ax, az, bx, bz, r] = piece
      for (let cx = Math.floor((Math.min(ax, bx) - r) / CELL); cx <= Math.floor((Math.max(ax, bx) + r) / CELL); cx++)
        for (let cz = Math.floor((Math.min(az, bz) - r) / CELL); cz <= Math.floor((Math.max(az, bz) + r) / CELL); cz++) {
          const key = `${cx} ${cz}`
          byCell.get(key)?.push(piece) ?? byCell.set(key, [piece])
        }
    }
  }
  return byCell
}
/** The great street one is on; null: a small one, or none. */
export function greatStreetAt(x: number, z: number): string | null {
  pieces ??= greatStreets()
  let [name, least]: [string | null, number] = [null, 0]
  for (const [of, ax, az, bx, bz, r] of pieces.get(`${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`) ?? []) {
    const [dx, dz] = [bx - ax, bz - az]
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    const over = Math.hypot(ax + dx * k - x, az + dz * k - z) - r
    if (over < least) [name, least] = [of, over]
  }
  return name
}

// ── What is told, and when ──

const NOWHERE: Told = {}
type Land = { area: string | null; street: string | null }

export class Whereabouts {
  private told: Told = NOWHERE
  private endMs = -Infinity
  /** To be told once what is there has gone. */
  private next: Told = NOWHERE
  /** They have only now come into the world, or are up again: where they are is told at once. */
  private isNew = true
  private entered: { vehicle: string | null; place: string | null } = { vehicle: null, place: null }
  /** Where they are now, and since when; and what of it counts, having lasted. */
  private near: Record<keyof Land, { name: string | null; sinceMs: number }> = { area: { name: null, sinceMs: 0 }, street: { name: null, sinceMs: 0 } }
  private landMs = -Infinity
  /** When they were last there, and when it was last told, by the line and the name. */
  private thereMs = new Map<string, number>()
  private toldMs = new Map<string, number>()

  constructor(private readonly landAt: (x: number, z: number) => Land = (x, z) => ({ area: areaAt(x, z), street: greatStreetAt(x, z) })) {}

  /** They come into the world anew: what was told before no longer counts. */
  again() {
    this.isNew = true
    this.told = this.next = NOWHERE
    this.endMs = -Infinity
    this.entered = { vehicle: null, place: null }
    this.thereMs.clear()
    this.toldMs.clear()
  }

  /** What stands there at `now` (ms, any clock that only goes on), and whether it still does or is fading. */
  turn(now: number, here: Here): { told: Told; isShown: boolean } {
    const land = here.isInside ? { area: null, street: null } : this.landAt(here.x, here.z)
    let hasEntered = this.isNew
    for (const line of ['vehicle', 'place'] as const) {
      const name = here[line]
      if (name !== this.entered[line]) {
        this.entered[line] = name
        this.leave(line, now)
        if (name && this.isOver(this.thereMs, line, name, now)) {
          this.tell(line, name, now)
          if (line === 'vehicle') hasEntered = true
        }
      }
      if (name) this.thereMs.set(`${line} ${name}`, now)
    }
    // (In a place, that alone is told of.)
    const isLand = !here.isInside && !here.place
    const isRested = hasEntered || now - this.landMs >= REST_MS
    for (const line of ['area', 'street'] as const) {
      const name = isLand ? land[line] : null
      const near = this.near[line]
      if (name !== near.name) this.near[line] = { name, sinceMs: now }
      if (!name) continue
      const isThere = hasEntered || now - this.near[line].sinceMs >= DWELL_MS
      // (Getting into a car, one is told where they are, unless they were just now.)
      const isDue = isThere && (this.isOver(this.thereMs, line, name, now) || (hasEntered && this.isOver(this.toldMs, line, name, now)))
      if (isDue && !isRested) continue
      if (isDue) this.tell(line, name, now), (this.landMs = now)
      if (isThere) this.thereMs.set(`${line} ${name}`, now)
    }
    this.isNew = false
    if (this.next !== NOWHERE && now >= this.endMs + FADE_MS) {
      this.told = this.next
      this.next = NOWHERE
      this.endMs = now + SHOWN_MS
    }
    return { told: this.told, isShown: now < this.endMs }
  }

  private isOver = (last: Map<string, number>, line: Line, name: string, now: number) => now - (last.get(`${line} ${name}`) ?? -Infinity) >= AGAIN_MS[line]
  /** Beside what is there still; or, as that goes or has gone, by itself. */
  private tell(line: Line, name: string, now: number) {
    this.toldMs.set(`${line} ${name}`, now)
    if (now < this.endMs) (this.told = { ...this.told, [line]: name }), (this.endMs = now + SHOWN_MS)
    else this.next = { ...this.next, [line]: name }
  }
  /** They are no longer in it: what tells of it goes. */
  private leave(line: 'vehicle' | 'place', now: number) {
    if (this.told[line]) this.endMs = Math.min(this.endMs, now)
    if (this.next[line]) {
      const { [line]: _, ...rest } = this.next
      this.next = Object.keys(rest).length ? rest : NOWHERE
    }
  }
}
