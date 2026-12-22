// What a player's hands reach: the cells right round them, three by three, from just under their feet to one over
// their head; and never through a wall. The page and the server go by the same.

import type { Grid } from './grid'
import { heightOf } from './kinds'

const DOWN = 1
const UP = 2
const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const

/** Whether a player standing at `p` reaches the cell at (x, y, z), or a machine's piece whose corner that is: near enough, and with an open way from them to it. */
export function canReach(grid: Grid, p: { x: number; y: number; z: number }, x: number, y: number, z: number) {
  const [px, py, pz] = [Math.floor(p.x), Math.floor(p.y + 1e-3), Math.floor(p.z)]
  const isNear = (dx: number, dy: number, dz: number) => Math.abs(dx) <= 1 && Math.abs(dz) <= 1 && dy >= -DOWN && dy <= UP
  // (From them; a piece counts as in the cell its middle is in.)
  const goal = [Math.floor(x + 0.5) - px, Math.floor(y + 0.5) - py, Math.floor(z + 0.5) - pz] as const
  if (!isNear(...goal)) return false
  // From where they are, legs or head, through what is open, each step nearer (an arm does not wind back round a
  // wall), to the cell or to one against it.
  const farOf = (x: number, y: number, z: number) => Math.abs(x - goal[0]) + Math.abs(y - goal[1]) + Math.abs(z - goal[2])
  const open: (readonly [number, number, number])[] = [[0, 0, 0], [0, 1, 0]]
  const seen = new Set(open.map(String))
  for (const [ax, ay, az] of open) {
    if (farOf(ax, ay, az) <= 1) return true
    for (const [sx, sy, sz] of SIDES) {
      const next = [ax + sx, ay + sy, az + sz] as const
      if (farOf(...next) > farOf(ax, ay, az) || seen.has(String(next)) || heightOf(grid.get(px + next[0], py + next[1], pz + next[2])) >= 1) continue
      seen.add(String(next))
      open.push(next)
    }
  }
  return false
}
