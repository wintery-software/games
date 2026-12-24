// The land under the pictures of the game beside the game itself (local.ts): level grass, and over it a straight lane
// toward +x, as long as any shot goes, with how far it is from its beginning painted on it.

import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, SQUARES } from '../grid'
import { cellOf, GRASS } from '../kinds'
import type { Land, Line } from '../land'
import { art } from '../pixels'

/** Where the lane begins, its middle, and how long it is (m): on a part of the land, by whose places it is told where things are, clear of its doors. */
export const LANE = { x: 4640, z: 250.5, long: 900 }
/** How high the ground lies. */
export const GROUND_Y = 8
const LANE_R = 4
/** It begins so far behind who fires (m). */
const BEHIND = 10
/** How far off there is a line across it with the number of metres: every ten up to a hundred, and every fifty from there on. */
export const MARKS = [...Array.from({ length: 10 }, (_, i) => (i + 1) * 10), ...Array.from({ length: (LANE.long - 100) / 50 }, (_, i) => 150 + i * 50)]
/** Trees along its far side, so far from its middle and so far apart (m). */
const TREES_Z = 11
const TREES_EVERY = 13

const [DIRT, ROAD] = [cellOf('dirt'), cellOf('asphalt')]
const topAt = (x: number, z: number) => {
  const along = x - LANE.x
  return Math.abs(z + 0.5 - LANE.z) > LANE_R || along < -BEHIND || along > LANE.long ? GRASS : ROAD
}
const isTree = (x: number, z: number) => z === Math.floor(LANE.z) - TREES_Z - ((x * 7) % 3) && x % TREES_EVERY === 0

function chunk(c: number) {
  const cells = new Uint16Array(CHUNK * CHUNK * HEIGHT)
  if (c >= SQUARES) return cells
  const [x0, z0] = cornerOf(c)
  for (let x = 0; x < CHUNK; x++)
    for (let z = 0; z < CHUNK; z++) {
      const column = inChunk(x, 0, z)
      cells.fill(DIRT, column, column + GROUND_Y - 1)
      cells[column + GROUND_Y - 1] = topAt(x0 + x, z0 + z)
      if (isTree(x0 + x, z0 + z)) cells[column + GROUND_Y] = cellOf(x % 2 ? 'pine' : 'tree')
    }
  return cells
}

// ── The paint ──

/** The numbers' digits, in squares (`#`), all as large as each other. */
const DIGITS = [
  '### #.# #.# #.# ###',
  '.#. ##. .#. .#. ###',
  '### ..# ### #.. ###',
  '### ..# .## ..# ###',
  '#.# #.# ### ..# ..#',
  '### #.. ### ..# ###',
  '### #.. ### #.# ###',
  '### ..# ..# .#. .#.',
  '### #.# ### #.# ###',
  '### #.# ### ..# ###',
].map(art)
const DIGIT_W = 3
/** A digit's square (m): longer than wide, as on a road, since the camera looks down aslant. */
const SQUARE = { w: 0.4, h: 0.6 }
const LINE_W = 0.3
/** A number ends so far before its line, clear of what stands there, and begins so far from the lane's middle toward who looks (m). */
const BEFORE = 0.45
const BELOW = 1.2

/** All of it, by the squares of the land. */
const paint = (() => {
  const all = new Map<number, Line[]>()
  const put = (x0: number, z0: number, x1: number, z1: number, w: number) => {
    const c = chunkOf((x0 + x1) / 2, (z0 + z1) / 2)
    const [cx, cz] = cornerOf(c)
    all.set(c, [...(all.get(c) ?? []), { x0: x0 - cx, z0: z0 - cz, x1: x1 - cx, z1: z1 - cz, y: GROUND_Y, w, kind: 'white' }])
  }
  // (One where they stand as well, without a number. Each is of pieces a cell long: what stands on a cell hides that much of it alone.)
  for (const far of [0, ...MARKS])
    for (let z = Math.floor(LANE.z) - LANE_R; z <= LANE.z + LANE_R; z++) put(LANE.x + far, z, LANE.x + far, z + 1, LINE_W)
  for (const far of MARKS)
    [...`${far}`].reverse().forEach((digit, place) => {
      const left = LANE.x + far - BEFORE - (place * (DIGIT_W + 1) + DIGIT_W) * SQUARE.w
      DIGITS[+digit].forEach((row, j) => {
        const z = LANE.z + BELOW + (j + 0.5) * SQUARE.h
        for (const { index, 0: run } of row.matchAll(/#+/g)) put(left + index * SQUARE.w, z, left + (index + run.length) * SQUARE.w, z, SQUARE.h)
      })
    })
  return all
})()

export const GROUND: Land = {
  id: 'preview',
  birthplace: { x: LANE.x, z: LANE.z },
  pasture: { x: LANE.x, z: LANE.z, w: 1, d: 1 },
  sheep: [],
  tablets: [],
  roads: [],
  chunk,
  topOf: () => GROUND_Y + 8,
  linesOf: (c) => paint.get(c) ?? [],
  fineOf: () => null,
  isFine: () => false,
  tones: [],
  trims: {} as Land['trims'],
}
