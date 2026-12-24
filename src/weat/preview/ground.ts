// The land under the pictures of the game beside the game itself (local.ts): level grass, and over it a straight lane
// toward +x with a line across every ten metres, as long as any shot goes.

import { CHUNK, cornerOf, HEIGHT, inChunk, SQUARES } from '../grid'
import { cellOf, GRASS } from '../kinds'
import type { Land } from '../land'

/** Where the lane begins, its middle, and how long it is (m): on a part of the land, by whose places it is told where things are, clear of its doors. */
export const LANE = { x: 4640, z: 160.5, long: 900 }
/** How high the ground lies. */
export const GROUND_Y = 8
const LANE_R = 4
const LINE_EVERY = 10
/** Trees along its far side, so far from its middle and so far apart (m). */
const TREES_Z = 11
const TREES_EVERY = 13

const [DIRT, ROAD, LINE] = [cellOf('dirt'), cellOf('asphalt'), cellOf('concrete')]
const topAt = (x: number, z: number) => {
  const along = x - LANE.x
  if (Math.abs(z + 0.5 - LANE.z) > LANE_R || along < -LINE_EVERY || along > LANE.long) return GRASS
  return along % LINE_EVERY === 0 ? LINE : ROAD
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

export const GROUND: Land = {
  id: 'preview',
  birthplace: { x: LANE.x, z: LANE.z },
  pasture: { x: LANE.x, z: LANE.z, w: 1, d: 1 },
  sheep: [],
  tablets: [],
  roads: [],
  chunk,
  topOf: () => GROUND_Y + 8,
  linesOf: () => [],
  fineOf: () => null,
  isFine: () => false,
  tones: [],
  trims: {} as Land['trims'],
}
