// The land as survivors have it (day.ts RULES): no code stones, an aid station in the park, its buildings shut, and
// all of it as a war has left it (ruin.ts). Only
// a way in with a room behind it (doors.ts) stands open, and leads there; no one walks about inside a building on the
// land itself. The page and the server alike lay this over the land's file.

import { withAidStation } from './aidStation'
import { doorsOf, type Door } from './doors'
import { chunkOf, CHUNKS, cornerOf, inChunk } from './grid'
import { cellOf } from './kinds'
import { bareLand, type Land } from './land'
import { PLACES } from './rooms/all'
import { withRuin } from './ruin'

/** A door of the map this near the middle of a room's own way in (m, besides half its width) is that way in. */
const SAME = 0.6
/** How far into a wall a way in may go (cells), and how high it is, a door's and a gate's. */
const DEEP = 3
const DOOR_H = 2
const GATE_H = 3
/** The sides of a cell in the file's order (fine.ts). */
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const
/** Of a look of the land's own, so that what is drawn of its wall is drawn over it. */
const WALL = cellOf('stone') | (1 << 11)

type Way = { x: number; z: number; y: number; high: number; /** How far in (cells). */ deep: number; isShut: boolean }

export function shutLand(land: Land, open: readonly Door[]): Land {
  const dark = cellOf('stone') | (land.tones.indexOf(land.trims.bay) << 11)
  const isOpen = (x: number, z: number) => open.some((d) => Math.hypot(d.x - x, d.z - z) < d.w / 2 + SAME)
  /** A square as it is drawn, its ways in with nothing behind them shut. */
  const fineOf: Land['fineOf'] = (c) => {
    const fine = land.fineOf(c)
    if (!fine) return fine
    const [x0, z0] = cornerOf(c)
    return { ...fine, pieces: fine.pieces.map((p) => ((p.kind === 'door' || p.kind === 'gate') && !isOpen(x0 + (p.ax + p.bx) / 2, z0 + (p.az + p.bz) / 2) ? { ...p, isShut: true } : p)) }
  }
  /** The columns of a square's ways in that are to be filled, from the wall's face inward; they may lie in the next square. */
  const known = new Map<number, Way[]>()
  const waysOf = (c: number) => {
    let ways = known.get(c)
    if (ways) return ways
    known.set(c, (ways = []))
    const [x0, z0] = cornerOf(c)
    for (const p of fineOf(c)?.pieces ?? []) {
      if (p.kind !== 'door' && p.kind !== 'gate') continue
      const high = p.kind === 'gate' ? Math.min(GATE_H, p.h) : DOOR_H
      for (let i = 0; i < p.over.length; i += 3) {
        const [dx, dz] = SIDES[p.over[i + 2]]
        // (Of one that is open the first step in is left, and what is behind it is dark.)
        for (let deep = p.isShut ? 0 : 1; deep < DEEP; deep++) ways.push({ x: x0 + p.over[i] - dx * deep, z: z0 + p.over[i + 1] - dz * deep, y: p.y, high, deep, isShut: !!p.isShut })
      }
    }
    return ways
  }
  return {
    ...land,
    fineOf,
    chunk: (c) => {
      const cells = land.chunk(c)
      const [i, k] = [Math.floor(c / CHUNKS), c % CHUNKS]
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (i + a < 0 || k + b < 0 || i + a >= CHUNKS || k + b >= CHUNKS) continue
        for (const { x, z, y, high, deep, isShut } of waysOf((i + a) * CHUNKS + k + b)) {
          if (chunkOf(x, z) !== c) continue
          const at = inChunk(x, y, z)
          // (Only what was cut out of the wall: farther in than its first cell, the wall goes on over it.)
          const lintel = cells[at + high]
          // (A step may lie behind it: what is over that is filled.)
          if (cells[at + 1] || (deep > 1 && !lintel)) continue
          for (let up = 0; up < high; up++) cells[at + up] ||= isShut ? lintel || WALL : dark
        }
      }
      return cells
    },
  }
}

export function survivorsLand(made: Land): Land {
  const land = withAidStation(bareLand(made))
  const doors = doorsOf(land, PLACES)
  return withRuin(shutLand(land, doors), doors)
}
