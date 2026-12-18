// The surfaces anycube's worlds are made of, painted by code: each a material's own colour and pattern, its
// relief (as a normal map) and how rough it is from place to place, never light falling on it (see CLAUDE.md).
// Each is a square that repeats, laid on the columns in the board's own measure (see worldUV), so that the grain
// runs on from one column to the next.

import * as THREE from 'three'

import { seeded } from '@/shared/random'

/** A surface's picture: its side in pixels, and how much of the board it covers (mm). */
export const SURFACE_PX = 512
export const SURFACE_SPAN = 400

/** The surfaces there are. */
export type SurfaceKind = 'sandstone' | 'slate' | 'obsidian' | 'clay' | 'marble' | 'metal' | 'water'

/** The three pictures of a surface: its colour (sRGB), its relief, its roughness (a factor on the material's own). */
export type Surface = { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

/** Smooth noise that repeats every `period` cells, from a seed: values in 0–1. */
function noise(period: number, seed: number) {
  const rnd = seeded(seed)
  const grid = new Float32Array(period * period)
  for (let i = 0; i < grid.length; i++) grid[i] = rnd()
  const at = (x: number, y: number) => grid[(((y % period) + period) % period) * period + (((x % period) + period) % period)]
  return (u: number, v: number) => {
    const x = u * period
    const y = v * period
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const fx = x - x0
    const fy = y - y0
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
    return a + (b - a) * sy
  }
}

/** Noise of several sizes summed, each half the one before (fractal), that repeats: values about 0–1. */
function fbm(base: number, octaves: number, seed: number) {
  const layers = Array.from({ length: octaves }, (_, i) => noise(base << i, seed + i * 101))
  return (u: number, v: number) => {
    let sum = 0
    let amp = 0.5
    let total = 0
    for (const n of layers) {
      sum += n(u, v) * amp
      total += amp
      amp /= 2
    }
    return sum / total
  }
}

/** Cells round points scattered at random, that repeat: the distance to the nearest point and to the next (0–1, in cells). */
function cells(count: number, seed: number) {
  const rnd = seeded(seed)
  const pts = Array.from({ length: count * count }, (_, i) => [((i % count) + rnd()) / count, (Math.floor(i / count) + rnd()) / count])
  return (u: number, v: number) => {
    let d1 = 9
    let d2 = 9
    const cx = Math.floor(u * count)
    const cy = Math.floor(v * count)
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const gx = cx + i
        const gy = cy + j
        const p = pts[(((gy % count) + count) % count) * count + (((gx % count) + count) % count)]
        const px = p[0] + Math.floor(gx / count)
        const py = p[1] + Math.floor(gy / count)
        const d = Math.hypot(px - u, py - v) * count
        if (d < d1) {
          d2 = d1
          d1 = d
        } else if (d < d2) d2 = d
      }
    return [d1, d2]
  }
}

type Paint = (u: number, v: number) => { rgb: [number, number, number]; height: number; rough: number }

