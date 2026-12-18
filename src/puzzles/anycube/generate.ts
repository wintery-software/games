// Makes an anycube level from a plan and a seed: boards drawn at random, each solved by search (game.ts). Of the starts
// and exits tried on a board, the one taken is the hardest whose fewest moves come onto every tile the level brings
// in: by the fewest moves, then by the dead ends (places the exit cannot be reached from). A long level must also
// read (see `faults`): what its way needs in sight, and no move on it that only passes the time.
//
// The same plan and seed make the same level, wherever it is made: scripts/anycube-levels.mjs makes anycube's and
// Anycube Mirage's levels with it, and the browser a level of its own (random.ts). No Node, no clock: only the seed.

import { type Action, type Board, type Level, type State, START_STATE, VIEWS, VOID_DEPTH, act, heightAt, kindsUsed, measure, readLevel, solve } from './game.ts'

/** A thing a level can bring in: a tile's kind, or 'seen' (a way the view makes). */
export type Need = 'arrow' | 'brake' | 'spring' | 'portal' | 'cracked' | 'switch' | 'quake' | 'brittle' | 'seen'

/** What a level is made to: what it brings in, its board's size, how many raised platforms, the fewest moves wanted, and its hazards. */
export type Plan = {
  need: Need[]
  size: number
  tiers: number
  /** The fewest moves wanted: at least, and at most. */
  want: [number, number]
  /** Lava up to a height, rising a step every so many moves. */
  lava?: [number, number]
  /** An earthquake every so many moves. */
  quake?: number
  /** Against the clock: `seconds`, or as many as its fewest moves call for. */
  timed?: boolean
  seconds?: number
  /** A level written by hand, made as it is. */
  level?: Level
  /** No way the view makes on its fewest moves. */
  early?: boolean
  /** Brings things in: kept easy. */
  easy?: boolean
  /** Long: what its way needs must be in sight, and it is worked on until it reads. */
  isLong?: boolean
  /** What it brings in for the first time: those it must not be passed without. */
  first?: Need[]
  /** The board's outline, cut from the floor drawn (none: as drawn). */
  shape?: Shape
}

/**
 * A board's outline: a ring round a hole, a cross, a diamond, two halves with a gorge between them and a bridge or two
 * over it, or stairs (the board rising a step at a time from one corner).
 */
export type Shape = 'ring' | 'cross' | 'diamond' | 'gorge' | 'stairs'
export const SHAPES: readonly Shape[] = ['ring', 'cross', 'diamond', 'gorge', 'stairs']

/** A level made: as a level is written, with its fewest moves. */
export type Made = Level & { fewest: number }

/** The same numbers from the same seed (mulberry32), and whole numbers and picks from them. */
export function mulberry32(seed: number) {
  let s = seed
  const next = () => {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: <T>(a: readonly T[]): T => a[Math.floor(next() * a.length)],
  }
}

export type Random = ReturnType<typeof mulberry32>

/** A seed from any text (a number or words): the same text, the same seed (FNV-1a, 32 bits). */
export function seedOf(text: string) {
  let h = 0x811c9dc5
  for (const c of new TextEncoder().encode(text.trim())) h = Math.imul(h ^ c, 0x01000193)
  return h >>> 0
}

/** What a level is made with: its numbers, whether the view makes ways, and the levels already made (none made twice). */
type Maker = { r: Random; seen: boolean; taken: Set<string> }

/** How many of each tile a board with it gets. */
const COUNTS: Record<string, [number, number]> = { arrow: [2, 4], brake: [1, 3], spring: [1, 3], portal: [1, 1], cracked: [2, 5], switch: [1, 2], quake: [3, 6], brittle: [2, 4] }

/** The seconds a timed level gives: some to think, and some for each move. */
export const secondsFor = (fewest: number) => Math.ceil((15 + fewest * 4) / 5) * 5

type Drawn = { rows: string[]; tiles: string[] }

/**
 * A board drawn at random: a floor at height 0, `tiers - 1` raised platforms on it, each a step up from what it
 * stands on, walls a step above the floor round them, gaps; then the tiles on it.
 */
