// anycube's rules: a cube on a board of columns, each standing to its own height, some none (the void
// round them). A move sends the cube one way across the board, and it slides on until it is stopped:
// by a column higher than the one it is on (it stops in front of it), or by a drop (it goes over the
// edge onto the lower column there, and stops where it lands). Over the board's edge, or into a gap, it
// falls into the void, and the level starts again. It wins on reaching the exit, a column with a pit in
// its top: slid over or dropped onto, the cube falls in.
//
// Some columns carry something on their top, each acting as the cube comes onto it:
// - an arrow sends it on the arrow's way;
// - a brake stops it there;
// - a spring throws it up a step as it goes off it: onto a column one higher, and on;
// - a portal sends it to the other portal of its colour, and on from there the same way;
// - a switch raises every gate that is down and lowers every gate that is up, each time it is gone over;
// - a gate is a column that stands a step higher while it is up;
// - a cracked column falls away once the cube has gone off it;
// - a quake column stands a step higher, or lower, after each earthquake;
// - a brittle column the cube is sent against, higher than it, is smashed down to the cube's height, the cube
//   staying where it is (a move made).
//
// Some boards have a hazard of their own, by the moves made (a turn of the view is not one):
// - lava, up to a height: a column below it is under it, and a cube that comes into it is lost. It may rise a
//   step every so many moves, a column under it once it does, and the cube on it lost with it;
// - earthquakes, every so many moves, each raising the quake columns that are down and lowering those up.
// (A level may be timed too: that is the screen's, by the clock, not the rules'.)
//
// The board is seen from one of its four corners, straight along a diagonal, without perspective (isometric): a
// column's top one step down and one step further away on both ways lies on the screen just where the nearer
// one's does. Where the next column is not as high as the cube (lower, too high, or none), or is hidden, a column top
// that looks to be next to it, from the corner the board is seen from, is: it slides on onto that (on a level that has
// these ways, from the chapter that teaches them). Turning the view is a move of its own.
//
// A level is read from two sets of rows, one character a column: the heights (a digit, '.' none), and
// what is on each (see TILE_CHARS).

/** The four ways a move goes, on the board: +x (east), +z (south), -x (west), -z (north). */
export const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const

export type Direction = 0 | 1 | 2 | 3

/** What is on a column. */
export type Tile =
  | { kind: 'plain' }
  | { kind: 'arrow'; dir: Direction }
  | { kind: 'brake' }
  | { kind: 'spring' }
  | { kind: 'portal'; pair: number }
  | { kind: 'switch' }
  | { kind: 'gate'; up: boolean }
  | { kind: 'cracked' }
  | { kind: 'quake'; up: boolean }
  | { kind: 'brittle' }

export type TileKind = Tile['kind']

/** How each is written in a level's tile rows: '.' a plain column; the arrows by the way they point; a portal's pair by its letter. */
export const TILE_CHARS = { '>': 'arrow 0', v: 'arrow 1', '<': 'arrow 2', '^': 'arrow 3', o: 'brake', j: 'spring', s: 'switch', g: 'gate down', G: 'gate up', c: 'cracked', q: 'quake down', Q: 'quake up', a: 'portal 0', b: 'portal 1', x: 'brittle' } as const

/** A level as it is written: its heights (north to south, each west to east), what is on each column, where the cube starts, and the exit. */
export type Level = {
  rows: string[]
  tiles?: string[]
  start: [number, number]
  exit: [number, number]
  /** Lava up to a height, rising a step every so many moves (0: it stays). */
  lava?: [number, number]
  /** An earthquake every so many moves. */
  quake?: number
  /** The seconds the level gives (none: as long as it takes). */
  seconds?: number
  /** Whether the ways the view makes are taken (from the chapter they are taught in): else none is. */
  seen?: boolean
}

/** A board: its size, each column's height (-1: none; a gate's when it is down), what is on it, the start and the exit, as cells (x + z * w). */
export type Board = {
  w: number
  d: number
  heights: Int8Array
  tiles: Tile[]
  start: number
  exit: number
  portals: Map<number, number>
  lava: { from: number; every: number } | null
  quake: number
  /** Whether the ways the view makes are taken (Level.seen). */
  isSeenOn: boolean
}

