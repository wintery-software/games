// A workshop level written as a short code, for a link to it (?code=…): its name, world and level, as JSON, in
// URL-safe base64. Read back, it is checked as a draft is; a code that does not read is none.

import type { Level } from '../game'
import { type Cell, type Draft, MAX_HEIGHT, MAX_SIZE, TILE_LETTERS, type TileChar, toLevel, worldIndex } from './draft'

type Written = { n: string; w: number; l: Level }

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export function writeCode(d: Draft) {
  const written: Written = { n: d.name, w: d.world, l: toLevel(d) }
  return toBase64Url(new TextEncoder().encode(JSON.stringify(written)))
}

/** The draft a code holds (a new id given it), or null if it does not read as one. */
export function readCode(code: string, id: string): Draft | null {
  try {
    const { n, w, l } = JSON.parse(new TextDecoder().decode(fromBase64Url(code))) as Written
    const d = l.rows.length
    const width = Math.max(...l.rows.map((r) => r.length))
    if (typeof n !== 'string' || d < 1 || d > MAX_SIZE || width < 1 || width > MAX_SIZE) return null
    const cells: Cell[] = []
    for (let z = 0; z < d; z++)
      for (let x = 0; x < width; x++) {
        const c = l.rows[z][x] ?? '.'
        const h = c >= '0' && c <= String(MAX_HEIGHT) ? Number(c) : -1
        const t = (l.tiles?.[z]?.[x] ?? '.') as TileChar
        cells.push({ h, t: h >= 0 && TILE_LETTERS.includes(t) ? t : '.' })
      }
    const at = (p: unknown) => {
      if (!Array.isArray(p)) return null
      const [x, z] = p as number[]
      return Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < width && z < d && cells[x + z * width].h >= 0 ? x + z * width : null
    }
    const whole = (v: unknown, most: number) => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(most, v as number) : 0)
    return {
      id,
      name: n.slice(0, 20),
      world: worldIndex(w),
      w: width,
      d,
      cells,
      start: at(l.start),
      exit: at(l.exit),
      lava: Array.isArray(l.lava) ? [whole(l.lava[0], MAX_HEIGHT), whole(l.lava[1], 99)] : null,
      quake: whole(l.quake, 99),
      seconds: whole(l.seconds, 999),
      updated: Date.now(),
    }
  } catch {
    return null
  }
}
