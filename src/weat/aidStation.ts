// The army's aid station: two tents on the lawn of the park by the birthplace, a wall of sandbags before them. (The
// county put a Federal Medical Station up in the convention centre in 2020; the map has no hospital of its own.) It is
// laid over the land, which has none, by the page and the server alike: cells to walk against, drawn finer than they are.

import { Color } from 'three'

import type { FineSquare, Tone } from './fine'
import { CHUNK, chunkOf, cornerOf, inChunk } from './grid'
import { cellOf, type Material } from './kinds'
import type { Land } from './land'

/** Each tent, inside one square of the land: its corner, so wide and so deep (m). */
const TENTS = [
  { x: 498, z: 553, w: 12, d: 6 },
  { x: 514, z: 553, w: 12, d: 6 },
] as const
/** Where the ground's own top cell is, here half a cube; and how high the walls and the ridge are over that cell's foot. */
const GROUND_Y = 13
const WALL_H = 3
const RIDGE_H = 4.5
/** How far the roof comes out over the walls. */
const EAVE = 0.35
/** Where the sandbags lie, and where they are two high: along the front, open before each way in. */
const BAGS_Z = 563
const BAGS: readonly (readonly [from: number, to: number])[] = [[497, 501], [507, 516], [523, 527]]
/** Where one goes in: the front of each tent, its middle. */
export const AID_DOORS = TENTS.map((t) => ({ x: t.x + t.w / 2, z: t.z + t.d + 0.6 }))

/** The looks it has besides the land's own (fine.ts `Tone`). */
const COLORS = { canvas: '#666b45', canvasDark: '#4c5134', white: '#e9e7dc', inside: '#20231a', bag: '#a08f68', steel: '#6d7469' } as const
type Look = keyof typeof COLORS
const LOOKS = Object.keys(COLORS) as Look[]
/** Any of the land's own: a cell with one is the land's, and what is drawn over it is there with it. */
const LANDS_OWN = 1 << 11

const own = (kind: Material) => cellOf(kind) | LANDS_OWN

type Cell = [x: number, y: number, z: number, cell: number]
const cells = (): Cell[] => {
  const all: Cell[] = []
  for (const { x, z, w, d } of TENTS) for (let i = x; i < x + w; i++) for (let k = z; k < z + d; k++) for (let y = 0; y < WALL_H; y++) all.push([i, GROUND_Y + y, k, own('plaster')])
  for (const [a, b] of BAGS) for (let i = a; i <= b; i++) all.push([i, GROUND_Y, BAGS_Z, own('sand')])
  return all
}

/** What is drawn of a tent, from its square's corner. */
function drawTent({ x, z, w, d }: (typeof TENTS)[number], tone: (look: Look) => number): Pick<FineSquare, 'pieces' | 'boxes' | 'slopes'> {
  const [a, b] = [x % CHUNK, z % CHUNK]
  const under: [number, number, number] = [a, GROUND_Y + WALL_H - 1, b]
  const [low, high, mid] = [GROUND_Y + WALL_H - 0.12, GROUND_Y + RIDGE_H, b + d / 2]
  // (Each wall from its left foot to its right one, seen from outside; and the sides of cells it covers: +x, +z, -x, -z.)
  const wall = (ax: number, az: number, bx: number, bz: number, side: number, over: number[]) => ({ kind: 'blank' as const, isElsewhere: false, tone: tone('canvas'), trim: 0, flags: 0, ax, az, bx, bz, y: GROUND_Y, h: WALL_H, over: over.flatMap((_, i) => (i % 2 ? [] : [over[i], over[i + 1], side])) })
  const row = (n: number, at: (i: number) => [number, number]) => Array.from({ length: n }, (_, i) => at(i)).flat()
  const pieces = [
    wall(a, b + d, a + w, b + d, 1, row(w, (i) => [a + i, b + d - 1])),
    wall(a + w, b + d, a + w, b, 0, row(d, (i) => [a + w - 1, b + i])),
    wall(a + w, b, a, b, 3, row(w, (i) => [a + i, b])),
    wall(a, b, a, b + d, 2, row(d, (i) => [a, b + i])),
  ]
  const sheet = (look: Look, at: number[]) => ({ tone: tone(look), under, at, uv: at.flatMap((_, i) => (i % 3 ? [] : [[0, 0], [1, 0], [1, 1], [0, 1]][(i / 3) % 4])) })
  const [l, r, back, front] = [a - EAVE, a + w + EAVE, b - EAVE, b + d + EAVE]
  const slopes = [
    sheet('canvas', [l, low, front, r, low, front, r, high, mid, l, high, mid]),
    sheet('canvas', [r, low, back, l, low, back, l, high, mid, r, high, mid]),
    // The gables, a little darker, and the roof seen from under its edge.
    sheet('canvasDark', [r - EAVE, low, front - EAVE, r - EAVE, low, back + EAVE, r - EAVE, high, mid]),
    sheet('canvasDark', [l + EAVE, low, back + EAVE, l + EAVE, low, front - EAVE, l + EAVE, high, mid]),
  ]
  const box = (look: Look, bx: number, bz: number, y: number, bw: number, bd: number, h: number) => ({ x: bx, z: bz, y: y + GROUND_Y + WALL_H, w: bw, d: bd, h, tone: tone(look), turn: 0, under })
  const [door, face] = [a + w / 2, b + d]
  const boxes = [
    // The way in: dark, its flaps tied back, a frame of poles; and a white cross on each side of it.
    box('inside', door, face, -2.5, 2, 0.08, 2.2),
    ...[-1, 1].map((s) => box('canvasDark', door + s * 1.12, face + 0.06, -2.5, 0.28, 0.16, 2.2)),
    box('canvasDark', door, face + 0.06, -0.32, 2.5, 0.18, 0.16),
    ...[-1, 1].flatMap((s) => [box('white', door + s * 3.6, face + 0.03, -1.45, 1.2, 0.05, 0.4), box('white', door + s * 3.6, face + 0.03, -1.85, 0.4, 0.05, 1.2)]),
    // Ribs along the walls, where the poles stand.
    ...[0.1, w * 0.25, w * 0.75, w - 0.1].flatMap((u) => [b, face].map((zz) => box('canvasDark', a + u, zz, -2.5, 0.14, 0.12, 2.4))),
    // What keeps it running: a generator beside it, on its skids.
    box('steel', a + w - 1.6, b - 0.1, -2.5, 1.6, 0.9, 1.1),
  ]
  return { pieces, boxes, slopes }
}

