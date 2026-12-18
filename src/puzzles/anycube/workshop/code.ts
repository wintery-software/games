// A workshop level written down: its name, world and level, as sent to the server to be published and kept there
// (worker/workshop.ts), or as a short code for a link (?code=…: the same, as JSON in URL-safe base64). Read back,
// whatever it holds is made into a draft (draftOf), only what one may hold kept; one that does not read is none.

import type { Level } from '../game'
import { type Cell, type Draft, MAX_HEIGHT, SIZE, TILE_LETTERS, type TileChar, toLevel, worldIndex } from './draft'

/** A level as written: its name, its world and the level. */
export type Written = { n: string; w: number; l: Level }

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

/** The longest name. */
export const NAME_MOST = 12

export const written = (d: Draft): Written => ({ n: d.name, w: d.world, l: toLevel(d) })

export const writeCode = (d: Draft) => toBase64Url(new TextEncoder().encode(JSON.stringify(written(d))))

/** The draft a code holds (`id` given it), or null if it does not read as one. */
export function readCode(code: string, id: string): Draft | null {
  try {
    return draftOf(JSON.parse(new TextDecoder().decode(fromBase64Url(code))), id)
  } catch {
    return null
  }
}

/** The draft a written level holds (`id` given it), or null if it does not read as one. */
export function draftOf(from: unknown, id: string): Draft | null {
  try {
    const { n, w, l } = from as Written
    if (!Array.isArray(l.rows) || !l.rows.every((r) => typeof r === 'string')) return null
    const d = l.rows.length
    const width = Math.max(...l.rows.map((r) => r.length))
    if (typeof n !== 'string' || !n.trim() || d < 1 || d > SIZE || width < 1 || width > SIZE) return null
    // (Set out in the middle of the grid.)
    const x0 = Math.floor((SIZE - width) / 2)
    const z0 = Math.floor((SIZE - d) / 2)
    const cells: Cell[] = Array.from({ length: SIZE * SIZE }, () => ({ h: -1, t: '.' }))
    for (let z = 0; z < d; z++)
      for (let x = 0; x < width; x++) {
        const c = l.rows[z][x] ?? '.'
        const h = c >= '0' && c <= String(MAX_HEIGHT) ? Number(c) : -1
        const t = (l.tiles?.[z]?.[x] ?? '.') as TileChar
        cells[x0 + x + (z0 + z) * SIZE] = { h, t: h >= 0 && TILE_LETTERS.includes(t) ? t : '.' }
      }
    const at = (p: unknown) => {
      if (!Array.isArray(p)) return null
      const [x, z] = p as number[]
      const i = x0 + x + (z0 + z) * SIZE
      return Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < width && z < d && cells[i].h >= 0 ? i : null
    }
    const whole = (v: unknown, most: number) => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(most, v as number) : 0)
    return {
      id,
      name: n.trim().slice(0, NAME_MOST),
      world: worldIndex(w),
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