function draw({ r: { next: rng, int, pick } }: Maker, w: number, d: number, tiers: number, kinds: Need[], shape?: Shape): Drawn {
  const h = Array.from({ length: d }, () => Array<number>(w).fill(-1))
  const rect = (minW: number, minD: number, maxW: number, maxD: number, raise: boolean) => {
    const rw = int(minW, maxW)
    const rd = int(minD, maxD)
    const x0 = int(0, w - rw)
    const z0 = int(0, d - rd)
    for (let z = z0; z < z0 + rd; z++) for (let x = x0; x < x0 + rw; x++) h[z][x] = raise ? (h[z][x] < 0 ? 0 : h[z][x] + 1) : Math.max(h[z][x], 0)
  }
  rect(Math.ceil(w * 0.6), Math.ceil(d * 0.6), w, d, false)
  rect(2, 2, Math.ceil(w / 2), Math.ceil(d / 2), false)
  for (let t = 1; t < tiers; t++) rect(2, 2, Math.ceil(w * 0.6), Math.ceil(d * 0.6), true)
  if (shape) cut(h, shape, int)
  const walls = 0.08 + rng() * 0.06
  const gaps = 0.03 + rng() * 0.04
  const floor = h.map((row) => [...row])
  for (let z = 0; z < d; z++)
    for (let x = 0; x < w; x++) {
      if (floor[z][x] < 0) continue
      const r = rng()
      if (r < gaps) h[z][x] = -1
      else if (r < gaps + walls) h[z][x] = floor[z][x] + 1
    }
  const t = Array.from({ length: d }, () => Array<string>(w).fill('.'))
  const free = (): [number, number] | null => {
    for (let tries = 0; tries < 50; tries++) {
      const x = int(0, w - 1)
      const z = int(0, d - 1)
      if (h[z][x] >= 0 && t[z][x] === '.') return [x, z]
    }
    return null
  }
  const put = (c: string) => {
    const at = free()
    if (at) t[at[1]][at[0]] = c
    return at
  }
  for (const k of kinds.filter((k) => k in COUNTS)) {
    const [lo, hi] = COUNTS[k]
    for (let n = int(lo, hi); n > 0; n--) {
      if (k === 'arrow') put(pick(['>', 'v', '<', '^']))
      else if (k === 'brake') put('o')
      else if (k === 'spring') put('j')
      else if (k === 'cracked') put('c')
      else if (k === 'brittle') {
        // (A wall, a step or two above the column it stood as.)
        const at = put('x')
        if (at) h[at[1]][at[0]] = Math.min(9, h[at[1]][at[0]] + int(1, 2))
      } else if (k === 'quake') put(rng() < 0.5 ? 'q' : 'Q')
      else if (k === 'portal') {
        put('a')
        put('a')
      } else if (k === 'switch') {
        put('s')
        for (let g = int(2, 4); g > 0; g--) put(rng() < 0.5 ? 'g' : 'G')
      }
    }
  }
  return { rows: h.map((row) => row.map((v) => (v < 0 ? '.' : String(v))).join('')), tiles: t.map((row) => row.join('')) }
}

