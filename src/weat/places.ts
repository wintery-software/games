// What a place on the land is called, for the dev panel and for the ways into its buildings (doors.ts): the building,
// the park or the like it is in, and the street it is on. From the map it was made of, by scripts/weat-map.py.

import PLACES from './places.json'

/** How far from the middle of a street is still on it, or right by it (cells). */
const STREET_NEAR = 25

/** Whether (x, z) is inside a line that closes on itself. `at`: its x and z by turns. */
export function isWithin(at: readonly number[], x: number, z: number) {
  let is = false
  for (let i = 0, j = at.length - 2; i < at.length; j = i, i += 2) if (at[i + 1] > z !== at[j + 1] > z && x < ((at[j] - at[i]) * (z - at[i + 1])) / (at[j + 1] - at[i + 1]) + at[i]) is = !is
  return is
}
function farFrom(at: number[], x: number, z: number) {
  let far = Infinity
  for (let i = 0; i + 3 < at.length; i += 2) {
    const [ax, az, dx, dz] = [at[i], at[i + 1], at[i + 2] - at[i], at[i + 3] - at[i + 1]]
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    far = Math.min(far, Math.hypot(ax + dx * k - x, az + dz * k - z))
  }
  return far
}

type Area = { name: string; at: number[] }
const byName = new Map<string, Area[]>()
for (const a of PLACES.areas as Area[]) byName.get(a.name)?.push(a) ?? byName.set(a.name, [a])
/** Two areas of a name no farther apart than this are one place's: its building and its grounds (m). */
const ONE_PLACE = 400
const apart = ([x, z]: readonly number[], [u, v]: readonly number[]) => Math.hypot(x - u, z - v)
const FIRST_MIDDLE = [512, 512]
const ofOnePlace = new Map<string, Area[]>()
/** The areas of that name; of a chain with shops all over the city, those of the one nearest to where the land begins: that is the one with a room. */
function areasOf(name: string): Area[] {
  let is = ofOnePlace.get(name)
  if (!is) {
    const all = byName.get(name) ?? []
    const first = all.reduce<Area | null>((best, a) => (best && apart(best.at, FIRST_MIDDLE) <= apart(a.at, FIRST_MIDDLE) ? best : a), null)
    ofOnePlace.set(name, (is = all.filter((a) => apart(a.at, first!.at) < ONE_PLACE)))
  }
  return is
}

/** The least and the most x and z of the areas of that name; whether (x, z) is in one of them. */
export function boundsOfArea(name: string): [x0: number, z0: number, x1: number, z1: number] | null {
  const at = areasOf(name).flatMap((a) => a.at)
  const [xs, zs] = [0, 1].map((k) => at.filter((_, i) => i % 2 === k))
  return at.length ? [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] : null
}
/** The middle of the smallest area of that name: the building, where its grounds go by the same. */
export function middleOfArea(name: string): { x: number; z: number } | null {
  const at = areasOf(name)[0]?.at
  if (!at) return null
  let [size, x, z] = [0, 0, 0]
  for (let i = 0, j = at.length - 2; i < at.length; j = i, i += 2) {
    const cross = (at[j] * at[i + 1] - at[i] * at[j + 1]) / 2
    ;(size += cross), (x += ((at[j] + at[i]) * cross) / 3), (z += ((at[j + 1] + at[i + 1]) * cross) / 3)
  }
  return { x: x / size, z: z / size }
}
export const STREETS: readonly { name: string; at: readonly number[] }[] = PLACES.streets
export const isInArea = (name: string, x: number, z: number) => areasOf(name).some((a) => isWithin(a.at, x, z))

/** The names of (x, z): null where the map has none. */
export function namesAt(x: number, z: number): { area: string | null; street: string | null } {
  let [street, least]: [string | null, number] = [null, STREET_NEAR]
  for (const s of PLACES.streets) {
    const far = farFrom(s.at, x, z)
    if (far < least) [street, least] = [s.name, far]
  }
  // (The smallest come first.)
  return { area: PLACES.areas.find((a) => isWithin(a.at, x, z))?.name ?? null, street }
}