/**
 * The four corners the board is seen from, a quarter turn apart: each the way into the picture, along the board
 * (x, z) and down (y). A point that far further in looks to be in the same place.
 */
export const VIEWS = [
  [1, -1, 1],
  [-1, -1, 1],
  [-1, -1, -1],
  [1, -1, -1],
] as const

export type View = 0 | 1 | 2 | 3

/** What changes on a board as it is played: the corner it is seen from, whether the gates are as they were set out (or the other way), the cracked columns fallen, and the moves made. */
export type State = { view: View; flipped: boolean; fallen: ReadonlySet<number>; broken: ReadonlyMap<number, number>; moves: number }

export const START_STATE: State = { view: 0, flipped: false, fallen: new Set(), broken: new Map(), moves: 0 }

/** How high the lava is (columns at a lower height are under it; 0: none). */
export const lavaLevel = (b: Board, s: State) => (b.lava ? b.lava.from + (b.lava.every ? Math.floor(s.moves / b.lava.every) : 0) : 0)

/** How many earthquakes there have been. */
export const quakes = (b: Board, s: State) => (b.quake ? Math.floor(s.moves / b.quake) : 0)

/**
 * A quarter turn as it looks: the board going round, seen from above. The one takes its near side to the right (the
 * action 'right'), the other to the left ('left').
 */
export const COUNTERCLOCKWISE = 1
export const CLOCKWISE = -1

/** The view turned a quarter: the board's near side going to the left (-1) or the right (1). */
export const turned = (s: State, by: -1 | 1): State => ({ ...s, view: (((s.view + by) % 4) + 4) % 4 as View })

/**
 * Where a cube going on to (x, z) at height `y` from `from`, with no column there that high in sight, lands as the view has
 * it: on the column top that the eye sees there, the first thing along its way in through (x, z, y); null if what it
 * meets first is not a top seen whole there (the side of a column, or a top half hidden by one beside it), if the
 * edge it goes over is hidden, or if there is nothing.
 */
export function seenAt(b: Board, x: number, z: number, y: number, s: State, from: [number, number], edge = y) {
  const [ax, ay, az] = VIEWS[s.view]
  let top: { x: number; z: number; y: number } | null = null
  for (let k = -VOID_DEPTH; k <= VOID_DEPTH && !top; k++) {
    const cx = x + k * ax
    const cz = z + k * az
    const cy = y + k * ay
    if (cy < 0) return null
    const h = heightAt(b, cx, cz, s)
    if (h > cy) return null
    if (h === cy && k) top = { x: cx, z: cz, y: cy }
    // (On to the next point in: by the corner of the two columns beside the way, whose sides hide the next top's half if they stand as high.)
    else if (heightAt(b, cx + ax, cz, s) >= cy || heightAt(b, cx, cz + az, s) >= cy) return null
  }
  if (!top) return null
  // (The edge between where it was and where it goes in sight, and its own top up to it: nothing stands in front of them,
  // along the way or to either side of it. `edge`: the height of that edge, where it goes over it to drop.)
  const dx = x - from[0]
  const dz = z - from[1]
  for (const t of [0.3, 0.4, 0.5])
    for (const side of [-0.3, 0, 0.3]) if (isHidden(b, from[0] + dx * t - dz * side, edge, from[1] + dz * t + dx * side, s)) return null
  return top
}

/**
 * The top that takes the place of the column at (x, z) for a cube going on to it at height `y` (see seenAt): any that
 * looks to be there, but where that column is itself as high, only one nearer the eye, hiding it.
 */
export function joinedAt(b: Board, x: number, z: number, y: number, s: State, from: [number, number]) {
  const o = seenAt(b, x, z, y, s, from)
  return o && (heightAt(b, x, z, s) !== y || (o.x - x) * VIEWS[s.view][0] < 0) ? o : null
}

/** Whether the side of the column at (x, z) facing (dx, dz) is all in sight from height `low` up to `high`. */
function isWallSeen(b: Board, x: number, z: number, dx: number, dz: number, low: number, high: number, s: State) {
  for (let y = low + 0.1; y < high; y += 0.25)
    for (const side of [-0.35, 0, 0.35]) if (isHidden(b, x + dx * 0.51 - dz * side, y, z + dz * 0.51 + dx * side, s)) return false
  return true
}