/** The board's heights `h` cut to `shape` (Plan.shape). */
function cut(h: number[][], shape: Shape, int: Random['int']) {
  const d = h.length
  const w = h[0].length
  const [cx, cz] = [(w - 1) / 2, (d - 1) / 2]
  const keep = (x: number, z: number, is: boolean) => {
    if (!is) h[z][x] = -1
  }
  if (shape === 'ring') {
    const [rx, rz] = [int(0, Math.max(0, Math.floor(w / 2) - 2)), int(0, Math.max(0, Math.floor(d / 2) - 2))]
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) keep(x, z, Math.abs(x - cx) > rx + 0.5 || Math.abs(z - cz) > rz + 0.5)
  } else if (shape === 'cross') {
    const [bw, bd] = [int(1, Math.max(1, Math.ceil(w / 3))), int(1, Math.max(1, Math.ceil(d / 3)))]
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) keep(x, z, Math.abs(x - cx) <= bw || Math.abs(z - cz) <= bd)
  } else if (shape === 'diamond') {
    const r = (w + d) / 4 + int(0, 1)
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) keep(x, z, Math.abs(x - cx) + Math.abs(z - cz) <= r)
  } else if (shape === 'gorge') {
    // (Across the longer way, a bridge or two left over it.)
    const isAcross = w >= d
    const [long, short] = isAcross ? [w, d] : [d, w]
    const at = int(Math.floor(long / 3), Math.ceil((2 * long) / 3) - 1)
    const bridges = new Set([int(0, short - 1), int(0, short - 1)])
    for (let k = 0; k < short; k++) if (!bridges.has(k)) keep(isAcross ? at : k, isAcross ? k : at, false)
  } else if (shape === 'stairs') {
    const [sx, sz, every] = [int(0, 1), int(0, 1), int(2, 3)]
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++) if (h[z][x] >= 0) h[z][x] = Math.min(9, h[z][x] + Math.floor(((sx ? w - 1 - x : x) + (sz ? d - 1 - z : z)) / every))
  }
}

/** A level as it is weighed: the level, how much it is liked, and what it asks (measure()). */
type Found = { level: Level & { tiles: string[] }; score: number; fewest: number; resting: number; dead: number }

/** The hardest start and exit tried on a board that the level's plan allows: plain columns both, its tiles all on the way. */
function best(g: Maker, { rows, tiles }: Drawn, plan: Plan, tries: number): Found | null {
  const { pick } = g.r
  const [, hi] = plan.want
  const plain: [number, number][] = []
  rows.forEach((row, z) => [...row].forEach((c, x) => c !== '.' && tiles[z][x] === '.' && plain.push([x, z])))
  if (plain.length < 2) return null
  let top: Found | null = null
  for (let i = 0; i < tries; i++) {
    const start = pick(plain)
    const exit = pick(plain)
    if (start === exit) continue
    // The exit never a wall standing over every neighbour: a pit at the top of a pillar reads badly.
    const [ex, ez] = exit
    const hx = Number(rows[ez][ex])
    const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => rows[ez + dz]?.[ex + dx]).filter((c) => c && c !== '.').map(Number)
    if (around.length && around.every((v) => v < hx)) continue
    const lava = plan.lava?.[0] ?? 0
    if (Number(rows[start[1]][start[0]]) < lava || hx < lava) continue
    // (The view's ways only from the chapter that teaches them.)
    const level = { rows, tiles, start, exit, ...hazards(plan), ...(g.seen ? { seen: true } : {}) }
    let board
    try {
      board = readLevel(level)
    } catch {
      return null
    }
    const m = measure(board)
    if (m.fewest < 2 || m.fewest > hi) continue
    if (!needed(g, board, level, plan)) continue
    // Under the fewest moves wanted, much less liked than any within them.
    const score = scoreOf(m, plan, level, board)
    if (!top || score > top.score) top = { level, score, ...m }
  }
  return top
}

/** A plan's hazards, as a level has them. */
const hazards = (plan: Plan) => ({ ...(plan.lava ? { lava: plan.lava } : {}), ...(plan.quake ? { quake: plan.quake } : {}) })

/** A place and the board's state, as the searches below tell them apart. */
const keyOf = (cell: number, s: State) => `${cell}|${s.view}|${s.flipped ? 1 : 0}|${[...s.fallen].sort()}|${[...s.broken].sort()}|${s.moves}`

const ACTIONS: Action[] = [0, 1, 2, 3, 'left', 'right']

/**
 * Whether the level can be won without ever coming onto `kind` (a tile's kind, or 'seen'): every place and view it
 * can reach by moves that do not, up to `depth` moves.
 */
function winsWithout(board: Board, kind: Need, depth = 40) {
  let ring: [number, State][] = [[board.start, START_STATE]]
  const been = new Set([keyOf(board.start, START_STATE)])
  for (let d = 0; d < depth && ring.length; d++) {
    const next: [number, State][] = []
    for (const [cell, s] of ring) {
      for (const a of ACTIONS) {
        const m = act(board, cell, a, s)
        if (m.touched.has(kind)) continue
        if (m.outcome === 'won') return true
        if (m.outcome !== 'stopped') continue
        const k = keyOf(m.end, m.state)
        if (been.has(k) || been.size > 300000) continue
        been.add(k)
        next.push([m.end, m.state])
      }
    }
    ring = next
  }
  return false
}

