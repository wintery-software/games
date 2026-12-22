// The land as it was before anyone came: the village the first players come to, its fields, the river, the plateau
// with the ruins on it, and what the ancients left. Made from fixed numbers, the same every time; from then on the
// area is what its players made of it.

import { Grid, HEIGHT, SIZE, WATER_Y } from './grid'
import { cellOf, GRASS, kindOf, SOIL, type Facing, type Material } from './kinds'

/** Where a player comes into the world: the village's square. */
export const BIRTHPLACE = { x: 47.5, z: 47.5 }

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const hash = (x: number, y: number) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}
export const noise = (x: number, y: number) => {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const f = x - i
  const g = y - j
  const u = f * f * (3 - 2 * f)
  const v = g * g * (3 - 2 * g)
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}
export const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15

const riverAt = (z: number) => 65 + 4 * Math.sin(z * 0.11 + 0.6) + 1.4 * Math.sin(z * 0.29)
/** How far from the river's bank: less than 0 in it. */
const riverD = (x: number, z: number) => Math.abs(x - riverAt(z)) - 3.4 - (noise(x * 0.5, z * 0.5) - 0.5) * 1.2
/** Less than 0 up on the plateau, to the north. */
const plateauD = (x: number, z: number) => x * 0.75 + z - 54 - 10 * (fbm(x * 0.1, z * 0.1) - 0.5)
const RAMP = [40, 25]
const rampK = (x: number, z: number) => 1 - step(1.6, 3, Math.abs((x - RAMP[0]) * 0.8 - (z - RAMP[1]) * 0.6))
const PATHS: [number, number][][] = [
  [[40, 25], [43, 33], [46, 40], [47.5, 47.5], [45, 56], [39, 64], [33, 74], [26, 86]],
  [[47.5, 47.5], [55, 49], [62, 49.5], [70, 49.5], [79, 53], [94, 60]],
  [[47.5, 47.5], [39, 46.5], [30, 50], [18, 57], [3, 62]],
  [[40, 25], [35, 17], [30, 6]],
]
const SEGMENTS = PATHS.flatMap((p) => p.slice(1).map((b, i) => [p[i], b] as const))
const segmentD = (x: number, z: number, a: readonly number[], b: readonly number[]) => {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
}
const pathD = (x: number, z: number) => Math.min(Math.hypot(x - 47.5, z - 47.5) - 3.6, ...SEGMENTS.map(([a, b]) => segmentD(x, z, a, b) - 0.95))

/** The fields: where each begins and how large it is. */
const FIELDS = [
  { x: 24, z: 54, w: 10, d: 7 },
  { x: 33, z: 34, w: 6, d: 6 },
]
const inField = (x: number, z: number, by = 0) => FIELDS.some((f) => x >= f.x - by && x < f.x + f.w + by && z >= f.z - by && z < f.z + f.d + by)

/** A code stone the land begins with, already running one of the examples (script.ts). */
export type FirstTablet = { x: number; y: number; z: number; example: 'scarecrow' | 'drone' | 'fort' }

