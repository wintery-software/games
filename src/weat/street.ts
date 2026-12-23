// How high a street is where another, or a railway, goes over it on a bridge.

import { HEIGHT, type Grid } from './grid'

type Point = { x: number; z: number }

/** Solid for so far down (cells), it is the ground, and no bridge. */
const DEEP = 6
/** From one place on a street to the next it goes up no more than this. */
const UP = 1.1

function isOpen(grid: Grid, { x, z }: Point) {
  const [i, k] = [Math.floor(x), Math.floor(z)]
  const top = Math.ceil(grid.floorUnder(x, z, HEIGHT)) - 1
  let y = top
  while (y > 0 && y > top - DEEP && grid.get(i, y, k)) y--
  return y === 0 || y === top - DEEP
}

/** How high the street is at the first of some places along it, told from the nearest of them with no bridge over it; `behind`: the places back from there, for where none ahead is open. */
export function streetAt(grid: Grid, ahead: readonly Point[], behind: readonly Point[] = []) {
  for (const way of [ahead, behind]) {
    const open = way.findIndex((p) => isOpen(grid, p))
    if (open < 0) continue
    let y = grid.floorUnder(way[open].x, way[open].z, HEIGHT)
    for (let k = open - 1; k >= 0; k--) y = grid.floorUnder(way[k].x, way[k].z, y + UP)
    return y
  }
  return grid.floorUnder(ahead[0].x, ahead[0].z, HEIGHT)
}