/** Whether a move from anywhere the level can reach would go a way only the view makes, were those ways taken. */
function looksJoined(level: Level) {
  const board = readLevel({ ...level, seen: true })
  const todo: [number, State][] = [[board.start, START_STATE]]
  const been = new Set([keyOf(board.start, START_STATE)])
  while (todo.length) {
    const [cell, s] = todo.pop()!
    for (const a of ACTIONS) {
      const m = act(board, cell, a, s)
      if (m.touched.has('seen')) return true
      if (m.outcome !== 'stopped' || s.moves > 40) continue
      const k = keyOf(m.end, m.state)
      if (been.has(k) || been.size > 300000) continue
      been.add(k)
      todo.push([m.end, m.state])
    }
  }
  return false
}

type Measure = ReturnType<typeof measure>

/**
 * How much a level is liked: the harder the better, by its fewest moves and its dead ends; but a level that brings
 * something in, the easier to get used to it the better: few columns, few places to be stuck in.
 */
function scoreOf(m: Measure, plan: Plan, level: Level, board: Board) {
  const [lo] = plan.want
  const short = m.fewest < lo ? 1000 : 0
  if (plan.easy) return -m.dead * 4 - columnsOf(level) - m.resting / 10 - short
  return m.fewest * 10 + Math.min(m.dead, 12) + Math.min(m.resting, 400) / 20 - short - faults(board, m) * 100
}

/** How much of the top of column `cell` is in sight (0–1), no column in front of it, nor the black hole, a column's height above the exit, nor the cube if it is on `cube`. */
function sightOf(board: Board, s: State, cell: number, cube = -1) {
  const [ax, ay, az] = VIEWS[s.view]
  const [cx, cz] = [cell % board.w, Math.floor(cell / board.w)]
  const y = heightAt(board, cx, cz, s)
  if (y < 0) return 0
  const on = (x: number, z: number) => (x >= 0 && x < board.w ? x + z * board.w : -1)
  const h = (x: number, z: number) => heightAt(board, x, z, s) + (on(x, z) !== cell && on(x, z) >= 0 && (on(x, z) === board.exit || on(x, z) === cube) ? 1 : 0)
  let seen = 0
  for (const dx of [-0.3, 0, 0.3])
    for (const dz of [-0.3, 0, 0.3]) {
      let clear = true
      for (let i = -VOID_DEPTH * 8; i < 0 && clear; i++) {
        const t = (i + 0.5) / 8
        const at = h(Math.round(cx + dx + t * ax), Math.round(cz + dz + t * az))
        if (at >= 0 && y + t * ay < at - 1e-6) clear = false
      }
      if (clear) seen++
    }
  return seen / 9
}

/** How much of the black hole on the exit is in sight (0–1): points over its three near faces, no column in front of them. */
function holeOf(board: Board, s: State) {
  const [ax, , az] = VIEWS[s.view]
  const [ex, ez] = [board.exit % board.w, Math.floor(board.exit / board.w)]
  const y = heightAt(board, ex, ez, s)
  const points: [number, number, number][] = []
  for (const u of [-0.3, 0, 0.3])
    for (const v of [0.15, 0.45, 0.75]) points.push([ex - ax * 0.42, y + v, ez + u], [ex + u, y + v, ez - az * 0.42], [ex + u, y + 0.84, ez + v - 0.45])
  const isHidden = ([px, py, pz]: [number, number, number]) => {
    for (let t = 0.03; t < VOID_DEPTH; t += 0.06) {
      const x = px - ax * t
      const z = pz - az * t
      if (Math.abs(x - Math.round(x)) < 0.48 && Math.abs(z - Math.round(z)) < 0.48 && heightAt(board, Math.round(x), Math.round(z), s) > py + t) return true
    }
    return false
  }
  return points.filter((p) => !isHidden(p)).length / points.length
}

