// Which city a place in the world is in, by the cities' real bounds (OpenStreetMap; scripts/weat_cities.py makes
// cities.json: those within 12 km of the land, so that more land needs nothing here).

import CITIES from './cities.json'
import { toLatLon } from './geo'

/** A degree of latitude or longitude in the file's own units. */
const UNIT = 1e5
/** The lines between the cities: whose each is, and its points (latitude, longitude), one after another. */
const LINES = (CITIES.lines as [of: number[], points: number[]][]).map(([of, steps]) => {
  const points = [...steps]
  for (let i = 2; i < points.length; i++) points[i] += points[i - 2]
  return { of, points }
})

/** The city there, by its own name (what it is called here: say.ts `cityName`), x and z in the world; null where the land is no city's. */
export function cityOf(x: number, z: number): string | null {
  const { lat, lon } = toLatLon(x, z)
  const [y0, x0] = [lat * UNIT, lon * UNIT]
  // Inside whichever has an odd number of its lines to the east.
  const isIn = CITIES.names.map(() => false)
  for (const { of, points } of LINES)
    for (let i = 0; i + 3 < points.length; i += 2) {
      const [ya, xa, yb, xb] = [points[i], points[i + 1], points[i + 2], points[i + 3]]
      if (ya > y0 !== yb > y0 && x0 < xa + ((y0 - ya) / (yb - ya)) * (xb - xa)) for (const n of of) isIn[n] = !isIn[n]
    }
  const name = CITIES.names[isIn.indexOf(true)]
  return name ?? null
}
