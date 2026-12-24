// The land as it was before anyone came: some square kilometres of a real town, each metre of them a cell. It is made
// once, from open maps and measurements, by scripts/weat-map.py, each part of it (grid.ts, LAND_PARTS) a file of its own
// (public/weat; those in its folder `city` are too large to be kept with the code, and lie where the site is served from).
// The first part is always here; the others come as someone comes near them, and go again (Parts). A square is unpacked
// as it is needed. From then on the area is what its players made of it.

import { readFine, tonesFrom, type FineSquare, type Tone, type Trims } from './fine'
import { CHUNK, CHUNK_CELLS, chunkOf, cornerOf, inChunk, LAND_PARTS, PART_SIZE, PART_SQUARES, unpackChunk } from './grid'
import type { EXAMPLES } from './script'
import FILE from './land.json'
import type { Fire, Grime, Stand } from './ruin'
import type { Scar } from './scar'
import { parkPlanes } from './parkPlanes'

type PartTold = { x: number; z: number; file: string; roads: number[][] }
/** The files the land's parts are in, as they are numbered. A file's name is of what is in it: another land has another. */
const FILES = LAND_PARTS.map(([x, z]) => (x || z ? (FILE.parts as PartTold[]).find((p) => p.x === x && p.z === z)!.file : FILE.file))
/** Of the first part, and of them all. */
export const LAND_URL = `/weat/${FILE.file}`
export const LAND_URLS = FILES.map((file) => `/weat/${file}`)
export const LAND_ID = FILES.join()
/** A picture of each from above, as the map shows it (scripts/weat-pictures.mjs). */
export const PICTURES = FILES.map((file) => `/weat/${file.replace('.bin', '.webp')}`)
/** And one of all of it, from LAND_FROM to LAND_TO, a quarter as fine. */
export const WHOLE_PICTURE = `/weat/${FILE.whole}`

/** A code stone the land begins with, already running one of the examples (script.ts). */
export type FirstTablet = { x: number; y: number; z: number; example: keyof typeof EXAMPLES }
/** Lines on the ground (not cells), each inside one cell: from where to where in its square, and how high the ground is. */
export type Line = { x0: number; z0: number; x1: number; z1: number; y: number; /** Across (m). */ w: number; kind: LineKind }
export const LINE_KINDS = ['white', 'yellow', 'blue', 'rail', 'sleeper'] as const
export type LineKind = (typeof LINE_KINDS)[number]

export type Land = {
  id: string
  /** Where a player comes into the world. */
  birthplace: { x: number; z: number }
  /** Where water stands on it (grid.ts); none told: it has none. */
  waterY?: number
  /** Where the sheep are, and come back to. */
  pasture: { x: number; z: number; w: number; d: number }
  sheep: { x: number; z: number }[]
  tablets: FirstTablet[]
  /** Places on its public roads and paths, to come in at. */
  roads: [x: number, z: number][]
  /** A square's cells, new each time. */
  chunk: (c: number) => Uint16Array
  /** How high the highest thing in a square reaches. */
  topOf: (c: number) => number
  /** How far what stands in a square is drawn out over its edges (m): a plane's wings (planes.ts). */
  wideOf?: (c: number) => number
  linesOf: (c: number) => Line[]
  /** What a war has left on it (ruin.ts): the pits of its shells, what stands and lies about, what burns in a square; and what burns so that it is seen from far. */
  pitsOf?: (c: number) => Scar | null
  /** The dirt and the soot on its ground. */
  grimeOf?: (c: number) => Grime
  standsOf?: (c: number) => Stand[]
  firesOf?: (c: number) => Fire[]
  columns?: Fire[]
  /** What of a square is drawn finer than its cells (fine.ts), and in which tones; whether anything is. */
  fineOf: (c: number) => FineSquare | null
  isFine: (c: number) => boolean
  tones: Tone[]
  trims: Trims
  /** Whether anyone gets to (x, z): not beyond the wall round it (cordon.ts); none told: wherever there is land. */
  isOpen?: (x: number, z: number) => boolean
  /** Which of its parts are here; a land that is all here has none. */
  parts?: Parts
}
type Meta = Pick<Land, 'birthplace' | 'pasture' | 'sheep' | 'tablets' | 'roads'> & { tones: [string, number][]; /** Which of them a building's own parts are in. */ trims: Record<keyof Trims, number> }

const LINE_BYTES = 7

