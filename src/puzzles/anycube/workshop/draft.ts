// A level made in the workshop (the level editor): its board as a grid of SIZE by SIZE cells, each a column of some
// height with something on its top, or none, edited one cell at a time, and turned into a Level (game.ts) to be
// played: the board is the columns, the empty rows and columns round them left out.
//
// Every edit gives a new draft; nothing is changed in place.

import { type Action, type Level, START_STATE, TILE_CHARS, act, readLevel, solve } from '../game'

/** The cells a board has each way. */
export const SIZE = 8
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
  /** The cells, row by row (north to south), each west to east: x + z * SIZE. */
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
  /**
   * The way its maker won it in, tried from the editor, and the board it was won on (its Level as JSON): good only
   * while the board is still that one (clearedWay). Published only once won so.
   */
  cleared?: { way: Action[]; level: string }
}

const NONE: Cell = { h: -1, t: '.' }

/** A new board: a row of four in the middle, the start at one end and the exit at the other. */
export function newDraft(id: string, name: string): Draft {
  const row = SIZE / 2 - 1
  const from = row * SIZE + 2
  const cells = Array.from({ length: SIZE * SIZE }, (_, i) => (i >= from && i < from + 4 ? { h: 0, t: '.' as TileChar } : NONE))
  return { id, name, world: 0, cells, start: from, exit: from + 3, lava: null, quake: 0, seconds: 0, updated: Date.now() }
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

/**
 * Cell `from`'s column (its height and top, and the start or the exit if it bears them) moved to `to`; what was at
 * `to` goes to `from`, so two columns swap. Nothing changes with no column at `from`, or `to` the same cell.
 */
export function moveCell(d: Draft, from: number, to: number): Draft {
  if (from === to || d.cells[from].h < 0 || to < 0 || to >= d.cells.length) return d
  const cells = d.cells.slice()
  cells[from] = d.cells[to]
  cells[to] = d.cells[from]
  const swap = (i: number | null) => (i === from ? to : i === to ? from : i)
  return touched(d, { cells, start: swap(d.start), exit: swap(d.exit) })
}

/**
 * Cell `from`'s column painted over each of `on`: its height and its top, but not a portal's end (there is one pair).
 * The start and the exit stay, each keeping its own top and a column under it.
 */
export function paintCells(d: Draft, from: number, on: number[]): Draft {
  const { h, t } = d.cells[from]
  const top = t === 'a' || t === 'b' ? '.' : t
  let out = d
  for (const i of on) {
    if (i === from) continue
    out = i === out.start || i === out.exit ? setCell(out, i, { h: Math.max(0, h), t: out.cells[i].t }) : setCell(out, i, { h, t: top })
  }
  return out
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

/** The board as a Level, to be played: the rows and columns from the first with a column to the last (`whole`: all of them). */
export function toLevel(d: Draft, whole = false): Level {
  const xs: number[] = []
  const zs: number[] = []
  d.cells.forEach((c, i) => c.h >= 0 && (xs.push(i % SIZE), zs.push(Math.floor(i / SIZE))))
  const [x0, x1, z0, z1] = whole ? [0, SIZE - 1, 0, SIZE - 1] : xs.length ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : [0, 0, 0, 0]
  const rows: string[] = []
  const tiles: string[] = []
  for (let z = z0; z <= z1; z++) {
    const row = d.cells.slice(z * SIZE + x0, z * SIZE + x1 + 1)
    rows.push(row.map((c) => (c.h < 0 ? '.' : String(c.h))).join(''))
    tiles.push(row.map((c) => c.t).join(''))
  }
  const xz = (i: number | null): [number, number] => (i === null ? [-1, -1] : [(i % SIZE) - x0, Math.floor(i / SIZE) - z0])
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

/**
 * The most columns on a board that change as it is played, each on its own (cracked and brittle ones): each doubles
 * the ways the board can stand, and so the work of finding the fewest moves.
 */
export const MAX_CHANGING = 6

/** What keeps a board from being played: no start, no exit, a portal without its other end, too many columns that change, no way to the exit. */
export type Fault = 'start' | 'exit' | 'portal' | 'crowded' | 'unsolvable'

/** What keeps the board from being played, as it is set out (whether it can be won aside): null if nothing. */
export function faultOf(d: Draft): Exclude<Fault, 'unsolvable'> | null {
  if (d.start === null) return 'start'
  if (d.exit === null) return 'exit'
  for (const p of ['a', 'b'] as const) {
    const n = d.cells.filter((c) => c.h >= 0 && c.t === p).length
    if (n && n !== 2) return 'portal'
  }
  if (d.cells.filter((c) => c.h >= 0 && (c.t === 'c' || c.t === 'x')).length > MAX_CHANGING) return 'crowded'
  return null
}

/** Whether the board can be played, and won: its fewest way if so. */
export function check(d: Draft): { fault: Fault } | { way: Action[] } {
  const fault = faultOf(d)
  if (fault) return { fault }
  const way = solve(readLevel(toLevel(d)))
  return way ? { way } : { fault: 'unsolvable' }
}

/** Whether `way`, played from the start, wins `level` (as the server checks a level sent to it, without the work of finding a way). */
export function wins(level: Level, way: unknown): boolean {
  if (!Array.isArray(way) || way.length > 500) return false
  try {
    const b = readLevel(level)
    let at = b.start
    let s = START_STATE
    for (let i = 0; i < way.length; i++) {
      const a = way[i] as Action
      if (![0, 1, 2, 3, 'left', 'right'].includes(a)) return false
      const m = act(b, at, a, s)
      if (m.outcome === 'won') return i === way.length - 1
      if (m.outcome === 'fell') return false
      at = m.end
      s = m.state
    }
  } catch {}
  return false
}

/** `d` won by its maker in `way`, as it now stands. */
export const withClear = (d: Draft, way: Action[]): Draft => ({ ...d, cleared: { way, level: JSON.stringify(toLevel(d)) } })

/** The way its maker won `d` in, if the board is still the one won (any change to it since, and it is to be won again). */
export function clearedWay(d: Draft): Action[] | null {
  const c = d.cleared
  if (!c || faultOf(d)) return null
  const level = toLevel(d)
  return c.level === JSON.stringify(level) && wins(level, c.way) ? c.way : null
}

/**
 * The board as it is to be seen while it is edited, as a Level, whatever is still missing: with no start or no exit
 * one put on a column (the first, or the last), a portal without its other end left plain; all eight rows and columns,
 * so each column stands where its cell is on the grid. Null with no column.
 */
export function previewLevel(d: Draft): Level | null {
  const columns = d.cells.flatMap((c, i) => (c.h >= 0 ? [i] : []))
  if (!columns.length) return null
  const cells = d.cells.map((c) => ((c.t === 'a' || c.t === 'b') && d.cells.filter((o) => o.h >= 0 && o.t === c.t).length !== 2 ? { ...c, t: '.' as TileChar } : c))
  const start = d.start ?? columns.find((i) => i !== d.exit) ?? columns[0]
  const exit = d.exit ?? [...columns].reverse().find((i) => i !== start) ?? start
  return toLevel({ ...d, cells, start, exit }, true)
}

/** How many worlds there are (WORLDS, worlds.ts: not read here, for the Worker reads this, and not the worlds' looks). */
export const WORLD_COUNT = 6

/** A world's index, kept within the worlds. */
export const worldIndex = (n: number) => Math.max(0, Math.min(WORLD_COUNT - 1, Math.floor(n) || 0))