/**
 * What makes a long level hard to read rather than hard, counted: a portal, a switch or the exit out of sight at the
 * start (a portal not all in sight); the black hole half hidden then, or as the cube goes into it; a tile out of sight
 * from every corner; a top its way comes onto out of sight as the cube does; a move on its way back to where the cube
 * has been, nothing changed (it only waits for an earthquake or the lava); more than two turns of the view to every
 * five moves; most of its places dead ends; and a move that goes round for ever.
 */
export function faults(board: Board, m: Measure) {
  let n = 0
  const views = ([0, 1, 2, 3] as const).map((view) => ({ ...START_STATE, view }))
  board.tiles.forEach((t, cell) => {
    if (board.heights[cell] < 0 || (t.kind === 'plain' && cell !== board.exit)) return
    if ((t.kind === 'portal' || t.kind === 'switch' || cell === board.exit) && sightOf(board, views[0], cell, board.start) < (t.kind === 'portal' ? 0.9 : 0.6)) n++
    if (!views.some((s) => sightOf(board, s, cell) > 0.5)) n++
  })
  if (holeOf(board, views[0]) < 0.65) n++
  const way = solve(board) ?? []
  const place = (cell: number, s: State) => `${cell}|${s.flipped}|${[...s.fallen].sort()}|${[...s.broken].sort()}`
  const been = new Set([place(board.start, START_STATE)])
  let at = board.start
  let s = START_STATE
  let turns = 0
  for (const a of way) {
    const next = act(board, at, a, s)
    if (next.outcome === 'won' && holeOf(board, s) < 0.65) n++
    if (typeof a !== 'number') turns++
    else {
      let now = s
      for (const step of next.steps) {
        if (step.kind === 'switch') now = { ...now, flipped: step.flipped }
        if (!('x' in step)) continue
        const cell = step.x + step.z * board.w
        if (step.y < 0 || heightAt(board, step.x, step.z, now) !== step.y) continue
        if (sightOf(board, now, cell) < 0.4) n++
      }
      if (next.end >= 0 && next.outcome !== 'won') {
        const here = place(next.end, next.state)
        if (been.has(here)) n++
        been.add(here)
      }
    }
    at = next.end
    s = next.state
  }
  n += Math.max(0, turns - Math.floor(m.fewest * 0.4))
  if (m.dead > m.resting * 0.6) n++
  if (loops(board)) n++
  return n
}

/** Whether a move from anywhere the level can reach sends the cube round for ever. */
function loops(board: Board) {
  const key = (cell: number, s: State) =>
    `${cell}|${s.view}|${s.flipped ? 1 : 0}|${[...s.fallen].sort()}|${[...s.broken].sort()}|${board.quake ? s.moves % (2 * board.quake) : board.lava ? Math.min(s.moves, 40) : 0}`
  const todo: [number, State][] = [[board.start, START_STATE]]
  const been = new Set([key(board.start, START_STATE)])
  while (todo.length) {
    const [cell, s] = todo.pop()!
    for (const a of ACTIONS) {
      const next = act(board, cell, a, s)
      if (next.isLooped) return true
      if (next.outcome !== 'stopped') continue
      const k = key(next.end, next.state)
      if (been.has(k)) continue
      been.add(k)
      todo.push([next.end, next.state])
    }
  }
  return false
}

/** How many columns a level has. */
const columnsOf = (level: Level) => level.rows.join('').replace(/\./g, '').length

/** The tiles of each kind, as a level writes them. */
const CHARS_OF: Partial<Record<Need, string>> = { arrow: '><v^', brake: 'o', spring: 'j', portal: 'ab', switch: 's', brittle: 'x' }

/** A level as `trim` writes it, to tell levels apart: none made twice. */
export function levelKey(level: Level) {
  const { rows, tiles = [] } = trim(level)
  return `${rows}|${tiles}`
}

/**
 * Whether a level asks what its plan brings in: its fewest moves come onto every tile it brings in, and a hazard
 * that moves (rising lava, earthquakes) matters: the way that would win were it still does not, or it makes more
 * dead ends than there would be.
 */
