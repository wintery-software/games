// The land of one area, cell by cell: some parts of PART_SIZE × PART_SIZE cells side by side (LAND_PARTS), HEIGHT up,
// each cell a cube one metre wide. x and z go across (east and south) from the first part's corner, so that what lies
// north or west of it is less than 0; y goes up. A cell's number is what is in it (kinds.ts). It is held in squares of CHUNK cells,
// each made (land.ts) as something first looks at it: no one ever needs all of it at once.

import { CAR_L, CAR_W, highOver, type ParkedCar, sizeOf } from './cars'
import { GROWTHS, headingOf, heightOf, isCube, isPlaneCell, isTree, kindOf, lookOf, sinkOf, toneOf, treeOf, trunkOf } from './kinds'
import { PARKED, planeOf, PLANES, spansOver, type PlaneKind } from './planes'
import { isOver, type Line, meets, metAt, type Solid, type Solids } from './solids'

/** The area every player comes into first, by its name in /api/weat/<area>. */
export const FIRST_AREA = 'city'
/** How large a part of the land is, each a file of its own (land.ts, by scripts/weat-map.py). */
export const PART_SIZE = 1024
export const HEIGHT = 64
/** Which parts there are, each by its corner (multiples of PART_STEP). They need not touch. A new one goes last: the squares are numbered by them, and kept by their numbers. */
export const LAND_PARTS: readonly (readonly [x: number, z: number])[] = [[0, 0], [-1024, 0], [-1024, -1024], [-2048, -1024], [-3072, -1024], [4608, -256], [-2048, 0], [-3072, 0], [-2048, 1024], [-1024, 1024], [0, 1024], [1024, 1024], [-3072, 1024], [-4096, 0], [-4096, -1024], [-4096, 1024], [-2048, -2048], [-2048, 2048], [-1024, 2048], [0, 2048], [1024, 2048], [-3072, -2048], [-3072, 2048], [-4096, -2048], [-4096, 2048], [-5120, 0], [-5120, -1024], [-5120, 1024], [-2048, -3072], [-2048, 3072], [-1024, 3072], [0, 3072], [1024, 3072], [-3072, -3072], [-3072, 3072], [-5120, -2048], [-5120, 2048], [-4096, -3072], [-4096, 3072], [-6144, 0], [-6144, -1024], [-6144, 1024], [-5120, -3072], [-5120, 3072], [-2048, 4096], [-1024, 4096], [0, 4096], [1024, 4096], [-3072, -4096], [-3072, 4096], [-6144, -2048], [-4096, -4096], [-4096, 4096], [-6144, -3072], [-5120, -4096], [-7168, -2048], [-2048, 5120], [-1024, 5120], [-3072, 5120], [-4096, 5120], [-6144, -4096], [-7168, -3072], [-2048, 6144], [-3072, 6144], [-4096, 6144]]
export const PART_STEP = 256
/** From where to where any of it lies. */
export const LAND_FROM = [0, 1].map((i) => Math.min(...LAND_PARTS.map((p) => p[i])))
export const LAND_TO = [0, 1].map((i) => Math.max(...LAND_PARTS.map((p) => p[i])) + PART_SIZE)
/** The area is kept and drawn in squares of this many cells, each with a number: those of the first part, then those of the next; from SQUARES on, those among the rooms. */
export const CHUNK = 16
const PART_CHUNKS = PART_SIZE / CHUNK
export const PART_SQUARES = PART_CHUNKS ** 2
export const SQUARES = LAND_PARTS.length * PART_SQUARES
/** From here on, past the land's east edge, lie the rooms behind its doors (rooms.ts); between them and it there is nothing. */
export const ROOMS_X = 5760
/** So far east they may go. */
const ROOMS_TO = ROOMS_X + 3328
/** And so far they go from north to south, from 0. */
export const ROOMS_D = PART_SIZE
/** The cells in one square. */
export const CHUNK_CELLS = CHUNK * CHUNK * HEIGHT

const FAR = 2 ** 15
/** A column of cells by one number, and which it is. */
export const columnOf = (x: number, z: number) => (x + FAR) * 2 * FAR + z + FAR
export const columnAt = (i: number): [x: number, z: number] => [Math.floor(i / (2 * FAR)) - FAR, (i % (2 * FAR)) - FAR]
export const indexOf = (x: number, y: number, z: number) => columnOf(x, z) * HEIGHT + y
/** Where an index is: [x, y, z]. */
export const placeOf = (i: number): [x: number, y: number, z: number] => {
  const [x, z] = columnAt(Math.floor(i / HEIGHT))
  return [x, i % HEIGHT, z]
}