const mix = (a: number[], b: number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const hex = (c: string) => {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** How each surface is painted: its colours, its relief (0–1, high is out), and its roughness (0–1, a factor). */
function painter(kind: SurfaceKind, cracked: boolean): Paint {
  const grain = fbm(4, 6, 11)
  const fine = fbm(32, 3, 23)
  const big = fbm(2, 3, 37)
  const crack = cells(5, 53)
  /** A crack's line: 1 on it, 0 away from it. */
  const cracks = (u: number, v: number, wide: number) => (cracked ? 1 - smooth(0, wide, crack(u, v)[1] - crack(u, v)[0]) : 0)
  switch (kind) {
    case 'sandstone': {
      // Layers laid down one on another, a little wavy, with darker and paler beds and a sandy grain.
      const a = hex('#d9b98f')
      const b = hex('#b88a5c')
      const c = hex('#efd9b6')
      return (u, v) => {
        const bed = Math.sin((v + grain(u, v) * 0.35) * Math.PI * 2 * 6) * 0.5 + 0.5
        const sand = fine(u, v)
        const k = cracks(u, v, 0.06)
        let rgb = mix(a, b, bed * 0.55)
        rgb = mix(rgb, c, Math.max(0, big(u, v) - 0.55) * 1.6)
        rgb = mix(rgb, [70, 50, 34], k * 0.8)
        return { rgb, height: 0.5 + (sand - 0.5) * 0.5 + bed * 0.12 - k * 0.6, rough: 0.92 - sand * 0.1 }
      }
    }
    case 'slate': {
      // Cleaved grey-blue rock: flat sheets with chipped edges, flecks of mica.
      const a = hex('#8a95a1')
      const b = hex('#606a76')
      return (u, v) => {
        const sheet = Math.floor((v + grain(u, v) * 0.15) * 9) / 9
        const n = grain(u + sheet, v)
        const fleck = fine(u, v) > 0.78 ? 1 : 0
        const k = cracks(u, v, 0.08)
        let rgb = mix(a, b, n)
        rgb = mix(rgb, [150, 160, 170], fleck * 0.35)
        rgb = mix(rgb, [20, 22, 26], k * 0.85)
        return { rgb, height: 0.5 + (n - 0.5) * 0.7 + sheet * 0.2 - k * 0.7, rough: 0.72 - fleck * 0.35 }
      }
    }
    case 'obsidian': {
      // Volcanic glass: near black, smooth, with faint flow bands and a few dull, rough patches of ash.
      const a = hex('#0d0b10')
      const b = hex('#231c26')
      return (u, v) => {
        const flow = Math.sin((u * 3 + grain(u, v) * 2.4) * Math.PI * 2) * 0.5 + 0.5
        const ash = smooth(0.62, 0.75, big(u, v))
        const k = cracks(u, v, 0.05)
        let rgb = mix(a, b, flow * 0.5)
        rgb = mix(rgb, [58, 50, 54], ash * 0.6)
        return { rgb, height: 0.5 + flow * 0.05 + (fine(u, v) - 0.5) * ash * 0.3 - k * 0.6, rough: 0.12 + ash * 0.7 + k * 0.4 }
      }
    }
    case 'clay': {
      // Sun-baked red earth, dried into plates with cracks between.
      const a = hex('#b5603c')
      const b = hex('#8c4128')
      const c = hex('#d48a5f')
      const mud = cells(7, 71)
      return (u, v) => {
        const [d1, d2] = mud(u, v)
        const seam = 1 - smooth(0, 0.04, d2 - d1)
        const n = grain(u, v)
        const k = Math.max(seam * 0.45, cracks(u, v, 0.08))
        let rgb = mix(a, b, n)
        rgb = mix(rgb, c, Math.max(0, fine(u, v) - 0.6) * 1.5)
        rgb = mix(rgb, [52, 24, 16], k * 0.75)
        return { rgb, height: 0.55 + (n - 0.5) * 0.3 - k * 0.55 + (d1 < 0.5 ? 0.04 : 0), rough: 0.95 }
      }
    }
    case 'marble': {
      // Polished pale marble, rose and white, with soft veins.
      const a = hex('#f3e6e4')
      const b = hex('#e2b9bd')
      return (u, v) => {
        const t = grain(u, v)
        const vein = Math.pow(1 - Math.abs(Math.sin((u + v + t * 2.2) * Math.PI * 3)), 12)
        const k = cracks(u, v, 0.04)
        let rgb = mix(a, b, big(u, v) * 0.7)
        rgb = mix(rgb, [176, 120, 130], vein * 0.5)
        rgb = mix(rgb, [90, 60, 66], k * 0.7)
        return { rgb, height: 0.5 - vein * 0.04 - k * 0.5, rough: 0.22 + vein * 0.15 + k * 0.4 }
      }
    }
    case 'metal': {
      // Dark brushed steel: fine strokes one way, slightly uneven.
      const streak = fbm(2, 2, 91)
      return (u, v) => {
        const s = streak(u * 0.05, v * 8) * 0.6 + fine(u * 0.2, v * 4) * 0.4
        const k = cracks(u, v, 0.04)
        const g = 118 + s * 40
        const rgb = mix([g, g + 2, g + 6], [10, 10, 12], k)
        return { rgb, height: 0.5 + (s - 0.5) * 0.12 - k * 0.5, rough: 0.28 + s * 0.22 + k * 0.4 }
      }
    }
    case 'water': {
      // Still water: no colour of its own to speak of; its ripples are all there is.
      return (u, v) => ({ rgb: [8, 16, 22], height: grain(u, v) * 0.6 + fine(u, v) * 0.4, rough: 1 })
    }
  }
}

/** A surface's three pictures as data: colour, relief, roughness (RGBA, SURFACE_PX square). */
export type SurfaceData = { color: Uint8Array; normal: Uint8Array; rough: Uint8Array }

/** A surface's pictures painted (and cracked, if asked: the same surface split by cracks), as data. */
export function paintSurface(kind: SurfaceKind, cracked = false): SurfaceData {
  const n = SURFACE_PX
  const paint = painter(kind, cracked)
  const color = new Uint8Array(n * n * 4)
  const rough = new Uint8Array(n * n * 4)
  const height = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const p = paint(x / n, y / n)
      const i = y * n + x
      color.set([p.rgb[0], p.rgb[1], p.rgb[2], 255], i * 4)
      const r = Math.round(Math.max(0, Math.min(1, p.rough)) * 255)
      rough.set([r, r, r, 255], i * 4)
      height[i] = p.height
    }
  // The relief as a normal map: the slope of the height, across and down (the picture repeats, so it wraps).
  const normal = new Uint8Array(n * n * 4)
  const strength = 6
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const h = (dx: number, dy: number) => height[((y + dy + n) % n) * n + ((x + dx + n) % n)]
      const sx = (h(1, 0) - h(-1, 0)) * strength
      const sy = (h(0, 1) - h(0, -1)) * strength
      const l = Math.hypot(sx, sy, 1)
      normal.set([((-sx / l) * 0.5 + 0.5) * 255, ((sy / l) * 0.5 + 0.5) * 255, ((1 / l) * 0.5 + 0.5) * 255, 255], (y * n + x) * 4)
    }
  return { color, normal, rough }
}

