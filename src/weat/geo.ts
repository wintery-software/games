// Where the world lies on the earth. Its metres are those of UTM (zone 10 north, WGS 84), turned so that the town's
// streets go along its cells: every cell has a latitude and a longitude of its own, one metre in it is one there, and
// another area made the same way joins on edge to edge. (scripts/weat-map.py makes the land by the same numbers.)

import { LAND_PARTS, PART_SIZE, partAt } from './grid'

/** The middle of the land's first part, in UTM metres; and how far x is turned from the east toward the south (z, from the south toward the west). */
const CENTRE = { east: 594_362, north: 4_134_887 }
const TURN_DEG = 31.88
const ZONE_LONGITUDE = -123
/** How high the sea is (y): on each part of the land (LAND_PARTS), those not told as on the first. */
const SEA_Y = [-4]
SEA_Y[LAND_PARTS.findIndex(([x]) => x === 4608)] = -20

// The ellipsoid (WGS 84), and Krüger's series for the transverse Mercator, good to well under a millimetre here.
const A = 6_378_137
const F = 1 / 298.257223563
const N = F / (2 - F)
const RADIUS = (A / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64)
const SCALE = 0.9996
const EAST_0 = 500_000
const E = (2 * Math.sqrt(N)) / (1 + N)
const FORTH = [N / 2 - (2 / 3) * N ** 2 + (5 / 16) * N ** 3, (13 / 48) * N ** 2 - (3 / 5) * N ** 3, (61 / 240) * N ** 3]
const BACK = [N / 2 - (2 / 3) * N ** 2 + (37 / 96) * N ** 3, (1 / 48) * N ** 2 + (1 / 15) * N ** 3, (17 / 480) * N ** 3]
const TO_LATITUDE = [2 * N - (2 / 3) * N ** 2 - 2 * N ** 3, (7 / 3) * N ** 2 - (8 / 5) * N ** 3, (56 / 15) * N ** 3]
const RAD = Math.PI / 180
const [COS, SIN] = [Math.cos(TURN_DEG * RAD), Math.sin(TURN_DEG * RAD)]

export type LatLon = { lat: number; lon: number }

/** So far east and so far south, along the world's x and z. */
export const turned = (east: number, south: number): [x: number, z: number] => [east * COS + south * SIN, south * COS - east * SIN]

/** A place on the earth, in the area's own metres, whether there is land or not. */
export function toWorld({ lat, lon }: LatLon): { x: number; z: number } {
  const [p, l] = [lat * RAD, (lon - ZONE_LONGITUDE) * RAD]
  const t = Math.sinh(Math.atanh(Math.sin(p)) - E * Math.atanh(E * Math.sin(p)))
  const xi = Math.atan2(t, Math.cos(l))
  const eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t))
  let [north, east] = [xi, eta]
  FORTH.forEach((a, i) => {
    const k = 2 * (i + 1)
    north += a * Math.sin(k * xi) * Math.cosh(k * eta)
    east += a * Math.cos(k * xi) * Math.sinh(k * eta)
  })
  const [x, z] = turned(EAST_0 + SCALE * RADIUS * east - CENTRE.east, CENTRE.north - SCALE * RADIUS * north)
  return { x: x + PART_SIZE / 2, z: z + PART_SIZE / 2 }
}

/** A place in the area, on the earth. */
export function toLatLon(x: number, z: number): LatLon {
  const [dx, dz] = [x - PART_SIZE / 2, z - PART_SIZE / 2]
  const xi = (CENTRE.north - dx * SIN - dz * COS) / (SCALE * RADIUS)
  const eta = (CENTRE.east + dx * COS - dz * SIN - EAST_0) / (SCALE * RADIUS)
  let [a, b] = [xi, eta]
  BACK.forEach((c, i) => {
    const k = 2 * (i + 1)
    a -= c * Math.sin(k * xi) * Math.cosh(k * eta)
    b -= c * Math.cos(k * xi) * Math.sinh(k * eta)
  })
  const chi = Math.asin(Math.sin(a) / Math.cosh(b))
  const lat = TO_LATITUDE.reduce((v, d, i) => v + d * Math.sin(2 * (i + 1) * chi), chi)
  return { lat: lat / RAD, lon: ZONE_LONGITUDE + Math.atan2(Math.sinh(b), Math.cos(a)) / RAD }
}

/** How high above the sea a place on the land is (m). */
export const altitudeOf = (x: number, y: number, z: number) => y - (SEA_Y[partAt(x, z)] ?? SEA_Y[0])

/** The middle of the area: whose weather it has. */
export const MIDDLE: LatLon = toLatLon(PART_SIZE / 2, PART_SIZE / 2)