const [FIRST_X, FIRST_Z] = LAND_FROM
const [STEPS_X, STEPS_Z] = LAND_TO.map((v, i) => (v - LAND_FROM[i]) / PART_STEP)
const PART_AT = Int8Array.from({ length: STEPS_X * STEPS_Z }, (_, n) => {
  const [x, z] = [FIRST_X + Math.floor(n / STEPS_Z) * PART_STEP, FIRST_Z + (n % STEPS_Z) * PART_STEP]
  return LAND_PARTS.findIndex(([x0, z0]) => x >= x0 && z >= z0 && x < x0 + PART_SIZE && z < z0 + PART_SIZE)
})
/** Which part (x, z) lies in, by its place among LAND_PARTS; -1: there is no land. */
export function partAt(x: number, z: number) {
  const [i, k] = [Math.floor((x - FIRST_X) / PART_STEP), Math.floor((z - FIRST_Z) / PART_STEP)]
  return i >= 0 && k >= 0 && i < STEPS_X && k < STEPS_Z ? PART_AT[i * STEPS_Z + k] : -1
}
/** Which parts one gets to from which, without leaving the land: those that touch have one number. */
const REACHED = LAND_PARTS.map((_, i) => i)
for (const _ of LAND_PARTS)
  LAND_PARTS.forEach(([x, z], i) =>
    LAND_PARTS.forEach(([u, v], j) => {
      const [dx, dz] = [Math.abs(x - u), Math.abs(z - v)]
      if (Math.max(dx, dz) <= PART_SIZE && Math.min(dx, dz) < PART_SIZE) REACHED[i] = Math.min(REACHED[i], REACHED[j])
    }),
  )
/** Whether one land leads from one place to another: some of it lies apart from the rest. */
export const isJoined = (a: { x: number; z: number }, b: { x: number; z: number }) => REACHED[partAt(a.x, a.z)] === REACHED[partAt(b.x, b.z)]
/** Whether there is land at (x, z). */
export const isLand = (x: number, z: number) => partAt(x, z) >= 0
export const isInside = (x: number, y: number, z: number) => y >= 0 && y < HEIGHT && isLand(x, z)
/** Whether (x, z) is where the rooms lie. */
export const isAmongRooms = (x: number, z: number) => x >= ROOMS_X && x < ROOMS_TO && z >= 0 && z < ROOMS_D
/** Whether something may be at (x, z): on the land, or among the rooms. */
export const isSomewhere = (x: number, z: number) => isLand(x, z) || isAmongRooms(x, z)
/** The square of a place that is somewhere. */
export function chunkOf(x: number, z: number) {
  const part = partAt(x, z)
  const [x0, z0] = part < 0 ? [ROOMS_X, 0] : LAND_PARTS[part]
  return (part < 0 ? SQUARES : part * PART_SQUARES) + Math.floor((x - x0) / CHUNK) * PART_CHUNKS + Math.floor((z - z0) / CHUNK)
}
/** The corner of a square. */
export function cornerOf(c: number): [x: number, z: number] {
  const [x, z] = c < SQUARES ? LAND_PARTS[Math.floor(c / PART_SQUARES)] : [ROOMS_X, 0]
  const n = c < SQUARES ? c % PART_SQUARES : c - SQUARES
  return [x + Math.floor(n / PART_CHUNKS) * CHUNK, z + (n % PART_CHUNKS) * CHUNK]
}
/** The land's squares that reach into the box from (x0, z0) to (x1, z1). */
export function squaresIn(x0: number, z0: number, x1: number, z1: number) {
  const all: number[] = []
  for (let x = Math.floor(x0 / CHUNK) * CHUNK; x <= x1; x += CHUNK) for (let z = Math.floor(z0 / CHUNK) * CHUNK; z <= z1; z += CHUNK) if (isLand(x, z)) all.push(chunkOf(x, z))
  return all
}
/** A square of the land and those round it, `r` each way. */
export function squaresRound(c: number, r = 1) {
  const [x, z] = cornerOf(c)
  return squaresIn(x - r * CHUNK, z - r * CHUNK, x + r * CHUNK, z + r * CHUNK)
}
/** A cell's place in its own square's. */
export const inChunk = (x: number, y: number, z: number) => ((Math.floor(x) & 15) * CHUNK + (Math.floor(z) & 15)) * HEIGHT + y