function needed(g: Maker, board: Board, level: Level & { tiles: string[] }, plan: Plan) {
  if (g.taken.has(levelKey(level))) return false
  const way = solve(board) ?? []
  const used = kindsUsed(board, way)
  if (!plan.need.every((k) => used.has(k)) || (plan.early && used.has('seen'))) return false
  // (No move on the way that only passes the time, back where it began: what it is for cannot be seen.)
  if (idles(board, way)) return false
  // (An easy level that does not bring in the view's ways is passed as quickly without them.)
  if (plan.easy && !plan.need.includes('seen') && used.has('seen')) return false
  // (A switch has gates; and the level that brings in a tile cannot be passed were those tiles plain columns.)
  if (plan.need.includes('switch') && !level.tiles.some((r) => /[gG]/.test(r))) return false
  for (const k of plan.first ?? []) {
    const chars = CHARS_OF[k]
    if (!chars) continue
    const plain = level.tiles.map((r) => [...r].map((c) => (chars.includes(c) ? '.' : c)).join(''))
    if (solve(readLevel({ ...level, tiles: plain }))) return false
  }
  // (On the easy levels, but the one that teaches the view's ways, no two tops look joined anywhere the cube can go.)
  if (plan.easy && !plan.need.includes('seen') && looksJoined(level)) return false
  // (At the start the cube's face is in sight, and on an easy level every tile it brings in.)
  if (!inSight(board, level, plan)) return false
  // (The level that brings a thing in cannot be passed without coming onto it.)
  if (plan.first && plan.first.some((k) => k !== 'quake' && winsWithout(board, k))) return false
  // (On an easy level the lava is seen to rise on the way, the way that would win were it still does not, and a
  // wrong move seldom leaves the cube stuck.)
  if (plan.easy && level.lava) {
    let at = board.start
    let s = START_STATE
    let rose = false
    for (const [n, a] of way.entries()) {
      const m = act(board, at, a, s)
      if (n < way.length - 1 && m.steps.some((step) => step.kind === 'rise')) rose = true
      at = m.end
      s = m.state
    }
    const naive = solve(readLevel({ ...level, lava: [level.lava[0], 0] }))
    return rose && !(naive && wins(board, naive)) && measure(board).dead <= 4
  }
  const still = { ...level, ...(level.lava ? { lava: [level.lava[0], 0] as [number, number] } : {}), quake: 0 }
  if (!(level.lava?.[1] || level.quake)) return true
  const calm = readLevel(still)
  const naive = solve(calm)
  if (!naive || !wins(board, naive)) return true
  // Or it shuts off more of the board than there would be: more dead ends.
  return measure(board).dead > measure(calm).dead + 2
}

/**
 * Whether, from the first view, nothing stands in front of the cube at the start, nor (on an easy level) of the top
 * of any tile the level brings in: no column, nor the black hole, a column's height above the exit.
 */
function inSight(board: Board, level: Level, plan: Plan) {
  const [ax, ay, az] = VIEWS[0]
  const [ex, ez] = level.exit
  const h = (x: number, z: number) => heightAt(board, x, z) + (x === ex && z === ez ? 1 : 0)
  const hidden = (x: number, y: number, z: number) => {
    for (let i = -VOID_DEPTH * 16; i < 0; i++) {
      const t = (i + 0.5) / 16
      const at = h(Math.round(x + t * ax), Math.round(z + t * az))
      if (at >= 0 && y + t * ay < at) return true
    }
    return false
  }
  const around = [[0, 0], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]
  const [sx, sz] = level.start
  const sy = heightAt(board, sx, sz)
  if ([0.2, 0.5, 0.8].some((y) => around.some(([dx, dz]) => hidden(sx + dx, sy + y, sz + dz)))) return false
  if (!plan.easy || !plan.first) return true
  const chars = plan.first.map((k) => CHARS_OF[k] ?? '').join('')
  for (const [z, row] of (level.tiles ?? []).entries())
    for (const [x, c] of [...row].entries())
      if (chars.includes(c) && hidden(x, heightAt(board, x, z) + 0.05, z)) return false
  return true
}