const made = new Map<string, Surface>()
const keyOf = (kind: SurfaceKind, cracked: boolean) => `${kind}${cracked ? '+' : ''}`

function texturesOf({ color, normal, rough }: SurfaceData): Surface {
  const n = SURFACE_PX
  const texture = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  return { map: texture(color, true), normalMap: texture(normal, false), roughnessMap: texture(rough, false) }
}

/** A surface's pictures, painted once (here and now, unless `prepare` has had them painted already). */
export function surface(kind: SurfaceKind, cracked = false): Surface {
  const key = keyOf(kind, cracked)
  const kept = made.get(key)
  if (kept) return kept
  const s = texturesOf(paintSurface(kind, cracked))
  made.set(key, s)
  return s
}

let worker: Worker | null = null
const asked = new Set<string>()

/**
 * Has these surfaces painted aside, off the page's thread (a worker), so that none needs painting when it is
 * first asked for: painting one takes a tenth of a second or more, a stall in the middle of play.
 */
export function prepare(kinds: [SurfaceKind, boolean][]) {
  if (typeof Worker === 'undefined') return
  for (const [kind, cracked] of kinds) {
    const key = keyOf(kind, cracked)
    if (made.has(key) || asked.has(key)) continue
    asked.add(key)
    if (!worker) {
      worker = new Worker(new URL('./painter.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<{ key: string } & SurfaceData>) => {
        if (!made.has(e.data.key)) made.set(e.data.key, texturesOf(e.data))
      }
    }
    worker.postMessage({ key, kind, cracked })
  }
}

/**
 * Lays the surfaces' pictures on a box-like shape in the board's own measure (mm, from `at`): each face by the
 * axes along it, so that a pattern runs on across neighbouring columns and stays the same size on all of them.
 */
export function worldUV(g: THREE.BufferGeometry, at: THREE.Vector3, unit = 1) {
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * unit + at.x
    const y = p.getY(i) * unit + at.y
    const z = p.getZ(i) * unit + at.z
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    let u: number
    let v: number
    if (ay >= ax && ay >= az) [u, v] = [x, z]
    else if (ax >= az) [u, v] = [z, y]
    else [u, v] = [x, y]
    uv[i * 2] = u / SURFACE_SPAN
    uv[i * 2 + 1] = v / SURFACE_SPAN
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

/** A carpet's pile: its picture's side in pixels, and the strands across it. */
const PILE_PX = 512
const PILE_STRANDS = 40

let pileMap: THREE.DataTexture | null = null

/**
 * A carpet's long pile, seen from above: how high the strand at each place reaches (alpha, 0–1 of the pile), and
 * which way its side faces (the rest: a normal map).
 */
export function pileTexture() {
  if (pileMap) return pileMap
  const n = PILE_PX
  const cell = n / PILE_STRANDS
  const reach = cell * 0.8
  const random = seeded(11)
  const high = new Float32Array(n * n)
  const wrap = (v: number) => ((v % n) + n) % n
  // Strand by strand, one to a cell, each round and highest in its middle.
  for (let j = 0; j < PILE_STRANDS; j++)
    for (let i = 0; i < PILE_STRANDS; i++) {
      const tall = 0.45 + random() * 0.55
      const cx = (i + 0.5 + (random() - 0.5) * 0.7) * cell
      const cy = (j + 0.5 + (random() - 0.5) * 0.7) * cell
      for (let y = Math.ceil(cy - reach); y < cy + reach; y++)
        for (let x = Math.ceil(cx - reach); x < cx + reach; x++) {
          const r2 = ((x - cx) ** 2 + (y - cy) ** 2) / reach ** 2
          if (r2 >= 1) continue
          const at = wrap(y) * n + wrap(x)
          high[at] = Math.max(high[at], tall * (1 - r2))
        }
    }
  const data = new Uint8Array(n * n * 4)
  const at = (x: number, y: number) => high[wrap(y) * n + wrap(x)]
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const nx = -(at(x + 1, y) - at(x - 1, y)) * cell * 0.35
      const ny = -(at(x, y + 1) - at(x, y - 1)) * cell * 0.35
      const l = Math.hypot(nx, ny, 1)
      data.set([((nx / l) * 0.5 + 0.5) * 255, ((ny / l) * 0.5 + 0.5) * 255, ((1 / l) * 0.5 + 0.5) * 255, Math.round(at(x, y) * 255)], (y * n + x) * 4)
    }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  pileMap = t
  return t
}

/** How many of the sky's noise units the baked noise holds across before it repeats. */
export const FBM_PERIOD = 8

let skyNoise: THREE.DataTexture | null = null

/**
 * The sky's moving noise, baked once (four octaves of value noise, 512 px, repeating every FBM_PERIOD units both
 * ways), so that the sky's shader reads it from a texture each frame instead of working it out for every pixel.
 */
export function fbmTexture() {
  if (skyNoise) return skyNoise
  const n = 512
  const random = seeded(17)
  const data = new Uint8Array(n * n)
  const sum = new Float32Array(n * n)
  let amp = 0.5
  for (let o = 0; o < 4; o++) {
    const cells = FBM_PERIOD << o
    const lattice = Float32Array.from({ length: cells * cells }, () => random())
    const at = (i: number, j: number) => lattice[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)]
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * cells
      const j = Math.floor(fy)
      let ty = fy - j
      ty = ty * ty * (3 - 2 * ty)
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells
        const i = Math.floor(fx)
        let tx = fx - i
        tx = tx * tx * (3 - 2 * tx)
        const a = at(i, j) + (at(i + 1, j) - at(i, j)) * tx
        const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * tx
        sum[y * n + x] += amp * (a + (b - a) * ty)
      }
    }
    amp *= 0.5
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.round(Math.min(1, sum[i]) * 255)
  const fbm = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType)
  fbm.wrapS = fbm.wrapT = THREE.RepeatWrapping
  fbm.magFilter = THREE.LinearFilter
  fbm.minFilter = THREE.LinearMipmapLinearFilter
  fbm.generateMipmaps = true
  fbm.needsUpdate = true
  skyNoise = fbm
  return fbm
}