/** A land's file (unzipped), opened: its description, how high each square reaches, and its parts, one after another. */
function openLand(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const n = PART_SQUARES
  let at = 4 + view.getUint32(0, true)
  const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(4, at))) as Meta
  const tops = bytes.subarray(at, (at += n))
  const part = () => {
    const offsets = Uint32Array.from({ length: n + 1 }, (_, i) => view.getUint32(at + i * 4, true))
    const from = at + (n + 1) * 4
    at = from + offsets[n]
    return (c: number) => bytes.subarray(from + offsets[c], from + offsets[c + 1])
  }
  return { meta, tops, part }
}

type Squares = Pick<Land, 'chunk' | 'topOf' | 'linesOf' | 'fineOf' | 'isFine'>

/**
 * A part of the land out of its file (unzipped): how long its description is, the description (JSON), a byte for each square of
 * how high it reaches; then, for its cells, for its lines and for what is drawn finer, where each square's begin and where the last ends, and
 * they themselves. (Numbers of four bytes, the least first.) Its squares are numbered from 0.
 */
function readPart(bytes: Uint8Array): Squares & { meta: Meta } {
  const { meta, tops, part } = openLand(bytes)
  const cells = part()
  const lines = part()
  const fine = part()
  return {
    meta,
    chunk: (c) => unpackChunk(cells(c)),
    topOf: (c) => tops[c],
    fineOf: (c) => readFine(fine(c)),
    isFine: (c) => fine(c).length > 0,
    linesOf: (c) => {
      const b = lines(c)
      return Array.from({ length: b.length / LINE_BYTES }, (_, i) => {
        const [x0, z0, x1, z1, y, w, kind] = b.subarray(i * LINE_BYTES, (i + 1) * LINE_BYTES)
        return { x0: x0 / 15.9375, z0: z0 / 15.9375, x1: x1 / 15.9375, z1: z1 / 15.9375, y: y / 2, w: w / 100, kind: LINE_KINDS[kind] }
      })
    },
  }
}

/** A square is made with what lies so far round it (m): only once that is here, too. */
const MADE_WITH = 96
/** A part comes once someone is so near it (m), and goes once no one is by far: in a car one is there soon. */
const COME_R = 480
const GO_R = 800
/** Asked for in vain, it is asked for again after so long (ms). */
const AGAIN_MS = 3000

type Spot = { x: number; z: number }

/** The parts of a land that are here. */
export class Parts {
  private here: (Squares | null)[]
  private coming = new Map<number, Promise<void>>()
  private triedAt = new Map<number, number>()
  /** `ask`: a part's file, by its address. */
  constructor(first: Squares & { meta: Meta }, private ask: (url: string) => Promise<Response>) {
    this.here = LAND_PARTS.map((_, i) => (i ? null : first))
    this.tones = JSON.stringify(first.meta.tones)
  }
  private tones: string
  /** Told how long it took to read one (ms): nothing else goes on meanwhile. */
  tookMs: (ms: number) => void = () => {}

  /** A square's own part, if it is here, and its number there. */
  of(c: number): [part: Squares | null, own: number] {
    return [this.here[Math.floor(c / PART_SQUARES)] ?? null, c % PART_SQUARES]
  }
  private around(x: number, z: number, r: number) {
    return LAND_PARTS.flatMap(([x0, z0], i) =>
      Math.hypot(Math.max(x0 - x, 0, x - x0 - PART_SIZE), Math.max(z0 - z, 0, z - z0 - PART_SIZE)) < r ? [i] : [],
    )
  }
  isHere = (part: number) => !!this.here[part]
  /** Whether a square can be made: all that lies round it is here. */
  isReady(c: number) {
    const [x, z] = cornerOf(c)
    return this.around(x + CHUNK / 2, z + CHUNK / 2, MADE_WITH).every((i) => this.here[i])
  }
  /** Has the parts about these places come; those that no one is near go. `came`: once one is here. */
  tend(places: readonly Spot[], came?: (part: number) => void) {
    const near = new Set(places.flatMap((p) => this.around(p.x, p.z, COME_R)))
    const kept = new Set(places.flatMap((p) => this.around(p.x, p.z, GO_R)))
    this.here.forEach((part, i) => i && part && !kept.has(i) && (this.here[i] = null))
    for (const i of near) if (!this.here[i] && !this.coming.has(i) && performance.now() - (this.triedAt.get(i) ?? -Infinity) > AGAIN_MS) void this.bring(i).then(() => came?.(i), () => {})
  }
  /** The parts about these places, all here. */
  async round(places: readonly Spot[]) {
    await Promise.all([...new Set(places.flatMap((p) => this.around(p.x, p.z, COME_R)))].map((i) => this.bring(i)))
  }
  private bring(i: number): Promise<void> {
    if (this.here[i]) return Promise.resolve()
    const is = this.coming.get(i)
    if (is) return is
    this.triedAt.set(i, performance.now())
    const comes = this.ask(LAND_URLS[i]).then(unzipped).then((bytes) => {
      const began = performance.now()
      const part = readPart(bytes)
      this.tookMs(performance.now() - began)
      if (JSON.stringify(part.meta.tones) !== this.tones) throw new Error(`the tones of ${FILES[i]} are not the land's`)
      this.here[i] = part
    }).finally(() => this.coming.delete(i))
    this.coming.set(i, comes)
    return comes
  }
}