/** Whether a column stands in front of (x, y, z) (in steps), as the eye sees it. */
function isHidden(b: Board, x: number, y: number, z: number, s: State) {
  const [ax, ay, az] = VIEWS[s.view]
  // (Sixteen looks a step on the way out to the eye, each between two, so none falls on a column's edge.)
  for (let i = -VOID_DEPTH * 16; i < 0; i++) {
    const t = (i + 0.5) / 16
    const h = heightAt(b, Math.round(x + t * ax), Math.round(z + t * az), s)
    if (h >= 0 && y + t * ay < h) return true
  }
  return false
}

/** What a move did. */
export type Outcome = 'blocked' | 'stopped' | 'won' | 'fell'

/**
 * One step of a move, for it to be shown: slid to a column at the height it was at; dropped to that column's height
 * (or below the board, into the void); thrown up a step by a spring onto the next; gone through a portal; turned by
 * an arrow; the gates flipped by a switch; a cracked column fallen away behind it; stopped by a brake; a brittle column smashed down.
 */
export type Step =
  | { kind: 'slide' | 'drop' | 'hop'; x: number; z: number; y: number }
  | { kind: 'portal'; x: number; z: number; y: number; from: number }
  | { kind: 'seen'; x: number; z: number; y: number }
  | { kind: 'turn'; dir: Direction }
  | { kind: 'switch'; flipped: boolean }
  | { kind: 'crack'; cell: number }
  | { kind: 'smash'; cell: number; y: number }
  | { kind: 'brake' }
  | { kind: 'quake' }
  | { kind: 'rise'; level: number }

/**
 * A move: what it did, where the cube ended (-1: in the void), the board's state after it, its steps, and the kinds
 * of tile it came onto ('seen': along a way only the view makes). `isLooped`: sent round a ring for ever, stopped
 * once round (no help to a solution).
 */
export type Move = { outcome: Outcome; end: number; state: State; steps: Step[]; touched: Set<TileKind | 'seen'>; isLooped?: boolean }

/** How far the cube is shown falling below the board into the void (columns' heights). */
export const VOID_DEPTH = 12

function tileOf(c: string | undefined): Tile {
  const t = c && c in TILE_CHARS ? TILE_CHARS[c as keyof typeof TILE_CHARS] : 'plain'
  const [kind, arg] = t.split(' ')
  switch (kind) {
    case 'arrow':
      return { kind, dir: Number(arg) as Direction }
    case 'portal':
      return { kind, pair: Number(arg) }
    case 'gate':
    case 'quake':
      return { kind, up: arg === 'up' }
    case 'brake':
    case 'spring':
    case 'switch':
    case 'cracked':
    case 'brittle':
      return { kind }
    default:
      return { kind: 'plain' }
  }
}

export function readLevel(level: Level): Board {
  const d = level.rows.length
  const w = Math.max(...level.rows.map((r) => r.length))
  const heights = new Int8Array(w * d).fill(-1)
  const tiles: Tile[] = Array.from({ length: w * d }, () => ({ kind: 'plain' }))
  level.rows.forEach((row, z) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x]
      if (c >= '0' && c <= '9') heights[x + z * w] = Number(c)
      if (heights[x + z * w] >= 0) tiles[x + z * w] = tileOf(level.tiles?.[z]?.[x])
    }
  })
  const cell = ([x, z]: [number, number]) => x + z * w
  // Each portal to its other: the two of a pair.
  const portals = new Map<number, number>()
  const byPair = new Map<number, number[]>()
  tiles.forEach((t, i) => t.kind === 'portal' && byPair.set(t.pair, [...(byPair.get(t.pair) ?? []), i]))
  for (const [pair, cells] of byPair) {
    if (cells.length !== 2) throw new Error(`Portal ${pair} needs two ends, not ${cells.length}`)
    portals.set(cells[0], cells[1])
    portals.set(cells[1], cells[0])
  }
  const lava = level.lava ? { from: level.lava[0], every: level.lava[1] } : null
  const board: Board = { w, d, heights, tiles, start: cell(level.start), exit: cell(level.exit), portals, lava, quake: level.quake ?? 0, isSeenOn: !!level.seen }
  if (heights[board.start] < 0 || heights[board.exit] < 0) throw new Error('The start and the exit must be on columns')
  return board
}