/** A cell a ray has met, the side of it that it came in by, and how far along. */
export type Hit = { x: number; y: number; z: number; nx: number; ny: number; nz: number; far: number }

const CAR = GROWTHS.car.id
const CAR_BODY = GROWTHS.carBody.id
const isCarCell = (cell: number) => (cell & 63) === CAR || (cell & 63) === CAR_BODY
const CAR_FAR = Math.hypot(CAR_L, CAR_W) / 2
/** Of what is asked whether something is in it, a place at least so often is looked at (m): each way of a player's own. */
const LOOK_EVERY = 0.51
const NO_SOLIDS: readonly Solid[] = []
/** How far under the top of a plane one's feet may be and still be on it (m): its top is round, and its wings slope. */
const SOFT = 0.04
const PLANES_AT = PARKED.map(({ kind, x, z }) => ({ x: Math.floor(x), z: Math.floor(z), far: Math.hypot(PLANES[kind].l, PLANES[kind].span) / 2 }))
/** Whether what is in a cell is in the way as it is drawn, not as its cell is: cars and planes. */
export const isShaped = (cell: number) => isCarCell(cell) || isPlaneCell(cell)
export type ParkedPlane = { kind: PlaneKind; x: number; y: number; z: number; sin: number; cos: number }
/** So far under a line the foot of a tree is looked for, whose trunk stands in its way (cells); and a tree is all trunk up to so much of its height. */
const TRUNK_DEEP = 5
const TRUNK_K = 0.6
/** The cells a wall is held in lie so far behind it as it is drawn, at the most (m). */
const WALL_DEEP = 1.5
/** From where to where something of a plane is over a place. */
export const spansAt = (p: ParkedPlane, x: number, z: number) => spansOver(p.kind, (x - p.x) * p.sin + (z - p.z) * p.cos, (x - p.x) * p.cos - (z - p.z) * p.sin)

export class Grid {
  /** The cars parked in a square, by its cells. A car is in the way as it stands and is drawn, not as the cells it is held in; so is a plane. */
  private cars = new WeakMap<Uint16Array, ParkedCar[]>()
  private chunks: (Uint16Array | null)[] = Array(SQUARES).fill(null)
  /** How many squares it holds now. */
  held = 0

  /** `make`: a square's cells as they are now; null while they are not known yet (nothing is in it, and no one gets in). `solids`: what stands on them besides. `waterY`: where water stands on it: whatever is dug lower fills with it (0: it has none). */
  constructor(private make: (c: number) => Uint16Array | null = () => new Uint16Array(CHUNK_CELLS), private solids: Solids | null = null, readonly waterY = 0) {}

  /** A square's own cells, made if they are not yet: inChunk says which is which. */
  chunk(c: number) {
    const known = this.chunks[c]
    if (known) return known
    const made = this.make(c)
    if (made) (this.chunks[c] = made), this.held++
    return made
  }
  /** Whether a square has been made and not let go. */
  has(c: number) {
    return !!this.chunks[c]
  }
  /** How many squares of a part (LAND_PARTS) it holds now. */
  heldIn(part: number) {
    let n = 0
    for (let c = part * PART_SQUARES; c < (part + 1) * PART_SQUARES; c++) if (this.chunks[c]) n++
    return n
  }
  /** Whether what is at (x, z) is known yet. */
  isKnown(x: number, z: number) {
    return isSomewhere(Math.floor(x), Math.floor(z)) && !!this.chunk(chunkOf(x, z))
  }
  /** Whether anyone, or any car, gets to (x, z): on the land, as far as it is open, or among the rooms. */
  isOpen(x: number, z: number) {
    return isAmongRooms(x, z) || (isLand(x, z) && this.solids?.isOpen?.(x, z) !== false)
  }
  /** Lets go of the squares `isDone` says it may (they are made again as they are next looked at). */
  free(isDone: (c: number) => boolean) {
    this.chunks.forEach((cells, c) => {
      if (cells && isDone(c)) (this.chunks[c] = null), this.held--
    })
  }

