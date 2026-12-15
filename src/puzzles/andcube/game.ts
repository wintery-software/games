// andcube's rules: a cube on a board of columns, each standing to its own height, some none (the void
// round them). A move sends the cube one way across the board, and it slides on until it is stopped:
// by a column higher than the one it is on (it stops in front of it), or by a drop (it goes over the
// edge onto the lower column there, and stops where it lands). It never climbs. Over the board's edge,
// or into a gap, it falls into the void, and the level starts again. It wins on reaching the exit, a
// column with a pit in its top: slid over or dropped onto, the cube falls in.
//
// The board is read from rows of characters, one a column: a digit is its height, '.' none.

/** The four ways a move goes, on the board: +x (east), +z (south), -x (west), -z (north). */
export const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const

export type Direction = 0 | 1 | 2 | 3

/** A level as it is written: its rows (north to south, each west to east), where the cube starts, and the exit. */
export type Level = { rows: string[]; start: [number, number]; exit: [number, number] }

/** A board: its size, each column's height (-1: none), the cube's start and the exit, as cells (x + z * w). */
export type Board = { w: number; d: number; heights: Int8Array; start: number; exit: number }

/** What a move did. */
export type Outcome = 'blocked' | 'stopped' | 'won' | 'fell'

/** One step of a move, for it to be shown: slid to a column at the height it was at, or dropped to that column's height (or below the board, falling into the void). */
export type Step = { kind: 'slide' | 'drop'; x: number; z: number; y: number }

/** A move: what it did, where the cube ended (-1: in the void), and its steps. */
export type Move = { outcome: Outcome; end: number; steps: Step[] }

/** How far the cube is shown falling below the board into the void (columns' heights). */
export const VOID_DEPTH = 12

export function readLevel(level: Level): Board {
  const d = level.rows.length
  const w = Math.max(...level.rows.map((r) => r.length))
  const heights = new Int8Array(w * d).fill(-1)
  level.rows.forEach((row, z) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x]
      if (c >= '0' && c <= '9') heights[x + z * w] = Number(c)
    }
  })
  const cell = ([x, z]: [number, number]) => x + z * w
  const board = { w, d, heights, start: cell(level.start), exit: cell(level.exit) }
  if (heights[board.start] < 0 || heights[board.exit] < 0) throw new Error('The start and the exit must be on columns')
  return board
}

/** A column's height, -1 for none (off the board too). */
export function heightAt(b: Board, x: number, z: number) {
  return x < 0 || z < 0 || x >= b.w || z >= b.d ? -1 : b.heights[x + z * b.w]
}

/** The cube on `at` sent the way `dir`. */
export function move(b: Board, at: number, dir: Direction): Move {
  const [dx, dz] = DIRECTIONS[dir]
  let x = at % b.w
  let z = Math.floor(at / b.w)
  let y = b.heights[at]
  const steps: Step[] = []
  for (;;) {
    const nx = x + dx
    const nz = z + dz
    const h = heightAt(b, nx, nz)
    if (h > y) return { outcome: steps.length ? 'stopped' : 'blocked', end: x + z * b.w, steps }
    x = nx
    z = nz
    steps.push({ kind: 'slide', x, z, y })
    const cell = x + z * b.w
    if (h < 0) {
      steps.push({ kind: 'drop', x, z, y: -VOID_DEPTH })
      return { outcome: 'fell', end: -1, steps }
    }
    if (h < y) {
      y = h
      steps.push({ kind: 'drop', x, z, y })
    }
    if (cell === b.exit) return { outcome: 'won', end: cell, steps }
    if (steps[steps.length - 1].kind === 'drop') return { outcome: 'stopped', end: cell, steps }
  }
}

/** Every column the cube can come to rest on from `from`, each with the fewest moves to it and the move that comes to it first. */
function reach(b: Board, from: number) {
  const moves = new Map<number, { n: number; prev: number; dir: Direction }>([[from, { n: 0, prev: -1, dir: 0 }]])
  let wins: { n: number; prev: number; dir: Direction } | null = null
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]
    const n = moves.get(at)!.n
    for (const dir of [0, 1, 2, 3] as Direction[]) {
      const m = move(b, at, dir)
      if (m.outcome === 'won') {
        if (!wins) wins = { n: n + 1, prev: at, dir }
        continue
      }
      if (m.outcome !== 'stopped' || moves.has(m.end)) continue
      moves.set(m.end, { n: n + 1, prev: at, dir })
      queue.push(m.end)
    }
  }
  return { moves, wins }
}

/** The fewest moves from `from` to the exit, in order, or null if the exit cannot be reached from there. */
export function solve(b: Board, from = b.start): Direction[] | null {
  const { moves, wins } = reach(b, from)
  if (!wins) return null
  const way: Direction[] = [wins.dir]
  for (let at = wins.prev; at !== from; ) {
    const m = moves.get(at)!
    way.unshift(m.dir)
    at = m.prev
  }
  return way
}

/** What a level asks: the fewest moves it takes, how many columns the cube can rest on, and how many of those are dead ends (the exit out of reach from them). */
export function measure(b: Board) {
  const { moves } = reach(b, b.start)
  let dead = 0
  for (const at of moves.keys()) if (!solve(b, at)) dead++
  return { fewest: solve(b)?.length ?? 0, resting: moves.size, dead }
}