/** Whether a gate, or a quake column, is up now. */
export function isUp(b: Board, cell: number, s: State) {
  const t = b.tiles[cell]
  if (t.kind === 'gate') return t.up !== s.flipped
  if (t.kind === 'quake') return t.up !== (quakes(b, s) % 2 === 1)
  return false
}

/** A column's height now, as it stands (-1 for none, off the board too, or fallen away), lava or not. */
export function standing(b: Board, cell: number, s: State = START_STATE) {
  if (b.heights[cell] < 0 || s.fallen.has(cell)) return -1
  const broken = s.broken.get(cell)
  if (broken !== undefined) return broken
  return b.heights[cell] + (isUp(b, cell, s) ? 1 : 0)
}

/** A column's height now, to stand on (-1 for none, off the board too, fallen away, or under the lava). */
export function heightAt(b: Board, x: number, z: number, s: State = START_STATE) {
  if (x < 0 || z < 0 || x >= b.w || z >= b.d) return -1
  const h = standing(b, x + z * b.w, s)
  return h < lavaLevel(b, s) ? -1 : h
}

export const heightOf = (b: Board, cell: number, s: State = START_STATE) => heightAt(b, cell % b.w, Math.floor(cell / b.w), s)

/** The cube on `at` sent the way `dir`, the board as `s` has it. */
export function move(b: Board, at: number, dir: Direction, s: State = START_STATE): Move {
  let state = s
  let x = at % b.w
  let z = Math.floor(at / b.w)
  let y = heightOf(b, at, state)
  let way = dir
  /** Thrown up off a spring: the step it may come onto. */
  let lift = 0
  const steps: Step[] = []
  const touched = new Set<TileKind | 'seen'>()
  const crack = (cell: number) => {
    if (b.tiles[cell].kind !== 'cracked' || state.fallen.has(cell)) return
    state = { ...state, fallen: new Set([...state.fallen, cell]) }
    steps.push({ kind: 'crack', cell })
  }
  const end = (outcome: Outcome, cell: number): Move => {
    if (outcome !== 'stopped') return { outcome, end: cell, state, steps, touched }
    // A move made: the hazards that go by the moves.
    const before = state
    state = { ...state, moves: state.moves + 1 }
    if (quakes(b, state) !== quakes(b, before)) steps.push({ kind: 'quake' })
    const level = lavaLevel(b, state)
    if (level !== lavaLevel(b, before)) steps.push({ kind: 'rise', level })
    if (heightOf(b, cell, state) < 0) {
      const cx = cell % b.w
      const cz = Math.floor(cell / b.w)
      steps.push({ kind: 'drop', x: cx, z: cz, y: -VOID_DEPTH })
      return { outcome: 'fell', end: -1, state, steps, touched }
    }
    return { outcome, end: cell, state, steps, touched }
  }
  // (A cube sent round a ring of arrows and springs stops where it comes back to the way it was going round.)
  const been = new Set<string>()
  for (;;) {
    const here = `${x + z * b.w}|${way}|${lift}|${y}|${state.flipped ? 1 : 0}|${state.fallen.size}|${state.broken.size}`
    if (been.has(here)) return { ...end('stopped', x + z * b.w), isLooped: true }
    been.add(here)
    const [dx, dz] = DIRECTIONS[way]
    const nx = x + dx
    const nz = z + dz
    const h = heightAt(b, nx, nz, state)
    const top = y + lift
    // Where the next column is not as high (lower, too high, or none): onto what looks to be next to it, if anything does.
    // (Not in the air off a spring: no top of its own there for another to look joined to.)
    const seen = !b.isSeenOn || lift ? null : joinedAt(b, nx, nz, top, state, [x, z])
    if (h > top && !seen) {
      // Against a brittle column: smashed down to the cube's height, the cube where it is.
      const next = nx + nz * b.w
      if (b.tiles[next].kind === 'brittle') {
        state = { ...state, broken: new Map(state.broken).set(next, top) }
        steps.push({ kind: 'smash', cell: next, y: top })
        touched.add('brittle')
        return end('stopped', x + z * b.w)
      }
      return end(steps.length ? 'stopped' : 'blocked', x + z * b.w)
    }
    // Off the column it was on: a cracked one falls away behind it.
    crack(x + z * b.w)
    const hopped = lift > 0
    lift = 0
    let dropped = false
    // Over an edge toward the eye (its side in sight below it), with nothing as high next to it: onto a lower top that
    // looks to stand right there below the edge, if one does (the highest, which it would meet first falling); else
    // onto what is really there, if anything.
    let below: { x: number; z: number; y: number; at: number } | null = null
    const isTowardEye = dx * VIEWS[state.view][0] + dz * VIEWS[state.view][2] < 0
    if (!seen && h < top && b.isSeenOn && !hopped && isTowardEye)
      for (let at = top - 1; at >= (h < 0 ? -VOID_DEPTH + 1 : h) && !below; at--) {
        const o = seenAt(b, nx, nz, at, state, [x, z], top)
        // (At the real column's own height, only a top nearer the eye, hiding the real one, takes its place. And the
        // column's own side below the edge, down to where the top looks to be, all in sight: else it does not look to
        // stand right below.)
        if (o && !(b.lava && at < lavaLevel(b, state)) && (at > h || (o.x - nx) * VIEWS[state.view][0] < 0) && isWallSeen(b, x, z, dx, dz, at, top, state)) below = { ...o, at }
      }
    if (below) {
      steps.push({ kind: 'slide', x: nx, z: nz, y: top })
      // (Shown dropping to whichever of the two is nearer the eye, the same on the screen.)
      const isNearer = (below.x - nx) * VIEWS[state.view][0] < 0
      steps.push({ kind: 'drop', ...(isNearer ? { x: below.x, z: below.z, y: below.y } : { x: nx, z: nz, y: below.at }) })
      steps.push({ kind: 'seen', x: below.x, z: below.z, y: below.y })
      touched.add('seen')
      x = below.x
      z = below.z
      y = below.y
      dropped = true
    } else if (seen) {
      // (Shown sliding to whichever of the two is nearer the eye, the same on the screen, so as not to go behind anything.)
      const isNearer = (seen.x - nx) * VIEWS[state.view][0] < 0
      steps.push(isNearer ? { kind: 'slide', ...seen } : { kind: 'slide', x: nx, z: nz, y: top })
      steps.push({ kind: 'seen', ...seen })
      touched.add('seen')
      x = seen.x
      z = seen.z
      y = seen.y
    } else {
      x = nx
      z = nz
      steps.push({ kind: hopped ? 'hop' : 'slide', x, z, y: hopped ? Math.max(h, y) : y })
      if (h < 0) {
        steps.push({ kind: 'drop', x, z, y: -VOID_DEPTH })
        return end('fell', -1)
      }
      if (h < top) {
        steps.push({ kind: 'drop', x, z, y: h })
        dropped = true
      }
      // Off a spring: it lands on the next column, and stops there as on landing from a drop.
      if (hopped) dropped = true
      y = h
    }
    let cell = x + z * b.w
    if (cell === b.exit) return end('won', cell)
    const tile = b.tiles[cell]
    touched.add(tile.kind)
    switch (tile.kind) {
      case 'brake':
        steps.push({ kind: 'brake' })
        return end('stopped', cell)
      case 'arrow':
        if (tile.dir !== way) steps.push({ kind: 'turn', dir: tile.dir })
        way = tile.dir
        continue
      case 'spring':
        lift = 1
        continue
      case 'switch':
        state = { ...state, flipped: !state.flipped }
        steps.push({ kind: 'switch', flipped: state.flipped })
        break
      case 'portal': {
        const other = b.portals.get(cell)!
        const oh = heightOf(b, other, state)
        x = other % b.w
        z = Math.floor(other / b.w)
        steps.push({ kind: 'portal', x, z, y: oh, from: cell })
        cell = other
        y = oh
        break
      }
    }
    if (dropped) return end('stopped', cell)
  }
}

