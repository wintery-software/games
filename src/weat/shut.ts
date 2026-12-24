// The land as survivors have it (day.ts RULES): no code stones, an aid station in the park, its buildings shut, and
// all of it as a war has left it (ruin.ts). Only
// a way in with a room behind it (doors.ts) stands open, and leads there; no one walks about inside a building on the
// land itself. The page and the server alike lay this over the land's file.

import { withAidStation } from './aidStation'
import { withAllianceBase } from './allianceBase'
import { withCordon } from './cordonLand'
import { doorsOf, type Door } from './doors'
import { withFences } from './fences'
import { CHUNK, chunkOf, cornerOf, inChunk, isLand } from './grid'
import { cellOf } from './kinds'
import { bareLand, type Land } from './land'
import { PLACES } from './rooms/all'
import { withRuin } from './ruin'
import { unlettered } from './signs'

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
  /** A square as it is drawn, its ways in with nothing behind them shut, and those with a shutter that goes up known. */
  const fineOf: Land['fineOf'] = (c) => {
    const fine = land.fineOf(c)
    if (!fine) return fine
    const [x0, z0] = cornerOf(c)
    return {
      ...fine,
      pieces: fine.pieces.map((p) => {
        const isLikeDoor = p.kind === 'door' || p.kind === 'gate'
        if (!isLikeDoor && p.kind !== 'garage' && p.kind !== 'dock') return p
        if (isOpen(x0 + (p.ax + p.bx) / 2, z0 + (p.az + p.bz) / 2) === isLikeDoor) return p
        return { ...p, ...(isLikeDoor ? { isShut: true } : { isWayIn: true }) }
      }),
    }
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
      const w = Math.hypot(p.bx - p.ax, p.bz - p.az)
      const [ux, uz] = [(p.bx - p.ax) / w, (p.bz - p.az) / w]
      /** Whether a column lies behind the way in: not out before the wall's face, nor, of one come to along the wall, past the way's ends. */
      const isBehind = (x: number, z: number, isAside: boolean) => {
        const [dx, dz] = [x + 0.5 - x0 - p.ax, z + 0.5 - z0 - p.az]
        const along = dx * ux + dz * uz
        return dz * ux - dx * uz + (Math.abs(ux) + Math.abs(uz)) / 2 < 0.3 && (!isAside || (along > 0 && along < w))
      }
      for (let i = 0; i < p.over.length; i += 3) {
        const [dx, dz] = SIDES[p.over[i + 2]]
        // (Of one that is open the first step in is left, and what is behind it is dark.)
        for (let deep = p.isShut ? 0 : 1; deep < DEEP; deep++) {
          const [x, z] = [x0 + p.over[i] - dx * deep, z0 + p.over[i + 1] - dz * deep]
          // (By a corner, or along a wall at a slant, a step in by the grid may come out in the open again.)
          if (deep && !isBehind(x, z, Math.abs(dx * ux + dz * uz) > 0.9)) continue
          ways.push({ x, z, y: p.y, high, deep, isShut: !!p.isShut })
        }
      }
    }
    return ways
  }
  return {
    ...land,
    fineOf,
    chunk: (c) => {
      const cells = land.chunk(c)
      const [x0, z0] = cornerOf(c)
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [x1, z1] = [x0 + a * CHUNK, z0 + b * CHUNK]
        if (!isLand(x1, z1)) continue
        for (const { x, z, y, high, deep, isShut } of waysOf(chunkOf(x1, z1))) {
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
  const land = withAllianceBase(withAidStation(unlettered(bareLand(made))))
  const doors = doorsOf(land, PLACES)
  // (Last: until then the land's cells tell of its fences, and nothing is left lying across one, nor on the wall round it all.)
  const shut = withFences(withRuin(shutLand(land, doors), doors))
  // (One that is not of the city's parts, as a small one made up, has no wall round it.)
  return land.parts ? withCordon(shut) : shut
}
