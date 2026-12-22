// The land's own pictures: each side of each kind of cube a tile of TILE_PX pixels a side, drawn here in the
// material's colours, with a normal map beside it for the lights to read its relief by. Colour only: no light, and
// no shade, is drawn into a tile. A tile's alpha says how much of it glows (255: none), as the alloy's lines do.

import * as T from 'three'

import { kindOf } from './kinds'
import { hash, noise } from './land'

export const TILE_PX = 32
const VARIANTS = 4
const TILES = ['grass', 'grassSide', 'dirt', 'soil', 'sand', 'stone', 'woodTop', 'woodSide', 'straw', 'brick', 'iron', 'steel', 'alloy'] as const
type Tile = (typeof TILES)[number]

const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const tones = (...h: string[]) => h.map(rgb)
const GRASS = tones('#5f9440', '#6b9f45', '#77a84b', '#548a3c', '#86b155')
const DIRT = tones('#8a6442', '#7d5a3a', '#987250', '#6d4d32')
const PATH = tones('#a98558', '#9d7a4f', '#b69466')
const SOIL = tones('#80593a', '#6d4a30')
const SAND = tones('#d3bc82', '#c7ad72', '#dfca95')
const STONE = tones('#8d867e', '#7f7871', '#9a938a')
const WOOD = tones('#a87b49', '#9a6f40', '#b78a56')
const STRAW = tones('#c9a24a', '#b08a3f', '#dcba5f', '#a57f35')
const BRICK = tones('#a34a36', '#94402e', '#b35642')
const IRON = tones('#929a9f', '#a5adb1', '#868e93')
const RUST = tones('#9a5b3a', '#84492e', '#b06d45')
const STEEL = tones('#6f7b86', '#66727d')

type Pixel = { c: number[]; /** How far it stands out (in pixels). */ h: number; glow?: number }

/** Courses of blocks, `n` across and `rows` up, with their joints. */
const courses = (x: number, y: number, seed: number, n: number, rows: number, tone: number[][], joint: string): Pixel => {
  const r = Math.floor((y / TILE_PX) * rows)
  const u = x / TILE_PX + (r % 2 ? 0.5 / n : 0)
  const i = Math.floor(u * n) % n
  const [fx, fy] = [((u * n) % 1) * (TILE_PX / n), ((y / TILE_PX) * rows) % 1 * (TILE_PX / rows)]
  if (fx < 1.2 || fy < 1.2) return { c: rgb(joint), h: 0 }
  const own = hash(i + seed * 7, r + seed * 13)
  const speck = hash(x + seed * 31, y + seed * 17)
  return { c: tone[Math.floor((own * 0.8 + speck * 0.2) * tone.length)], h: 1.4 + own * 0.5 + speck * 0.2 }
}

const DRAW: Record<Tile, (x: number, y: number, s: number) => Pixel> = {
  grass: (x, y, s) => {
    const k = noise(x * 0.22 + s * 40, y * 0.22) * 2.6 + hash(x + s * 91, y) * 2.2
    return { c: GRASS[Math.min(4, Math.floor(k))], h: hash(x + s * 91, y) * 0.9 }
  },
  grassSide: (x, y, s) => {
    const depth = TILE_PX - 1 - y
    const hang = 4 + hash(x + s * 57, 5) * 7
    return depth < hang ? { c: GRASS[Math.floor(hash(x, y + s * 9) * 3.6)], h: 1.6 } : DRAW.dirt(x, y, s)
  },
  dirt: (x, y, s) => {
    const k = noise(x * 0.3 + s * 40, y * 0.3 + 9)
    const pebble = noise(x * 0.5 + s * 11, y * 0.5 + 70) > 0.82
    if (pebble) return { c: rgb('#8b8279'), h: 1.3 }
    return { c: DIRT[Math.min(3, Math.floor(k * 2.4 + hash(x + s * 3, y) * 1.3))], h: k * 1.2 + hash(x + s * 3, y) * 0.4 }
  },
  soil: (x, y, s) => {
    const furrow = Math.abs(((y / TILE_PX) * 2) % 1 - 0.5)
    return { c: SOIL[furrow < 0.2 || hash(x + s * 5, y) > 0.86 ? 1 : 0], h: furrow * 5 + hash(x + s * 5, y) * 0.5 }
  },
  sand: (x, y, s) => ({ c: SAND[Math.floor(noise(x * 0.4 + s * 40, y * 0.16) * 1.8 + hash(x + s, y) * 1.1)], h: noise(x * 0.18 + s * 40, y * 0.35) * 2 }),
  stone: (x, y, s) => courses(x, y, s, 2, 3, STONE, '#5d5852'),
  woodTop: (x, y, s) => {
    const i = Math.floor(x / 8)
    if (x % 8 < 1) return { c: rgb('#5f4226'), h: 0 }
    return { c: WOOD[Math.floor(noise(x * 0.7 + s * 9 + i * 5, y * 0.12 + i * 7) * 2.9)], h: 1.2 }
  },
  woodSide: (x, y, s) => {
    if (x < 3 || x > TILE_PX - 4) return { c: rgb('#76542f'), h: 2 }
    const i = Math.floor(y / 6.4)
    if (y % 6.4 < 1) return { c: rgb('#5f4226'), h: 0 }
    return { c: WOOD[Math.floor(noise(x * 0.12 + i * 7 + s * 9, y * 0.7 + i * 5) * 2.9)], h: 1.2 }
  },
  straw: (x, y, s) => {
    if (Math.abs(y - 8) < 1.5 || Math.abs(y - 22) < 1.5) return { c: rgb('#7a5a36'), h: 2 }
    const k = noise((x + y * 0.35) * 0.9 + s * 40, y * 0.18)
    return { c: STRAW[Math.min(3, Math.floor(k * 4))], h: k * 2 }
  },
  brick: (x, y, s) => courses(x, y, s, 3, 5, BRICK, '#c2b193'),
  iron: (x, y, s) => {
    const wave = Math.sin((x / TILE_PX) * Math.PI * 2 * 5)
    const rust = noise(x * 0.16 + s * 40, y * 0.1 + s * 3) > 0.6
    return { c: (rust ? RUST : IRON)[Math.floor(hash(x + s, y >> 1) * 2.99)], h: 1.5 + wave * 1.4 }
  },
  steel: (x, y, s) => {
    const [i, j] = [x % 16, y % 16]
    if (i < 1 || j < 1) return { c: rgb('#3c444c'), h: 0 }
    const rivet = [3, 13].some((a) => [3, 13].some((b) => Math.hypot(i - a, j - b) < 1.2))
    return rivet ? { c: rgb('#b4bdc4'), h: 2.2 } : { c: STEEL[hash((x >> 4) + s * 3, (y >> 4) + s) > 0.5 ? 1 : 0], h: 1.2 }
  },
  alloy: (x, y) => {
    const line = (x === 9 && y > 7 && y < 24) || (y === 23 && x > 8 && x < 23) || (x === 22 && y > 14 && y < 24) || (y === 9 && x > 15 && x < 27) || (x === 16 && y > 4 && y < 10)
    if (line) return { c: rgb('#46d3dd'), h: 0.6, glow: 1 }
    const edge = x < 4 || y < 4 || x > 27 || y > 27
    return { c: rgb(edge ? '#1f363d' : hash(x >> 2, y >> 2) > 0.8 ? '#335660' : '#2c4a53'), h: edge ? 2 : 1 }
  },
}
DRAW.dirt = ((bare) => (x: number, y: number, s: number) => (s >= VARIANTS ? { c: PATH[Math.floor(noise(x * 0.3 + s * 40, y * 0.3) * 1.9 + hash(x, y + s) * 1.05)], h: noise(x * 0.3 + s * 40, y * 0.3) * 1.2 } : bare(x, y, s)))(DRAW.dirt)