/** A place in play: the cube's column and the board's state, as one key. (The view only where it makes ways: else no move goes otherwise for it.) */
const keyOf = (b: Board, cell: number, s: State) => `${cell}|${b.isSeenOn ? s.view : 0}|${s.flipped ? 1 : 0}|${[...s.fallen].sort((a, b) => a - b).join(',')}|${[...s.broken].sort((a, b) => a[0] - b[0]).join(';')}|${clock(b, s)}`

/** What of the moves made matters to what comes: how high the lava is and how far to its next step, or where the earthquakes are in their round. */
function clock(b: Board, s: State) {
  if (b.lava?.every) return Math.min(s.moves, (10 - b.lava.from) * b.lava.every)
  return b.quake ? s.moves % (2 * b.quake) : 0
}

/** What the player does: a move one of the four ways, or the view turned a quarter (the board's near side going to that side). */
export type Action = Direction | 'left' | 'right'

const ACTIONS: Action[] = [0, 1, 2, 3, 'left', 'right']
/** The moves alone: where the view makes no ways, turning it changes nothing a move does. */
const MOVES: Action[] = [0, 1, 2, 3]

/** Where `a` from `cell` leads: a turn of the view goes nowhere, and is always taken. */
export function act(b: Board, cell: number, a: Action, s: State): Move {
  if (a === 'left' || a === 'right') return { outcome: 'stopped', end: cell, state: turned(s, a === 'left' ? -1 : 1), steps: [], touched: new Set() }
  return move(b, cell, a, s)
}

