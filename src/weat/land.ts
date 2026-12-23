// The land as it was before anyone came: a square kilometre of a real town, each metre of it a cell. It is made once,
// from open maps and measurements, by scripts/weat-map.py, and is a file of its own (public/weat); a square of it is
// unpacked as it is needed. From then on the area is what its players made of it.

import { readFine, tonesFrom, type FineSquare, type Tone, type Trims } from './fine'
import { chunkOf, CHUNKS, inChunk, unpackChunk } from './grid'
import type { EXAMPLES } from './script'
import FILE from './land.json'
import type { Fire, Grime, Stand } from './ruin'
import type { Scar } from './scar'
import { parkPlanes } from './parkPlanes'

/** Where the land's file is. Its name is of what is in it: another land has another. */
export const LAND_URL = `/weat/${FILE.file}`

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
}
type Meta = Pick<Land, 'birthplace' | 'pasture' | 'sheep' | 'tablets' | 'roads'> & { tones: [string, number][]; /** Which of them a building's own parts are in. */ trims: Record<keyof Trims, number> }

const LINE_BYTES = 7

/** A land's file (unzipped), opened: its description, how high each square reaches, and its parts, one after another. */
function openLand(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const n = CHUNKS * CHUNKS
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

/**
 * The land out of its file (unzipped): how long its description is, the description (JSON), a byte for each square of
 * how high it reaches; then, for its cells, for its lines and for what is drawn finer, where each square's begin and where the last ends, and
 * they themselves. (Numbers of four bytes, the least first.)
 */
export function readLand(bytes: Uint8Array): Land {
  const { meta, tops, part } = openLand(bytes)
  const cells = part()
  const lines = part()
  const fine = part()
  const tones = tonesFrom(meta.tones)
  return {
    ...meta,
    tones,
    trims: Object.fromEntries(Object.entries(meta.trims).map(([k, i]) => [k, tones[i]])) as Trims,
    id: FILE.file,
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
/** The land out of what its address answered, with the planes that stand on it. */
export const landFrom = async (answer: Response): Promise<Land> => parkPlanes(readLand(await unzipped(answer)))
/** An answer as it comes, `hears` told how much of it has (0 to 1). */
export function counted(answer: Response, hears: (share: number) => void) {
  const all = Number(answer.headers.get('Content-Length'))
  if (!answer.ok || !answer.body || !all) return answer
  let n = 0
  return new Response(answer.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform: (part, to) => (hears(Math.min(1, (n += part.length) / all)), to.enqueue(part)) })))
}
/** Only the squares of one, of whatever make it is. */
export async function squaresFrom(answer: Response): Promise<Land['chunk']> {
  const cells = openLand(await unzipped(answer)).part()
  return (c) => unpackChunk(cells(c))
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