/** How many cells the baked points of light hold across before they repeat. */
export const POINTS_PERIOD = 64

let pointsMap: THREE.DataTexture | null = null

/**
 * Points of light on a grid of cells, one to each, baked once (the sky's stars and embers, the stars in the black
 * hole): red, the cell's own number (0 to 1, for which of them are lit, and when they twinkle); green, how near the
 * point (1 on it, 0 a quarter of a cell off and beyond), so that it can be drawn any size and stays sharp; blue,
 * another number of the cell's own (its tint).
 */
export function pointsTexture() {
  if (pointsMap) return pointsMap
  const px = 16
  const n = POINTS_PERIOD * px
  const random = seeded(23)
  const data = new Uint8Array(n * n * 4)
  for (let j = 0; j < POINTS_PERIOD; j++)
    for (let i = 0; i < POINTS_PERIOD; i++) {
      const own = random() * 255
      const tint = random() * 255
      // (On a pixel of the picture, so that its brightest is not lost between two.)
      const cx = Math.floor((0.5 + (random() - 0.5) * 0.6) * px) + 0.5
      const cy = Math.floor((0.5 + (random() - 0.5) * 0.6) * px) + 0.5
      for (let y = 0; y < px; y++)
        for (let x = 0; x < px; x++) {
          const k = ((j * px + y) * n + i * px + x) * 4
          data[k] = own
          // (A little nearer than it is: read between pixels, a point loses some of its tip.)
          data[k + 1] = Math.max(0, 1 - (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / px) * 3.6) * 255
          data[k + 2] = tint
          data[k + 3] = 255
        }
    }
  const map = new THREE.DataTexture(data, n, n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  // (No smaller copies: averaged, the smallest points would go dim.)
  map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  pointsMap = map
  return map
}
