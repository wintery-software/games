import { chunkOf, CHUNK_CELLS, Grid, inChunk, WATER_Y } from '@/weat/grid'
import { cellOf } from '@/weat/kinds'
import type { Road, Route } from '@/weat/roads'

// Four streets round a block, for the tests of the way by car.

/** The way, all at once. */
export function whole(work: Generator<void, Route | null>) {
  for (;;) {
    const { done, value } = work.next()
    if (done) return value ?? null
  }
}
/** Bare ground, clear of the water; `walls`: more of it, from (x0, z0) to (x1, z1), three high. */
export const FLOOR = Math.ceil(WATER_Y) + 1
export function ground(walls: [number, number, number, number][] = []) {
  return new Grid((c) => {
    const cells = new Uint16Array(CHUNK_CELLS)
    for (let x = 0; x < 1024; x++) {
      if (chunkOf(x, 0) > c) break
      for (let z = 0; z < 1024; z++) {
        if (chunkOf(x, z) !== c) continue
        const h = walls.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1) ? FLOOR + 3 : FLOOR
        for (let y = 0; y < h; y++) cells[inChunk(x, y, z)] = cellOf('stone')
      }
    }
    return cells
  })
}
// A block of streets, x to the east and z to the south: First Street along z = 100, Second Street along z = 200, both
// both ways; and West Lane (x = 100) and East Lane (x = 300) between them. Facing 0 is to the south.
const [A, B, C, D] = [[100, 100], [300, 100], [100, 200], [300, 200]]
const between = (a: number[], b: number[]) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  // (On the right of the street, and from 8 m after one crossing to 8 m before the next.)
  return [a[0] + ux * 8 - uz * 2, a[1] + uz * 8 + ux * 2, b[0] - ux * 8 - uz * 2, b[1] - uz * 8 + ux * 2]
}
const ENDS: [number[], number[], string][] = [[A, B, 'First Street'], [C, D, 'Second Street'], [A, C, 'West Lane'], [B, D, 'East Lane']]
const both = ENDS.flatMap(([a, b, name]) => [{ from: a, end: b, name }, { from: b, end: a, name }])
export const BLOCK: Road[] = both.map((r) => ({ at: between(r.from, r.end), v: 12, w: 3, name: r.name, to: both.flatMap((o, i) => (o.from === r.end && o.end !== r.from ? [i] : [])) }))