type Node = { cell: number; state: State; n: number; prev: string | null; dir: Action }

/** Every place the cube can come to rest in from `from`, with the fewest moves to it, and the first winning move found. */
function explore(b: Board, from: number, s: State) {
  const nodes = new Map<string, Node>()
  const startKey = keyOf(b, from, s)
  nodes.set(startKey, { cell: from, state: s, n: 0, prev: null, dir: 0 })
  const edges = new Map<string, string[]>()
  const winners = new Set<string>()
  let win: { prev: string; dir: Action; n: number } | null = null
  const queue = [startKey]
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i]
    const node = nodes.get(k)!
    const out: string[] = []
    for (const dir of b.isSeenOn ? ACTIONS : MOVES) {
      const m = act(b, node.cell, dir, node.state)
      if (m.outcome === 'won') {
        winners.add(k)
        if (!win) win = { prev: k, dir, n: node.n + 1 }
        continue
      }
      if (m.outcome !== 'stopped' || m.isLooped) continue
      const nk = keyOf(b, m.end, m.state)
      out.push(nk)
      if (nodes.has(nk)) continue
      nodes.set(nk, { cell: m.end, state: m.state, n: node.n + 1, prev: k, dir })
      queue.push(nk)
    }
    edges.set(k, out)
  }
  return { nodes, edges, winners, win, startKey }
}

/** The fewest moves from `from` (the board as `s` has it) to the exit, in order, or null if the exit cannot be reached from there. */
export function solve(b: Board, from = b.start, s: State = START_STATE): Action[] | null {
  const { nodes, win, startKey } = explore(b, from, s)
  if (!win) return null
  const way: Action[] = [win.dir]
  for (let k = win.prev; k !== startKey; ) {
    const n = nodes.get(k)!
    way.unshift(n.dir)
    k = n.prev!
  }
  return way
}

/** What a level asks: the fewest moves it takes, how many places the cube can rest in, and how many of those are dead ends (the exit out of reach from them). */
export function measure(b: Board) {
  const { nodes, edges, winners, win } = explore(b, b.start, START_STATE)
  // Back from the places a move wins from: every place that leads to one of them.
  const into = new Map<string, string[]>()
  for (const [k, out] of edges) for (const o of out) into.set(o, [...(into.get(o) ?? []), k])
  const alive = new Set(winners)
  const queue = [...winners]
  for (let i = 0; i < queue.length; i++) for (const p of into.get(queue[i]) ?? []) if (!alive.has(p)) alive.add(p), queue.push(p)
  return { fewest: win?.n ?? 0, resting: nodes.size, dead: nodes.size - alive.size }
}

/** The kinds of tile the cube comes onto on its way along `way` from the start ('seen': a way only the view makes). */
export function kindsUsed(b: Board, way: Action[]) {
  const kinds = new Set<TileKind | 'seen'>()
  let at = b.start
  let s = START_STATE
  for (const d of way) {
    const m = act(b, at, d, s)
    for (const k of m.touched) kinds.add(k)
    at = m.end
    s = m.state
  }
  kinds.delete('plain')
  return kinds
}