/** Whether a move on `way` from the start ends where it began, nothing smashed. */
function idles(board: Board, way: Action[]) {
  let at = board.start
  let s = START_STATE
  for (const a of way) {
    const m = act(board, at, a, s)
    if (typeof a === 'number' && m.end === at && !m.steps.some((step) => step.kind === 'smash')) return true
    at = m.end
    s = m.state
  }
  return false
}

/** Whether `way` from the start wins. */
function wins(board: Board, way: Action[]) {
  let at = board.start
  let s = START_STATE
  for (const a of way) {
    const m = act(board, at, a, s)
    if (m.outcome === 'won') return true
    if (m.outcome !== 'stopped') return false
    at = m.end
    s = m.state
  }
  return false
}

/** Scores a level as `best` does, or null if the plan does not allow it. */
function judge(g: Maker, level: Level & { tiles: string[] }, plan: Plan): Found | null {
  const [, hi] = plan.want
  let board
  try {
    board = readLevel(level)
  } catch {
    return null
  }
  const m = measure(board)
  if (m.fewest < 2 || m.fewest > hi) return null
  if (!needed(g, board, level, plan)) return null
  return { level, score: scoreOf(m, plan, level, board), ...m }
}

/** A board changed a little: a column a step up or down, gone or come back, a tile moved to another column, or the start or the exit. */
function mutate({ r: { next: rng, int, pick } }: Maker, { rows, tiles, start, exit, ...rest }: Found['level']): Found['level'] | null {
  const h = rows.map((r) => [...r])
  const t = tiles.map((r) => [...r])
  const d = h.length
  const w = h[0].length
  const x = int(0, w - 1)
  const z = int(0, d - 1)
  const keep = (x === start[0] && z === start[1]) || (x === exit[0] && z === exit[1])
  const r = rng()
  if (r > 0.9) {
    if (keep || h[z][x] === '.' || t[z][x] !== '.') return null
    return r > 0.95 ? { rows, tiles, start: [x, z], exit, ...rest } : { rows, tiles, start, exit: [x, z], ...rest }
  }
  if (r < 0.5 && !keep) {
    const v = h[z][x] === '.' ? -1 : Number(h[z][x])
    const nv = Math.max(-1, Math.min(4, v + (rng() < 0.5 ? -1 : 1)))
    h[z][x] = nv < 0 ? '.' : String(nv)
    if (nv < 0) t[z][x] = '.'
  } else {
    const from: [number, number][] = []
    t.forEach((row, tz) => row.forEach((c, tx) => c !== '.' && from.push([tx, tz])))
    if (!from.length || h[z][x] === '.' || keep || t[z][x] !== '.') return null
    const [fx, fz] = pick(from)
    t[z][x] = t[fz][fx]
    t[fz][fx] = '.'
  }
  return { rows: h.map((row) => row.join('')), tiles: t.map((row) => row.join('')), start, exit, ...rest }
}

/** A level without its empty rows and columns at the edges, its lowest column at height 0, and its tiles' rows left out if it has none. */
export function trim({ rows, tiles, start, exit, lava, ...rest }: Level): Level {
  const filled = (c: string) => c !== '.'
  const zs = rows.map((r, z) => ([...r].some(filled) ? z : -1)).filter((z) => z >= 0)
  const xs = [...rows[0]].map((_, x) => (rows.some((r) => filled(r[x])) ? x : -1)).filter((x) => x >= 0)
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const low = Math.min(...rows.join('').replaceAll('.', '').split('').map(Number))
  const cut = (r: string) => r.slice(x0, x1 + 1)
  const t = tiles?.slice(z0, z1 + 1).map(cut)
  return {
    rows: rows.slice(z0, z1 + 1).map((r) => [...cut(r)].map((c) => (filled(c) ? String(Number(c) - low) : c)).join('')),
    ...(t && t.some((r) => /[^.]/.test(r)) ? { tiles: t } : {}),
    start: [start[0] - x0, start[1] - z0],
    exit: [exit[0] - x0, exit[1] - z0],
    ...(lava ? { lava: [Math.max(0, lava[0] - low), lava[1]] as [number, number] } : {}),
    ...rest,
  }
}