  /** What is in a cell; outside the area, nothing. */
  get(x: number, y: number, z: number) {
    if (!isSomewhere(x, z) || y < 0 || y >= HEIGHT) return 0
    const cells = this.chunk(chunkOf(x, z))
    return cells ? cells[inChunk(x, y, z)] : 0
  }
  set(x: number, y: number, z: number, cell: number) {
    if (!isInside(x, y, z)) return
    const cells = this.chunk(chunkOf(x, z))
    if (!cells) return
    const at = inChunk(x, y, z)
    if (isCarCell(cells[at]) || isCarCell(cell)) this.cars.delete(cells)
    cells[at] = cell
  }

  private carsOf(c: number) {
    const cells = this.chunk(c)
    if (!cells) return []
    let cars = this.cars.get(cells)
    if (cars) return cars
    this.cars.set(cells, (cars = []))
    const [x, z] = cornerOf(c)
    for (let i = 0; i < CHUNK_CELLS; i++) {
      if ((cells[i] & 63) !== CAR) continue
      const column = Math.floor(i / HEIGHT)
      const turn = headingOf(cells[i])
      cars.push({ x: x + (column >> 4) + 0.5, y: (i % HEIGHT) - sinkOf(cells[i], (down) => cells[i - down]), z: z + (column & 15) + 0.5, sin: Math.sin(turn), cos: Math.cos(turn), size: sizeOf(lookOf(cells[i])), look: lookOf(cells[i]) })
    }
    return cars
  }
  /** The parked cars that reach into the box from (x0, z0) to (x1, z1), or nearly. */
  carsNear(x0: number, z0: number, x1 = x0, z1 = z0): ParkedCar[] {
    const near: ParkedCar[] = []
    for (let x = Math.floor((x0 - CAR_FAR) / CHUNK) * CHUNK; x <= x1 + CAR_FAR; x += CHUNK)
      for (let z = Math.floor((z0 - CAR_FAR) / CHUNK) * CHUNK; z <= z1 + CAR_FAR; z += CHUNK)
        if (isLand(x, z)) for (const car of this.carsOf(chunkOf(x, z))) if (car.x > x0 - CAR_FAR && car.x < x1 + CAR_FAR && car.z > z0 - CAR_FAR && car.z < z1 + CAR_FAR) near.push(car)
    return near
  }