/** The bags of a wall of them, laid across one another, in the square (cx, cz) is the corner of. */
function drawBags(cx: number, cz: number, tone: (look: Look) => number): FineSquare['boxes'] {
  if (BAGS_Z < cz || BAGS_Z >= cz + CHUNK) return []
  return BAGS.flatMap(([from, to]) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i)
      .filter((x) => x >= cx && x < cx + CHUNK)
      .flatMap((x) => [0, 1, 2].flatMap((row) => [0.25, 0.75].map((u, j) => ({ x: x - cx + u + (row % 2 ? 0.12 : -0.06), z: BAGS_Z - cz + 0.5 + (j ? 0.03 : -0.03), y: GROUND_Y + 0.46 + row * 0.2, w: 0.5, d: 0.62 - row * 0.05, h: 0.21, tone: tone('bag'), turn: (j - 0.5) * 0.08, under: [x - cx, GROUND_Y, BAGS_Z - cz] as [number, number, number] })))),
  )
}

/** The land with the aid station on it. */
export function withAidStation(land: Land): Land {
  const at = new Map<number, Cell[]>()
  for (const c of cells()) {
    const square = chunkOf(c[0], c[2])
    at.set(square, [...(at.get(square) ?? []), c])
  }
  const first = land.tones.length
  const tone = (look: Look) => first + LOOKS.indexOf(look)
  const tones: Tone[] = LOOKS.map((k) => ({ color: new Color(COLORS[k]).toArray() as [number, number, number], tile: 'smooth' }))
  return {
    ...land,
    tones: [...land.tones, ...tones],
    chunk: (c) => {
      const square = land.chunk(c)
      for (const [x, y, z, cell] of at.get(c) ?? []) square[inChunk(x, y, z)] = cell
      return square
    },
    topOf: (c) => Math.max(land.topOf(c), at.has(c) ? GROUND_Y + Math.ceil(RIDGE_H) : 0),
    isFine: (c) => at.has(c) || land.isFine(c),
    fineOf: (c) => {
      const fine = land.fineOf(c)
      if (!at.has(c)) return fine
      const [cx, cz] = cornerOf(c)
      const base: FineSquare = fine ?? { high: null, tops: new Map(), pieces: [], boxes: [], slopes: [] }
      const made = TENTS.filter((t) => chunkOf(t.x, t.z) === c).map((t) => drawTent(t, tone))
      return { ...base, pieces: [...base.pieces, ...made.flatMap((m) => m.pieces)], boxes: [...base.boxes, ...made.flatMap((m) => m.boxes), ...drawBags(cx, cz, tone)], slopes: [...base.slopes, ...made.flatMap((m) => m.slopes)] }
    },
  }
}
