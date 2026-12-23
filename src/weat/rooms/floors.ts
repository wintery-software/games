// Floors of more than one kind in a room (roomModel.ts): each part of it, told by its cells, laid a square at a time.

import type { Builder } from '../model'
import type { RoomPlan } from '../rooms'

/** Cells from (x0, z0) to before (x1, z1), the first that has a cell counting: their colour (null: laid elsewhere), how unlike one square is to the next, and how many squares go along a cell. */
export type Zone = { at: readonly [x0: number, z0: number, x1: number, z1: number]; c: string | null; by?: number; each?: number }

/** One square of a floor, its middle at (x, z). */
export const square = (b: Builder, c: string, x: number, z: number, side: number, by: number, turn = 0) => b.part('flat', c, x, 0, z, side, 1, side, 0, turn, 0, 0, by)

/** Lays the zones; `rest`, where there is none. */
export const laidIn = (zones: readonly Zone[], rest: Omit<Zone, 'at'>) => (b: Builder, { w, d }: RoomPlan) => {
  for (let x = 0; x < w; x++)
    for (let z = 0; z < d; z++) {
      const zone = zones.find(({ at }) => x >= at[0] && z >= at[1] && x < at[2] && z < at[3]) ?? rest
      if (!zone.c) continue
      const n = zone.each ?? 1
      for (let i = 0; i < n * n; i++) square(b, zone.c, x + ((i % n) + 0.5) / n, z + (Math.floor(i / n) + 0.5) / n, 1 / n, zone.by ?? 0)
    }
}