export function makeLand(): { grid: Grid; tablets: FirstTablet[]; sheep: { x: number; z: number }[] } {
  const grid = new Grid()
  let seed = 7
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const top = new Uint8Array(SIZE * SIZE)
  const topOf = (x: number, z: number) => top[Math.min(SIZE - 1, Math.max(0, x)) * SIZE + Math.min(SIZE - 1, Math.max(0, z))]
  const taken = new Uint8Array(SIZE * SIZE)
  const take = (x0: number, z0: number, w: number, d: number) => {
    for (let x = Math.max(0, x0); x < Math.min(SIZE, x0 + w); x++) for (let z = Math.max(0, z0); z < Math.min(SIZE, z0 + d); z++) taken[x * SIZE + z] = 1
  }
  const isTaken = (x: number, z: number) => x < 0 || z < 0 || x >= SIZE || z >= SIZE || !!taken[x * SIZE + z]

  // ── The ground ──
  const B = { dirt: cellOf('dirt'), sand: cellOf('sand'), stone: cellOf('stone') }
  for (let x = 0; x < SIZE; x++)
    for (let z = 0; z < SIZE; z++) {
      const X = x + 0.5
      const Z = z + 0.5
      const p = plateauD(X, Z)
      const r = rampK(X, Z)
      const up = 3 * ((1 - step(-0.35, 0.35, p)) * (1 - r) + (1 - step(-4, 4, p)) * r)
      const far = step(9, 20, Math.hypot(X - 47.5, Z - 47.5))
      const hill = (fbm(X * 0.08 + 5, Z * 0.08) - 0.42) * 7 * far * step(2, 9, Math.abs(riverD(X, Z)))
      const rd = riverD(X, Z)
      const ground = rd < 0 ? 8 - 3 * (1 - step(-1.8, 0.4, rd)) : 8 + Math.max(0, hill) + up
      const h = Math.max(4, Math.min(HEIGHT - 9, Math.round(ground)))
      top[x * SIZE + z] = h
      const beach = rd < 1.1 + noise(X * 0.6, Z * 0.6) && h <= 8
      const bare = pathD(X, Z) < 0
      for (let y = 0; y < h; y++) {
        const depth = h - 1 - y
        let c = y < h - 3 || (depth < 3 && p < -0.3 && p > -1.4 && r < 0.4 && depth > 0) ? B.stone : B.dirt
        if (beach && depth < 3) c = B.sand
        else if (depth === 0 && c === B.dirt) c = inField(x, z) ? SOIL : bare ? B.dirt : GRASS
        grid.set(x, y, z, c)
      }
    }

  /** The ground made even under something to be built, and its height. */
  const level = (x0: number, z0: number, w: number, d: number) => {
    const heights: number[] = []
    for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) heights.push(topOf(x, z))
    const h = heights.sort((a, b) => a - b)[heights.length >> 1]
    for (let x = x0; x < x0 + w; x++)
      for (let z = z0; z < z0 + d; z++) {
        for (let y = h; y < HEIGHT; y++) grid.set(x, y, z, 0)
        for (let y = topOf(x, z) - 1; y < h; y++) grid.set(x, y, z, y === h - 1 ? GRASS : B.dirt)
        top[x * SIZE + z] = h
      }
    take(x0 - 1, z0 - 1, w + 2, d + 2)
    return h
  }

  // ── The village ──
  /** A house w wide (x) and d deep (z), its ridge along x, or along z when `turned`; its door to the lower right or left. */
  const house = (x0: number, z0: number, w: number, d: number, wall: Material, tiles: Material, o: { turned?: boolean; base?: Material; holes?: number; floors?: number } = {}) => {
    const base = o.base ?? 'stone'
    const walls = 2 + ((o.floors ?? 1) - 1) * 2
    const [W, D] = o.turned ? [d, w] : [w, d]
    const h = level(x0, z0, W, D)
    /** (a along the ridge, y, b across it) → the cell. */
    const put = (a: number, y: number, b: number, c: number) => grid.set(x0 + (o.turned ? b : a), h + y, z0 + (o.turned ? a : b), c)
    const front: Facing = o.turned ? 1 : 0
    const back: Facing = o.turned ? 3 : 2
    const isHole = (a: number, b: number) => !!o.holes && hash(a * 7 + x0, b * 13 + z0) < o.holes
    for (let a = 0; a < w; a++)
      for (let b = 0; b < d; b++) {
        grid.set(x0 + (o.turned ? b : a), h - 1, z0 + (o.turned ? a : b), cellOf('wood'))
        const isEnd = a === 0 || a === w - 1
        const isSide = b === 0 || b === d - 1
        for (let y = 0; y < walls; y++) {
          if (!isEnd && !isSide) continue
          const isCorner = isEnd && isSide
          const door = b === d - 1 && a === (w >> 1) && y < 2
          const isWindow = !isCorner && y % 2 === 1 && (isSide ? a % 2 === 1 : b === d >> 1)
          if (door || isHole(a + y, b)) continue
          put(a, y, b, isWindow ? cellOf('glass') : cellOf(y === 0 ? base : isCorner ? 'wood' : wall))
        }
        // The roof, rising from the front and the back to the ridge.
        const up = Math.min(b, d - 1 - b)
        const isRidge = d % 2 === 1 && b === d >> 1
        if (isEnd) for (let y = 0; y < up; y++) put(a, walls + y, b, cellOf(wall))
        if (!isHole(a, b + 50)) put(a, walls + up, b, isRidge ? cellOf(tiles, 'slab', front) : cellOf(tiles, 'roof', b < d / 2 ? back : front))
      }
    // A step at the door, and a lamp by it.
    const [dx, dz] = o.turned ? [x0 + d, z0 + (w >> 1)] : [x0 + (w >> 1), z0 + d]
    for (let y = topOf(dx, dz); y < h; y++) grid.set(dx, y, dz, B.dirt)
    if (!o.holes) put((w >> 1) + 1, 0, d, cellOf('lamp'))
    take(dx - 1, dz - 1, 3, 3)
  }
  house(39, 38, 5, 5, 'wood', 'brick', { turned: true, floors: 2 })
  house(49, 36, 6, 5, 'brick', 'straw')
  house(54, 42, 5, 4, 'wood', 'brick')
  house(38, 51, 6, 5, 'wood', 'iron', { turned: true, holes: 0.12 })
  house(51, 54, 6, 5, 'brick', 'iron', { floors: 2 })
  house(43, 62, 5, 5, 'wood', 'straw', { turned: true, holes: 0.3 })
  house(28, 44, 5, 4, 'wood', 'straw')
  house(76, 42, 6, 5, 'brick', 'brick', { floors: 2 })
  house(78, 58, 5, 4, 'wood', 'straw')
  house(27, 66, 5, 5, 'wood', 'brick')

  // The well in the middle of the square.
  {
    const h = topOf(47, 47)
    for (let x = 46; x <= 48; x++) for (let z = 43; z <= 45; z++) grid.set(x, h, z, x === 47 && z === 44 ? 0 : cellOf('stone', 'slab'))
    for (let y = 5; y < h; y++) grid.set(47, y, 44, 0)
    take(45, 42, 5, 5)
  }
  // The bridge.
  {
    const z0 = 48
    let x0 = 60
    while (topOf(x0, z0 + 1) > WATER_Y + 1) x0++
    let x1 = x0
    while (topOf(x1, z0 + 1) <= WATER_Y + 1 || topOf(x1 + 1, z0 + 1) <= WATER_Y + 1) x1++
    for (let x = x0 - 1; x <= x1; x++)
      for (let z = z0; z < z0 + 3; z++) {
        for (let y = 8; y < 14; y++) grid.set(x, y, z, 0)
        grid.set(x, 7, z, cellOf('wood'))
        if ((x - x0) % 3 === 0 && z !== z0 + 1) {
          for (let y = topOf(x, z); y < 7; y++) grid.set(x, y, z, cellOf('wood', 'pillar'))
          grid.set(x, 8, z, cellOf('wood', 'pillar'))
        }
      }
    take(x0 - 2, z0 - 1, x1 - x0 + 4, 5)
  }
  // Lamps along the paths.
  for (const [x, z] of [[44, 49], [51, 49], [58, 47], [73, 48], [36, 48], [46, 38], [47, 53]]) {
    const h = topOf(x, z)
    if (isTaken(x, z) || grid.get(x, h, z)) continue
    grid.set(x, h, z, cellOf('wood', 'pillar'))
    grid.set(x, h + 1, z, cellOf('lamp'))
    take(x, z, 1, 1)
  }

  // ── The fields ──
  for (const f of FIELDS) {
    for (let x = f.x; x < f.x + f.w; x++) for (let z = f.z; z < f.z + f.d; z++) if (grid.get(x, topOf(x, z) - 1, z) === SOIL && (z - f.z) % 3 !== 2) grid.set(x, topOf(x, z), z, cellOf('wheat'))
    take(f.x - 1, f.z - 1, f.w + 2, f.d + 2)
  }

  // ── What the ancients left ──
  /** A giant of alloy, fallen on its back up on the plateau, its eyes still lit. */
  {
    const [x0, z0] = [50, 9]
    const h = level(x0 - 1, z0 - 1, 9, 8)
    const A = cellOf('alloy')
    const S = cellOf('steel')
    const put = (x: number, y: number, z: number, c: number) => grid.set(x0 + x, h + y, z0 + z, c)
    for (let x = 0; x < 5; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) if (hash(x * 5 + y, z + 3) > 0.06) put(x, y, z, y === 3 || x === 0 || x === 4 ? A : S)
    for (const x of [1, 3]) put(x, 2, 4, cellOf('lamp'))
    for (let x = 0; x < 5; x++) put(x, 1, 4, cellOf('steel', 'slab'))
    for (let i = 0; i < 4; i++) put(5 + i, i < 2 ? 1 - i : 0, 1, i < 2 ? S : A), put(6 + (i >> 1), 0, 2 + (i & 1), S)
    put(2, 4, 1, cellOf('crystal'))
    put(6, 1, 3, cellOf('crystal'))
  }
  /** A tower of theirs, what is left of it. */
  {
    const [x0, z0] = [57, 20]
    const h = level(x0, z0, 7, 6)
    for (let x = 0; x < 7; x++)
      for (let z = 0; z < 6; z++) {
        if (x > 0 && x < 6 && z > 0 && z < 5) {
          if (hash(x, z + 90) < 0.3) grid.set(x0 + x, h, z0 + z, cellOf('stone', 'slab'))
          continue
        }
        const up = Math.round(1 + 6 * noise(x * 0.5 + 3, z * 0.5 + 8) * (z > 3 ? 0.5 : 1))
        for (let y = 0; y < up; y++) if (!(y % 3 === 1 && (x + z) % 2)) grid.set(x0 + x, h + y, z0 + z, cellOf(hash(x + y, z) < 0.22 ? 'steel' : 'stone'))
      }
    grid.set(x0 + 3, h, z0 + 2, cellOf('crystal'))
  }
  // Heaps of scrap, crystals and barrels.
  const heap = (x: number, z: number, n: number, what: () => number) => {
    for (let i = 0; i < n; i++) {
      const X = Math.round(x + (rnd() - 0.5) * 3)
      const Z = Math.round(z + (rnd() - 0.5) * 3)
      if (X < 1 || Z < 1 || X > SIZE - 2 || Z > SIZE - 2 || isTaken(X, Z) || topOf(X, Z) < WATER_Y) continue
      let y = topOf(X, Z)
      while (grid.get(X, y, Z)) y++
      if (y - topOf(X, Z) < 3) grid.set(X, y, Z, what())
    }
    take(Math.round(x) - 2, Math.round(z) - 2, 5, 5)
  }
  const scrap = () => cellOf(rnd() < 0.75 ? 'iron' : 'steel', rnd() < 0.25 ? 'slab' : 'block')
  for (const [x, z] of [[57, 60], [34, 41], [83, 50], [20, 47], [14, 70], [86, 76], [60, 34], [44, 12]]) heap(x, z, 9, scrap)
  for (const [x, z] of [[30, 22], [20, 14], [88, 30], [10, 40], [52, 84], [81, 88], [47, 20]]) heap(x, z, 5, () => cellOf('crystal'))
  for (const [x, z] of [[59, 56], [45, 60]]) heap(x, z, 3, () => cellOf('powder'))

  // ── The first code stones ──
  const tablets: FirstTablet[] = []
  const tablet = (x: number, z: number, example: FirstTablet['example']) => {
    let y = topOf(x, z)
    while (y > 1 && !grid.get(x, y - 1, z)) y--
    grid.set(x, y, z, cellOf('tablet'))
    take(x - 2, z - 2, 6, 6)
    tablets.push({ x, y, z, example })
  }
  tablet(35, 57, 'scarecrow')
  tablet(56, 66, 'drone')
  tablet(76, 72, 'fort')
  take(75, 71, 10, 10)
  take(43, 43, 10, 10)

  // ── What grows ──
  const isWild = (x: number, z: number) => !isTaken(x, z) && grid.get(x, topOf(x, z) - 1, z) === GRASS && !grid.get(x, topOf(x, z), z) && pathD(x + 0.5, z + 0.5) > 0.6
  for (let x = 1; x < SIZE - 1; x++)
    for (let z = 1; z < SIZE - 1; z++) {
      if (!isWild(x, z)) continue
      const wood = fbm(x * 0.1 + 20, z * 0.1 + 4)
      const near = Math.hypot(x - 47, z - 47)
      const chance = wood > (near < 18 ? 0.6 : 0.5) ? 0.16 : wood > 0.42 ? 0.02 : 0.004
      if (rnd() < chance) {
        const isPine = plateauD(x, z) < 0 || noise(x * 0.12, z * 0.12 + 50) > 0.66
        grid.set(x, topOf(x, z), z, cellOf(isPine ? 'pine' : 'tree', 'block', (rnd() * 4) as Facing & number))
        take(x - 1, z - 1, 3, 3)
      } else if (rnd() < 0.02) grid.set(x, topOf(x, z), z, cellOf('bush'))
    }

  const sheep: { x: number; z: number }[] = []
  for (let i = 0; i < 400 && sheep.length < 14; i++) {
    const [cx, cz] = sheep.length < 8 ? [58, 72] : [22, 64]
    const x = Math.round(cx + (rnd() - 0.5) * 12)
    const z = Math.round(cz + (rnd() - 0.5) * 10)
    if (x > 0 && z > 0 && x < SIZE && z < SIZE && topOf(x, z) > WATER_Y && !grid.get(x, topOf(x, z), z) && kindOf(grid.get(x, topOf(x, z) - 1, z)) === 'dirt') sheep.push({ x: x + 0.5, z: z + 0.5 })
  }
  return { grid, tablets, sheep }
}