  /** What stands on the land over the cell of (x, z), of all that its own cell is still under. */
  private solidsAt(x: number, z: number) {
    const all = this.solids?.at(x, z)
    return all?.length ? all.filter((s) => toneOf(this.get(...s.under))) : NO_SOLIDS
  }
  /** How high what stands on the land reaches in the box from (x0, z0) to (x1, z1), of what ends at or under `from`: 0, nothing does. (However thin, one stands on it.) */
  solidUnder(x0: number, z0: number, x1: number, z1: number, from: number) {
    let floor = 0
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) for (const s of this.solidsAt(x, z)) if (!s.isWire && s.top <= from + 1e-6 && s.top > floor && meets(s, x0, z0, x1, z1)) floor = s.top
    return floor
  }
  /** The planes that reach into the box from (x0, z0) to (x1, z1), or nearly. */
  planesNear(x0: number, z0: number, x1 = x0, z1 = z0): ParkedPlane[] {
    const near: ParkedPlane[] = []
    for (const { x, z, far } of PLANES_AT) {
      if (x + 0.5 < x0 - far || x + 0.5 > x1 + far || z + 0.5 < z0 - far || z + 0.5 > z1 + far) continue
      const cells = this.chunk(chunkOf(x, z))
      const column = inChunk(x, 0, z)
      for (let y = 0; cells && y < HEIGHT; y++) {
        const cell = cells[column + y]
        if ((cell & 63) !== GROWTHS.plane.id) continue
        const turn = headingOf(cell)
        near.push({ kind: planeOf(cell).kind, x: x + 0.5, y: y - sinkOf(cell, (down) => cells[column + y - down]), z: z + 0.5, sin: Math.sin(turn), cos: Math.cos(turn) })
        break
      }
    }
    return near
  }

  /** How high the highest thing in the column of (x, z) at or under `from` reaches, to stand on: 0 at the lowest. */
  floorUnder(x: number, z: number, from: number) {
    const cx = Math.floor(x)
    const cz = Math.floor(z)
    if (!isSomewhere(cx, cz)) return 0
    const cells = this.chunk(chunkOf(cx, cz))
    if (!cells) return 0
    const column = inChunk(cx, 0, cz)
    let floor = 0
    for (let y = Math.min(HEIGHT - 1, Math.floor(from + 1e-6)); y >= 0 && !floor; y--) {
      const h = isShaped(cells[column + y]) ? 0 : heightOf(cells[column + y])
      if (h && y + h <= from + 1e-6) floor = y + h
    }
    for (const car of this.carsNear(x, z)) {
      const h = highOver(car, x, z)
      for (const top of [car.y + h, car.y + Math.min(h, car.size.hood)]) if (h && top <= from + 1e-6) floor = Math.max(floor, top)
    }
    for (const s of this.solidsAt(cx, cz)) if (!s.isWire && s.top <= from + 1e-6 && isOver(s, x, z)) floor = Math.max(floor, s.top)
    for (const p of this.planesNear(x, z)) for (const [, to] of spansAt(p, x, z)) if (p.y + to <= from + 1e-6) floor = Math.max(floor, p.y + to)
    return floor
  }

  /** Whether there is razor wire in the box from (x0, y0, z0) to (x1, y1, z1). */
  hasWire(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) for (const s of this.solidsAt(x, z)) if (s.isWire && y0 < s.top && y1 > s.y && meets(s, x0, z0, x1, z1)) return true
    return false
  }
  /** Whether anything solid is in the box from (x0, y0, z0) to (x1, y1, z1). The area's edge is a wall. `isOnFoot`: for one who walks, whom wire does not stop. */
  isBlocked(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, isOnFoot = false) {
    const e = 1e-4
    if (y0 < 0) return true
    for (let x = Math.floor(x0 + e); x <= Math.floor(x1 - e); x++)
      for (let z = Math.floor(z0 + e); z <= Math.floor(z1 - e); z++) {
        const cells = isSomewhere(x, z) && this.chunk(chunkOf(x, z))
        if (!cells) return true
        const column = inChunk(x, 0, z)
        for (let y = Math.floor(y0 + e); y <= Math.min(HEIGHT - 1, Math.floor(y1 - e)); y++) {
          const h = isShaped(cells[column + y]) ? 0 : heightOf(cells[column + y])
          if (h && y0 + e < y + h) return true
        }
        for (const s of this.solidsAt(x, z)) if (!(isOnFoot && s.isWire) && y0 + e < s.top && y1 - e > s.y && meets(s, x0 + e, z0 + e, x1 - e, z1 - e)) return true
      }
    // (0: it is not over that place. Whoever stands lower than its wheels, beside its kerb, is not in it.)
    const isUnder = (h: number, y: number) => h > 0 && y0 + e < y + h
    const isAnyAt = (isIn: (x: number, z: number) => boolean) => {
      const [n, m] = [Math.ceil((x1 - x0) / LOOK_EVERY), Math.ceil((z1 - z0) / LOOK_EVERY)]
      for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) if (isIn(x0 + e + ((x1 - x0 - 2 * e) * i) / (n || 1), z0 + e + ((z1 - z0 - 2 * e) * k) / (m || 1))) return true
      return false
    }
    for (const car of this.carsNear(x0, z0, x1, z1)) if (y1 - e > car.y && y0 + e < car.y + car.size.h && isAnyAt((x, z) => isUnder(highOver(car, x, z), car.y))) return true
    for (const p of this.planesNear(x0, z0, x1, z1)) if (isAnyAt((x, z) => spansAt(p, x, z).some(([from, to]) => y1 - e > p.y + from && y0 + SOFT < p.y + to))) return true
    return false
  }

  /** Whether anything that stands on the land is in the box from (x0, y0, z0) to (x1, y1, z1), whatever its cells have: what lies between two of them, as a fence does. Wire stops none on foot. */
  isCrossed(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) for (const s of this.solidsAt(x, z)) if (!s.isWire && y0 < s.top && y1 > s.y && meets(s, x0, z0, x1, z1)) return true
    return false
  }
  /** How far along a line it comes to what stands over the cell of (x, z), as that is drawn: a trunk, a bench, a rail (wire stops no line). `low` to `high`: how high the line is there. Infinity: to nothing. */
  metIn(x: number, z: number, line: Line, low: number, high: number) {
    if (!isLand(x, z)) return Infinity
    const cells = this.chunk(chunkOf(x, z))
    if (!cells) return Infinity
    let far = Infinity
    for (const s of this.solidsAt(x, z)) if (!s.isWire) far = Math.min(far, metAt(s, line))
    const column = inChunk(x, 0, z)
    for (let y = Math.min(HEIGHT - 1, Math.floor(high)); y >= Math.max(0, Math.floor(low) - TRUNK_DEEP); y--) {
      const cell = cells[column + y]
      if (!cell) continue
      const kind = kindOf(cell)
      if (isTree(kind)) {
        const h = treeOf(cell).h || 3
        const r = trunkOf(kind, h)
        const [ox, oz] = [x + 0.5 - line.x, z + 0.5 - line.z]
        const off = ox * line.dz - oz * line.dx
        const at = ox * line.dx + oz * line.dz - Math.sqrt(Math.max(0, r * r - off * off))
        const foot = y - sinkOf(cell, (down) => cells[column + y - down])
        const up = line.y + line.rise * at - foot
        if (Math.abs(off) < r && at > 0 && up > 0 && up < h * TRUNK_K) far = Math.min(far, at)
      }
      break
    }
    return far
  }
  /** Where a line that is stopped by a wall's cells, so far along it, comes to the wall as it is drawn: a little before that. */
  wallBefore({ x, y, z, dx, dz, rise }: Line, far: number) {
    let best = far
    const [ex, ez] = [x + dx * far, z + dz * far]
    for (const c of squaresIn(Math.min(ex, ex - dx * WALL_DEEP), Math.min(ez, ez - dz * WALL_DEEP), Math.max(ex, ex - dx * WALL_DEEP), Math.max(ez, ez - dz * WALL_DEEP)))
      for (const w of (this.chunk(c) && this.solids?.walls(c)) || []) {
        const [ax, az, wx, wz] = [w.ax - x, w.az - z, w.bx - w.ax, w.bz - w.az]
        const across = dx * wz - dz * wx
        if (Math.abs(across) < 1e-9) continue
        const [at, along] = [(ax * wz - az * wx) / across, (ax * dz - az * dx) / across]
        const high = y + rise * at
        if (along >= 0 && along <= 1 && at > Math.max(0, far - WALL_DEEP) && at < best && high > w.y && high < w.top) best = at
      }
    return best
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

// ── As it is kept and sent ──
//
// A square, packed: its columns one after another (z, then x), each the number of its runs from the ground up, and for
// each run how many cells and what is in them (two bytes); 0 runs: the same as the column before it. What is over the
// last run is air.

const EMPTY_COLUMN = 255

export function packChunk(cells: Uint16Array): Uint8Array<ArrayBuffer> {
  const out: number[] = []
  let last = ''
  for (let column = 0; column < CHUNK_CELLS; column += HEIGHT) {
    const runs: number[] = []
    let top = HEIGHT
    while (top > 0 && !cells[column + top - 1]) top--
    for (let y = 0; y < top; ) {
      const cell = cells[column + y]
      let n = 1
      while (y + n < top && cells[column + y + n] === cell) n++
      runs.push(n, cell & 255, cell >> 8)
      y += n
    }
    const key = runs.join()
    if (column && key === last) out.push(0)
    else out.push(runs.length / 3 || EMPTY_COLUMN, ...runs)
    last = key
  }
  return Uint8Array.from(out)
}
export function unpackChunk(b: Uint8Array): Uint16Array {
  const cells = new Uint16Array(CHUNK_CELLS)
  let i = 0
  for (let column = 0; column < CHUNK_CELLS; column += HEIGHT) {
    const n = b[i++]
    if (n === 0) cells.copyWithin(column, column - HEIGHT, column)
    else if (n !== EMPTY_COLUMN)
      for (let r = 0, y = column; r < n; r++, i += 3) {
        cells.fill(b[i + 1] | (b[i + 2] << 8), y, y + b[i])
        y += b[i]
      }
  }
  return cells
}

/** Bytes as text, and back. */
export const toText = (b: Uint8Array) => btoa(Array.from(b, (v) => String.fromCharCode(v)).join(''))
export const fromText = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
