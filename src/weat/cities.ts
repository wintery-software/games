// Which city a place in the world is in, by the cities' real bounds (OpenStreetMap; scripts/weat_cities.py makes
// cities.json: those within 12 km of the land, so that more land needs nothing here).

import CITIES from './cities.json'
import { toLatLon } from './geo'

/** What each is called here. */
const NAMES: Record<string, string> = {
  Campbell: '坎贝尔',
  Cupertino: '库比蒂诺',
  Fremont: '弗里蒙特',
  'Los Altos': '洛斯阿尔托斯',
  'Los Gatos': '洛斯加托斯',
  Milpitas: '米尔皮塔斯',
  'Monte Sereno': '蒙特塞雷诺',
  'Mountain View': '山景城',
  'San Jose': '圣何塞',
  'Santa Clara': '圣克拉拉',
  Saratoga: '萨拉托加',
  Sunnyvale: '森尼韦尔',
}

/** A degree of latitude or longitude in the file's own units. */
const UNIT = 1e5
/** The lines between the cities: whose each is, and its points (latitude, longitude), one after another. */
const LINES = (CITIES.lines as [of: number[], points: number[]][]).map(([of, steps]) => {
  const points = [...steps]
  for (let i = 2; i < points.length; i++) points[i] += points[i - 2]
  return { of, points }
})

/** The city there, x and z in the world; null where the land is no city's. */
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
  return name ? NAMES[name] ?? name : null
}
