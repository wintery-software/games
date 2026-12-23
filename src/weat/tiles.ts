// The land's own pictures: each side of each kind of cube a tile of TILE_PX pixels a side, drawn here in the
// material's colours, with a normal map beside it for the lights to read its relief by. Colour only: no light, and
// no shade, is drawn into a tile. A tile's alpha says how much of it glows: 255, none; down to 128, a lamp behind it at
// night; 0, all of it, always (the alloy's lines).

import * as T from 'three'

import { FINE_TILES, type FineTile } from './fine'
import { kindOf } from './kinds'
import { hash, noise } from './land'

export const TILE_PX = 32
const VARIANTS = 4
const TILES = ['grass', 'grassSide', 'dirt', 'soil', 'sand', 'stone', 'woodTop', 'woodSide', 'straw', 'brick', 'iron', 'steel', 'alloy', 'dryGrass', 'dryGrassSide'] as const
/** The materials a town is built of, each with four looks (its facing): the colours it is drawn in. */
const LOOKS = {
  asphalt: [['#54575c', '#4e5156', '#5a5d62'], ['#6e6f70', '#686969', '#757676'], ['#8a8882', '#84827c', '#918f89'], ['#4f93b5', '#4a8dae', '#569abc']],
  concrete: [['#bdb9b0', '#b7b3a9', '#c3bfb6'], ['#a9a69f', '#a3a099', '#afaca5'], ['#d2cfc7', '#ccc9c1', '#d8d5cd'], ['#85837e', '#7f7d78', '#8b8984']],
  gravel: [['#8f8a83', '#7d7871', '#a29d95', '#6f6a63'], ['#c2ab85', '#b59d77', '#cfb994', '#a88f69'], ['#b9b7b1', '#aeaca6', '#c5c3bd', '#a19f99'], ['#7a5b42', '#6b4e38', '#8a694e', '#5d432f']],
  plaster: [['#ebe7dd', '#e6e2d7', '#f0ece3'], ['#d8c7a6', '#d2c09e', '#decdae'], ['#a7a39b', '#a19d95', '#ada9a1'], ['#8b5a44', '#85543f', '#926049']],
  panel: [['#d9dcdc', '#d3d6d6', '#dfe2e2'], ['#8fa0ac', '#8999a5', '#96a7b3'], ['#4b5157', '#464b51', '#51575d'], ['#c4b596', '#beae8f', '#cabb9d']],
  tile: [['#b5634a', '#a7573f', '#c27057'], ['#85786a', '#7a6e61', '#908374'], ['#565b61', '#4e5358', '#5f646a'], ['#a0764a', '#926a41', '#ad8355']],
  window: [['#ebe7dd'], ['#d8c7a6'], ['#59646d'], ['#4b5157']],
} as const
type Look = keyof typeof LOOKS
const isLook = (k: string | null): k is Look => !!k && Object.hasOwn(LOOKS, k)
type Tile = (typeof TILES)[number]

const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const tones = (...h: string[]) => h.map(rgb)
const GRASS = tones('#5f9440', '#6b9f45', '#77a84b', '#548a3c', '#86b155')
const DIRT = tones('#8a6442', '#7d5a3a', '#987250', '#6d4d32')
const DRY = tones('#c2a55f', '#b5974f', '#cdb26c', '#a88d4a', '#d6bf80')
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