/** The land out of its first part's file (unzipped); `ask`: how the others are asked for. */
export function readLand(bytes: Uint8Array, ask: (url: string) => Promise<Response> = (url) => Promise.reject(new Error(`not asked for: ${url}`))): Land {
  const first = readPart(bytes)
  const { meta } = first
  const tones = tonesFrom(meta.tones)
  const parts = new Parts(first, ask)
  const of = <V>(read: (part: Squares, own: number) => V, none: () => V) => (c: number) => {
    const [part, own] = parts.of(c)
    return part ? read(part, own) : none()
  }
  return {
    ...meta,
    roads: [...meta.roads, ...LAND_PARTS.flatMap(([x, z]) => (FILE.parts as PartTold[]).find((p) => p.x === x && p.z === z)?.roads as [number, number][] ?? [])],
    tones,
    trims: Object.fromEntries(Object.entries(meta.trims).map(([k, i]) => [k, tones[i]])) as Trims,
    id: LAND_ID,
    parts,
    chunk: of((p, c) => p.chunk(c), () => new Uint16Array(CHUNK_CELLS)),
    topOf: of((p, c) => p.topOf(c), () => 0),
    fineOf: of((p, c) => p.fineOf(c), () => null),
    isFine: of((p, c) => p.isFine(c), () => false),
    linesOf: of((p, c) => p.linesOf(c), () => []),
  }
}

/** The land with none of the code stones and sheep it was made with. */
export function bareLand(land: Land): Land {
  const stones = land.tablets.map(({ x, y, z }) => ({ c: chunkOf(x, z), at: inChunk(x, y, z) }))
  return {
    ...land,
    tablets: [],
    sheep: [],
    chunk: (c) => {
      const cells = land.chunk(c)
      for (const s of stones) if (s.c === c) cells[s.at] = 0
      return cells
    },
  }
}

const unzipped = async (answer: Response) => {
  if (!answer.ok || !answer.body) throw new Error(`no land: ${answer.status}`)
  return new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
/** The land out of what its address answered, with the planes that stand on it; `ask`: how its other parts are asked for. */
export const landFrom = async (answer: Response, ask: (url: string) => Promise<Response>): Promise<Land> => parkPlanes(readLand(await unzipped(answer), ask))
/** An answer as it comes, `hears` told how much of it has (0 to 1). */
export function counted(answer: Response, hears: (share: number) => void) {
  const all = Number(answer.headers.get('Content-Length'))
  if (!answer.ok || !answer.body || !all) return answer
  let n = 0
  return new Response(answer.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform: (part, to) => (hears(Math.min(1, (n += part.length) / all)), to.enqueue(part)) })))
}
/** The squares of an earlier make of the land, `id` being what it was called: those of its parts that any of these `squares` is in, the only ones asked for. */
export async function squaresOfLand(id: string, squares: readonly number[], ask: (url: string) => Promise<Response>): Promise<Land['chunk']> {
  const wanted = new Set(squares.map((c) => Math.floor(c / PART_SQUARES)))
  // (Whatever was laid over its files goes by a name of its own: ruin.ts.)
  const parts = await Promise.all(id.split('+')[0].split(',').map(async (file, i) => (wanted.has(i) ? openLand(await unzipped(await ask(`/weat/${file}`))).part() : null)))
  return (c) => {
    const cells = parts[Math.floor(c / PART_SQUARES)]
    return cells ? unpackChunk(cells(c % PART_SQUARES)) : new Uint16Array(CHUNK_CELLS)
  }
}

// ── Noise, for whatever is a little different from place to place ──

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
