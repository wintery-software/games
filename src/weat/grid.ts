// The land of one area, cell by cell: SIZE × SIZE across and HEIGHT up, each cell a cube of one unit (about as tall
// as a person). x and z go across, y up. A cell's number is what is in it (kinds.ts).

import { heightOf, isCube } from './kinds'

/** The area every player comes into first, by its name in /api/weat/<area>. */
export const FIRST_AREA = 'first'
export const SIZE = 96
export const HEIGHT = 24
/** Where the water stands: whatever is dug lower fills with it. */
export const WATER_Y = 6.55
/** The area is kept and drawn in squares of this many cells. */
export const CHUNK = 16
export const CHUNKS = SIZE / CHUNK

export const indexOf = (x: number, y: number, z: number) => (x * SIZE + z) * HEIGHT + y
/** A cell a ray has met, the side of it that it came in by, and how far along. */
export type Hit = { x: number; y: number; z: number; nx: number; ny: number; nz: number; far: number }
export const isInside = (x: number, y: number, z: number) => x >= 0 && x < SIZE && z >= 0 && z < SIZE && y >= 0 && y < HEIGHT
export const chunkOf = (x: number, z: number) => Math.floor(x / CHUNK) * CHUNKS + Math.floor(z / CHUNK)

export class Grid {
  constructor(readonly cells: Uint16Array = new Uint16Array(SIZE * SIZE * HEIGHT)) {}

  /** What is in a cell; outside the area: rock below, nothing above. */
  get(x: number, y: number, z: number) {
    return isInside(x, y, z) ? this.cells[indexOf(x, y, z)] : 0
  }
  set(x: number, y: number, z: number, cell: number) {
    if (isInside(x, y, z)) this.cells[indexOf(x, y, z)] = cell
  }

  /** How high the highest thing in the column of (x, z) at or under `from` reaches, to stand on: 0 at the lowest. */
  floorUnder(x: number, z: number, from: number) {
    const cx = Math.floor(x)
    const cz = Math.floor(z)
    if (cx < 0 || cz < 0 || cx >= SIZE || cz >= SIZE) return 0
    for (let y = Math.min(HEIGHT - 1, Math.floor(from + 1e-6)); y >= 0; y--) {
      const h = heightOf(this.cells[indexOf(cx, y, cz)])
      if (h && y + h <= from + 1e-6) return y + h
    }
    return 0
  }

  /** Whether anything solid is in the box from (x0, y0, z0) to (x1, y1, z1). The area's edge is a wall. */
  isBlocked(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const e = 1e-4
    if (x0 < 0 || z0 < 0 || x1 > SIZE || z1 > SIZE || y0 < 0) return true
    for (let x = Math.floor(x0 + e); x <= Math.floor(x1 - e); x++)
      for (let z = Math.floor(z0 + e); z <= Math.floor(z1 - e); z++)
        for (let y = Math.floor(y0 + e); y <= Math.min(HEIGHT - 1, Math.floor(y1 - e)); y++) {
          const h = heightOf(this.cells[indexOf(x, y, z)])
          if (h && y0 + e < y + h) return true
        }
    return false
  }

  /** Whether a face of a cube there is hidden by a cube against it. */
  isHidden(x: number, y: number, z: number) {
    return isCube(this.get(x, y, z))
  }

  /**
   * The first cell a ray meets within `reach`, and the side it came in by. `tall`: for an empty cell, the height of the
   * thing under it that stands up into it (a tree), if any. `isMeant`: whether a cell met is the one looked for; if not,
   * the ray goes on through it.
   */
  hit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, reach: number, tall?: (x: number, y: number, z: number) => number | undefined, isMeant: (h: Hit) => boolean = () => true): Hit | null {
    const o = [ox, oy, oz]
    const d = [dx, dy, dz]
    const at = o.map(Math.floor)
    const step = d.map((v) => (v > 0 ? 1 : -1))
    const gap = d.map((v) => (v ? Math.abs(1 / v) : Infinity))
    const next = o.map((v, i) => (d[i] ? (d[i] > 0 ? at[i] + 1 - v : v - at[i]) * gap[i] : Infinity))
    let side = 1
    let t = 0
    while (t < reach) {
      const cell = this.get(at[0], at[1], at[2])
      if (cell) {
        // (A slab fills half its cell: a ray over it goes on, unless it comes down on it.)
        const h = heightOf(cell) || 0.6
        const inY = oy + dy * t
        const outY = oy + dy * Math.min(...next)
        if (Math.min(inY, outY) <= at[1] + h) {
          const n = [0, 0, 0]
          n[side] = -step[side]
          if (inY > at[1] + h) n.fill(0), (n[1] = 1)
          const met = { x: at[0], y: at[1], z: at[2], nx: n[0], ny: n[1], nz: n[2], far: t }
          if (isMeant(met)) return met
        }
      } else {
        const y = tall?.(at[0], at[1], at[2])
        const met = y !== undefined && { x: at[0], y, z: at[2], nx: 0, ny: 1, nz: 0, far: t }
        if (met && isMeant(met)) return met
      }
      side = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2
      t = next[side]
      at[side] += step[side]
      next[side] += gap[side]
      if (at[1] < 0) return null
    }
    return null
  }
}

// ── As it is sent ──

const toBase64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return btoa(s)
}

/** The cells packed (gzip) into text, and back. */
export async function pack(cells: Uint16Array) {
  const body = new Blob([cells as Uint16Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('gzip'))
  return toBase64(new Uint8Array(await new Response(body).arrayBuffer()))
}
export async function unpack(text: string) {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
  const body = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint16Array(await new Response(body).arrayBuffer())
}