const GLASS = tones('#50697a', '#597384', '#475f6f')
const LAMPLIGHT = 0.42
/** One look of a town's material. */
const drawLook = (kind: Look, look: number, x: number, y: number, s: number): Pixel => {
  const tone = tones(...LOOKS[kind][look])
  const speck = hash(x + s * 31 + look * 7, y + s * 17)
  const any = tone[Math.floor(speck * tone.length)]
  if (kind === 'asphalt') return { c: any, h: speck * (look === 3 ? 0.3 : 0.7) }
  if (kind === 'gravel') {
    const k = hash((x + (y >> 1)) >> 1, (y + s * 40 + look * 90) >> 1)
    return { c: tone[Math.floor(k * tone.length)], h: k * 2.4 + speck * 0.4 }
  }
  if (kind === 'concrete') {
    // (Pavement is cast in slabs; walls and kerbs, all of a piece.)
    if (look === 0 && (x < 1 || y < 1)) return { c: rgb('#9a968d'), h: 0 }
    return { c: tone[Math.floor((noise(x * 0.2 + s * 40, y * 0.2) * 0.7 + speck * 0.3) * tone.length)], h: 1 + speck * 0.35 }
  }
  if (kind === 'plaster') return { c: tone[Math.floor((noise(x * 0.3 + s * 40, y * 0.3 + look * 9) * 0.6 + speck * 0.4) * tone.length)], h: speck * 0.5 }
  if (kind === 'panel') {
    const seam = x % 8 < 1
    return { c: seam ? tone[1] : tone[Math.floor(hash((x >> 3) + s * 5, look) * tone.length)], h: seam ? 0 : 1.1 }
  }
  if (kind === 'tile') {
    const row = Math.floor(y / 6.4)
    const u = (x + (row % 2) * 4) % 8
    const v = y % 6.4
    return { c: tone[Math.floor(hash(((x + (row % 2) * 4) >> 3) + s * 9, row + look * 5) * tone.length)], h: u < 1 ? 0 : 0.6 + (6.4 - v) * 0.3 }
  }
  // A window: glass in its frame, in a wall of the look's colour; the third and the fourth, glass from edge to edge.
  const isWide = look > 1
  const [edgeX, edgeY] = isWide ? [1, 2] : [5, 5]
  if (x < edgeX || x > TILE_PX - 1 - edgeX || y < edgeY || y > TILE_PX - 1 - edgeY) return { c: tone[0], h: 1.6 }
  const bar = isWide ? y === 11 : x === 15 || x === 16 || x === edgeX || y === edgeY || x === TILE_PX - 1 - edgeX || y === TILE_PX - 1 - edgeY
  if (bar) return { c: rgb(isWide ? '#7f8a92' : '#f4f2ec'), h: 1.1 }
  return { c: GLASS[Math.floor(noise(x * 0.12 + y * 0.12 + s * 5, s * 9) * 2.99)], h: 0.4, glow: s === 1 || (s === 2 && !isWide) ? LAMPLIGHT : 0 }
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
  dryGrass: (x, y, s) => {
    const k = noise(x * 0.22 + s * 40, y * 0.22) * 2.6 + hash(x + s * 91, y) * 2.2
    return { c: DRY[Math.min(4, Math.floor(k))], h: hash(x + s * 91, y) * 0.9 }
  },
  dryGrassSide: (x, y, s) => (TILE_PX - 1 - y < 3 + hash(x + s * 57, 5) * 5 ? { c: DRY[Math.floor(hash(x, y + s * 9) * 3.6)], h: 1.6 } : DRAW.dirt(x, y, s)),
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

const grey = (k: number) => [1, 1, 1].map(() => Math.round(Math.max(0, Math.min(1, k)) * 255))
/** The tiles of what is drawn finer (fine.ts): nearly white, for its tones to colour them. */
const FINE: Record<FineTile, (x: number, y: number, s: number) => Pixel> = {
  smooth: (x, y, s) => ({ c: grey(0.965 + noise(x * 0.13 + s * 40, y * 0.13) * 0.014 + hash(x + s * 31, y) * 0.012), h: 1 }),
  lawn: (x, y, s) => ({ c: grey(0.84 + noise(x * 0.2 + s * 40, y * 0.2) * 0.1 + hash(x + s * 91, y) * 0.06), h: hash(x + s * 91, y) * 0.4 }),
  grit: (x, y, s) => ({ c: grey(0.78 + hash((x + s * 40) >> 1, y >> 1) * 0.14 + noise(x * 0.16 + s * 40, y * 0.16) * 0.08), h: hash((x + s * 40) >> 1, y >> 1) * 0.7 }),
  flags: (x, y, s) => ({ c: grey(x < 1 || y < 1 ? 0.84 : 0.945 + noise(x * 0.13 + s * 40, y * 0.13) * 0.03 + hash(x + s * 31, y) * 0.015), h: 1 }),
  bond: (x, y, s) => {
    const row = Math.floor(y / 4)
    const u = x + (row % 2) * 4
    if (y % 4 < 1) return { c: grey(0.86), h: 0.7 }
    return { c: grey((u % 8 < 1 ? 0.87 : 0.9) + hash((u >> 3) % 4 + s * 7, row) * 0.09), h: 1 }
  },
  slats: (x, y) => ({ c: grey(y % 4 < 1.5 ? 0.55 : 0.95), h: y % 4 < 1.5 ? 0 : 1.2 }),
  // Metal sheet, folded; shingles, row over row; tiles of clay, round, one over another; and cells that take the sun.
  ribs: (x, y, s) => ({ c: grey(0.9 + hash(x >> 2, s * 5) * 0.05 + noise(x * 0.2 + s * 40, y * 0.05) * 0.03), h: x % 8 < 2 ? 2 : 0.6 }),
  shingle: (x, y, s) => {
    const row = Math.floor(y / 4)
    const tab = Math.floor((x + (row % 2) * 3 + (row % 3)) / 6)
    return { c: grey(0.8 + hash(tab + s * 13, row + s * 29) * 0.17), h: 1.6 - (y % 4) * 0.4 }
  },
  clay: (x, y, s) => ({ c: grey(0.83 + hash((x >> 3) + s * 13, (y >> 3) + s * 29) * 0.15), h: Math.sin(((x % 8) / 8) * Math.PI) * 2.4 + (y % 8) * -0.15 }),
  solar: (x, y, s) => (x % 16 < 1 || y % 16 < 1 ? { c: grey(0.98), h: 1.2 } : { c: [grey(0.4)[0] + Math.round(hash((x >> 4) + s * 7, (y >> 4) + s) * 10), 112, 134], h: 1 }),
  pane: (x, y, s) => ({ c: PANE[Math.floor(noise((x + y) * 0.09 + s * 5, s * 9) * 2.99)], h: 1, glow: s === 1 ? LAMPLIGHT : 0 }),
}
const PANE = tones('#4a5e6b', '#55697a', '#40525e')

const LOOK_KEYS = Object.keys(LOOKS) as Look[]
/** The paths' trodden dirt has a column of its own, after the others; the town's materials come after that, and then those of what is drawn finer. */
const PATH_COLUMN = TILES.length
const FINE_COLUMN = PATH_COLUMN + 1 + LOOK_KEYS.length * 4
const COLUMNS = FINE_COLUMN + FINE_TILES.length
const W = COLUMNS * TILE_PX
const H = VARIANTS * TILE_PX

/** How many tiles there are across that picture, and up it. */
export const TILE_GRID = [COLUMNS, VARIANTS] as const

/** The tiles in one picture, and their relief in another. */
export function makeTiles() {
  const color = new Uint8Array(W * H * 4)
  const relief = new Uint8Array(W * H * 4)
  const high = new Float32Array(TILE_PX * TILE_PX)
  for (let t = 0; t < COLUMNS; t++)
    for (let s = 0; s < VARIANTS; s++) {
      const look = t - PATH_COLUMN - 1
      const draw = (x: number, y: number) => (t >= FINE_COLUMN ? FINE[FINE_TILES[t - FINE_COLUMN]](x, y, s) : look >= 0 ? drawLook(LOOK_KEYS[look >> 2], look & 3, x, y, s) : t === PATH_COLUMN ? DRAW.dirt(x, y, s + VARIANTS) : DRAW[TILES[t]](x, y, s))
      for (let y = 0; y < TILE_PX; y++)
        for (let x = 0; x < TILE_PX; x++) {
          const p = draw(x, y)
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
  if (isLook(kind)) {
    // (The top of a wall with a window in it is a roof's edge.)
    const [k, look] = kind === 'window' && isTop ? (['concrete', 2] as const) : ([kind, facing] as const)
    return PATH_COLUMN + 1 + LOOK_KEYS.indexOf(k) * 4 + look
  }
  let tile: Tile
  if (kind === 'dirt') tile = facing === 1 ? (isTop ? 'grass' : 'grassSide') : facing === 3 ? (isTop ? 'dryGrass' : 'dryGrassSide') : facing === 2 && isTop ? 'soil' : 'dirt'
  else if (kind === 'wood') tile = isTop ? 'woodTop' : 'woodSide'
  else tile = kind as Tile
  if (tile === 'dirt' && isTop && facing === 0) return PATH_COLUMN
  return TILES.indexOf(tile)
}
/** Where a tile of what is drawn finer is. */
export const fineTile = (k: FineTile) => FINE_COLUMN + FINE_TILES.indexOf(k)
/** The colour of a cell's top from far off (red, green, blue: 0 to 255); null for what has no tile of its own here. */
export function farTone(cell: number): readonly number[] | null {
  const kind = kindOf(cell)
  const facing = (cell >> 9) & 3
  if (kind === 'window') return rgb(LOOKS.concrete[2][0])
  if (isLook(kind)) return rgb(LOOKS[kind][facing][0])
  if (kind === 'dirt') return [PATH, GRASS, SOIL, DRY][facing][0]
  return null
}
/** Where a tile lies in the picture: its lower left corner and its size. */
export const tileAt = (tile: number, variant: number) => ({ u: (tile * TILE_PX) / W, v: (variant * TILE_PX) / H, w: TILE_PX / W, h: TILE_PX / H })
export const TILE_VARIANTS = VARIANTS