const COLUMNS = TILES.length + 1
const W = COLUMNS * TILE_PX
const H = VARIANTS * TILE_PX

/** The tiles in one picture, and their relief in another. */
export function makeTiles() {
  const color = new Uint8Array(W * H * 4)
  const relief = new Uint8Array(W * H * 4)
  const high = new Float32Array(TILE_PX * TILE_PX)
  for (let t = 0; t < COLUMNS; t++)
    for (let s = 0; s < VARIANTS; s++) {
      // (The last column: the paths' trodden dirt.)
      const tile = TILES[t] ?? 'dirt'
      const seed = t < TILES.length ? s : s + VARIANTS
      for (let y = 0; y < TILE_PX; y++)
        for (let x = 0; x < TILE_PX; x++) {
          const p = DRAW[tile](x, y, seed)
          high[y * TILE_PX + x] = p.h
          const i = ((s * TILE_PX + y) * W + t * TILE_PX + x) * 4
          color.set([...p.c, 255 - (p.glow ?? 0) * 255], i)
        }
      const at = (x: number, y: number) => high[((y + TILE_PX) % TILE_PX) * TILE_PX + ((x + TILE_PX) % TILE_PX)]
      for (let y = 0; y < TILE_PX; y++)
        for (let x = 0; x < TILE_PX; x++) {
          const n = [(at(x - 1, y) - at(x + 1, y)) * 0.32, (at(x, y - 1) - at(x, y + 1)) * 0.32, 1]
          const l = Math.hypot(...n)
          relief.set([...n.map((v) => Math.round((v / l) * 127 + 128)), 255], ((s * TILE_PX + y) * W + t * TILE_PX + x) * 4)
        }
    }
  const texture = (data: Uint8Array<ArrayBuffer>, space: T.ColorSpace) => {
    const x = new T.DataTexture(data, W, H)
    x.magFilter = x.minFilter = T.NearestFilter
    x.colorSpace = space
    x.needsUpdate = true
    return x
  }
  return { color: texture(color, T.SRGBColorSpace), relief: texture(relief, T.NoColorSpace) }
}

/** Which tile a cube shows on a side: the top, or round it. */
export function tileOf(cell: number, isTop: boolean): number {
  const kind = kindOf(cell)
  const facing = (cell >> 9) & 3
  let tile: Tile
  if (kind === 'dirt') tile = facing === 1 ? (isTop ? 'grass' : 'grassSide') : facing === 2 && isTop ? 'soil' : 'dirt'
  else if (kind === 'wood') tile = isTop ? 'woodTop' : 'woodSide'
  else tile = kind as Tile
  if (tile === 'dirt' && isTop && facing === 0) return COLUMNS - 1
  return TILES.indexOf(tile)
}
/** Where a tile lies in the picture: its lower left corner and its size. */
export const tileAt = (tile: number, variant: number) => ({ u: (tile * TILE_PX) / W, v: (variant * TILE_PX) / H, w: TILE_PX / W, h: TILE_PX / H })
export const TILE_VARIANTS = VARIANTS
