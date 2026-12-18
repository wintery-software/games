// A level made in the workshop (the level editor): its board as a grid of cells, each a column of some height with
// something on its top, or none, edited one cell at a time, and turned into a Level (game.ts) to be played.
//
// A board is at most MAX_SIZE cells each way. Every edit gives a new draft; nothing is changed in place.

import { type Level, TILE_CHARS, readLevel, solve } from '../game'
import { WORLDS } from '../worlds'

/** The most cells a board has each way. */
export const MAX_SIZE = 8
/** The highest column. */
export const MAX_HEIGHT = 9

/** What is written in a level's tile rows: '.' a plain top, else one of TILE_CHARS. */
export type TileChar = '.' | keyof typeof TILE_CHARS

/** Every TileChar. */
export const TILE_LETTERS = ['.', ...Object.keys(TILE_CHARS)] as TileChar[]

/** A cell: its column's height (-1: none) and what is on its top. */
export type Cell = { h: number; t: TileChar }

export type Draft = {
  /** Its own name in this browser (kept by store.ts). */
  id: string
  name: string
  /** The world it is set in (WORLDS). */
  world: number
  w: number
  d: number
  /** The cells, row by row (north to south), each west to east: x + z * w. */
  cells: Cell[]
  start: number | null
  exit: number | null
  /** Lava up to a height, rising a step every so many moves (0: it stays). */
  lava: [number, number] | null
  /** An earthquake every so many moves (0: none). */
  quake: number
  /** The seconds it gives (0: as long as it takes). */
  seconds: number
  /** When it was last changed (ms). */
  updated: number
}

const NONE: Cell = { h: -1, t: '.' }

/** A new board: a small floor, the start at one end and the exit at the other. */
export function newDraft(id: string, name: string): Draft {
  const w = 4
  const d = 4
  const cells = Array.from({ length: w * d }, (_, i) => (Math.floor(i / w) === 1 ? { h: 0, t: '.' as TileChar } : NONE))
  return { id, name, world: 0, w, d, cells, start: w, exit: 2 * w - 1, lava: null, quake: 0, seconds: 0, updated: Date.now() }
}

const touched = (d: Draft, change: Partial<Draft>): Draft => ({ ...d, ...change, updated: Date.now() })

/** The cell at (x, z) set to `cell`; with no column there it is neither the start nor the exit any more. */
export function setCell(d: Draft, i: number, cell: Cell): Draft {
  const h = Math.max(-1, Math.min(MAX_HEIGHT, cell.h))
  const t = h < 0 ? '.' : cell.t
  const cells = d.cells.slice()
  cells[i] = { h, t }
  return touched(d, { cells, start: h < 0 && d.start === i ? null : d.start, exit: h < 0 && d.exit === i ? null : d.exit })
}

/** The start (or the exit) put on cell `i`, a column put there if there is none. */
export function place(d: Draft, i: number, what: 'start' | 'exit'): Draft {
  const was = d.cells[i]
  const cells = d.cells.slice()
  // (The exit is a column with a pit in its top: nothing else on it.)
  cells[i] = { h: Math.max(0, was.h), t: what === 'exit' ? '.' : was.t }
  const other = what === 'start' ? d.exit : d.start
  return touched(d, { cells, [what]: i, ...(other === i ? { [what === 'start' ? 'exit' : 'start']: null } : {}) })
}

/** The board grown or cut to `w` by `d`, the cells kept where they were (from its north-west corner). */
export function resize(dr: Draft, w: number, d: number): Draft {
  w = Math.max(1, Math.min(MAX_SIZE, w))
  d = Math.max(1, Math.min(MAX_SIZE, d))
  const at = (i: number | null) => {
    if (i === null) return null
    const x = i % dr.w
    const z = Math.floor(i / dr.w)
    return x < w && z < d ? x + z * w : null
  }
  const cells = Array.from({ length: w * d }, (_, i) => {
    const x = i % w
    const z = Math.floor(i / w)
    return x < dr.w && z < dr.d ? dr.cells[x + z * dr.w] : NONE
  })
  return touched(dr, { w, d, cells, start: at(dr.start), exit: at(dr.exit) })
}

/** The board as a Level, to be played. */
export function toLevel(d: Draft): Level {
  const rows: string[] = []
  const tiles: string[] = []
  for (let z = 0; z < d.d; z++) {
    const row = d.cells.slice(z * d.w, (z + 1) * d.w)
    rows.push(row.map((c) => (c.h < 0 ? '.' : String(c.h))).join(''))
    tiles.push(row.map((c) => c.t).join(''))
  }
  const xz = (i: number | null): [number, number] => (i === null ? [-1, -1] : [i % d.w, Math.floor(i / d.w)])
  return {
    rows,
    ...(tiles.some((r) => /[^.]/.test(r)) ? { tiles } : {}),
    start: xz(d.start),
    exit: xz(d.exit),
    ...(d.lava ? { lava: d.lava } : {}),
    ...(d.quake ? { quake: d.quake } : {}),
    ...(d.seconds ? { seconds: d.seconds } : {}),
  }
}

/** What keeps a board from being played: no start, no exit, a portal without its other end, no way to the exit. */
export type Fault = 'start' | 'exit' | 'portal' | 'unsolvable'

/** Whether the board can be played, and won: its fewest moves if so. */
export function check(d: Draft): { fault: Fault } | { fewest: number } {
  if (d.start === null) return { fault: 'start' }
  if (d.exit === null) return { fault: 'exit' }
  for (const p of ['a', 'b'] as const) {
    const n = d.cells.filter((c) => c.h >= 0 && c.t === p).length
    if (n && n !== 2) return { fault: 'portal' }
  }
  const way = solve(readLevel(toLevel(d)))
  return way ? { fewest: way.length } : { fault: 'unsolvable' }
}

/** A world's index, kept within WORLDS. */
export const worldIndex = (n: number) => Math.max(0, Math.min(WORLDS.length - 1, Math.floor(n) || 0))