/** How far the making of a level has come: the round (of `rounds` at most), then the board drawn or the change tried in it, and the best yet. */
export type Progress = { round: number; rounds: number; stage: 'draw' | 'tweak'; done: number; of: number; fewest: number | null }

export type MakeOptions = {
  /** Its numbers' seed. */
  seed: number
  /** Whether the view makes ways. */
  seen?: boolean
  /** The levels already made, by levelKey(): none made twice. */
  taken?: Set<string>
  /** Whether a board may have an arrow or a brake more than its plan brings in, one time in two. */
  isMixed?: boolean
  /** How many rounds a long level is worked on at most (60). */
  rounds?: number
  /** Told how it goes, as it goes. */
  log?: (line: string) => void
  /** Told how far it has come, after each board drawn and each change tried. */
  onProgress?: (p: Progress) => void
}

/**
 * A level made by its plan, from its seed: boards drawn and the best kept, then worked on by small changes kept while
 * it gets no easier (nor harder to read). A long level is worked on from several beginnings, until one reads.
 * Throws if none is found (or, for a long level, none that reads).
 */
export function makeLevel(plan: Plan, { seed, seen = false, taken = new Set(), isMixed = false, rounds = 60, log, onProgress }: MakeOptions): Made {
  if (plan.level) return { ...plan.level, fewest: measure(readLevel(plan.level)).fewest }
  const g: Maker = { r: mulberry32(seed), seen, taken }
  const { next: rng, int, pick } = g.r
  let found: Found | null = null
  const isDone = () => found && found.fewest >= plan.want[1] && !(plan.isLong && faults(readLevel(found.level), found))
  const most = plan.isLong ? rounds : 1
  for (let round = 0; round < most && !isDone(); round++) {
    let here: Found | null = null
    const boardsMost = plan.isLong ? 1500 : 6000
    for (let boards = 0; boards < boardsMost && !(here && here.fewest >= plan.want[0] && boards >= 300) && !(plan.isLong && here && boards >= 150); boards++) {
      const size = plan.size
      const board = draw(g, size + int(0, 1), size + int(-1, 0), plan.tiers, [...new Set([...plan.need, ...(isMixed && rng() < 0.5 ? [pick(['arrow', 'brake'] as const)] : [])])], plan.shape)
      const b = best(g, board, plan, plan.isLong ? 20 : 60)
      if (b && (!here || b.score > here.score)) here = b
      onProgress?.({ round, rounds: most, stage: 'draw', done: boards + 1, of: plan.isLong ? 150 : 300, fewest: here?.fewest ?? null })
    }
    // Then worked on: small changes kept while the level gets no easier (nor harder to read).
    for (let k = 0; here && k < 2500 && !(here.fewest >= plan.want[1] && !(plan.isLong && faults(readLevel(here.level), here))); k++) {
      const next = mutate(g, here.level)
      const j = next && judge(g, next, plan)
      if (j && j.score >= here.score) here = j
      onProgress?.({ round, rounds: most, stage: 'tweak', done: k + 1, of: 2500, fewest: here.fewest })
    }
    if (here && (!found || here.score > found.score)) found = here
    if (plan.isLong) log?.(`round ${round + 1}: ${here?.fewest} moves, ${here && faults(readLevel(here.level), here)} faults`)
  }
  // (Short of the most wanted, the best found will do, so long as it reads and is not short of the least.)
  const f = found as Found | null
  if (plan.isLong && (!f || f.fewest < plan.want[0] || faults(readLevel(f.level), f))) throw new Error('none that reads')
  if (!f) throw new Error(`no board found: ${JSON.stringify(plan)}`)
  log?.(`${plan.need.join('+') || 'plain'} · ${f.fewest} moves, ${f.resting} places, ${f.dead} dead ends`)
  return { ...trim(f.level), ...(plan.timed ? { seconds: plan.seconds ?? secondsFor(f.fewest) } : {}), fewest: f.fewest }
}
