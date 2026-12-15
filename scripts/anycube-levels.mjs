// Makes anycube's levels (src/puzzles/anycube/levels.json): boards drawn at random, from a seed, with the tiles each
// level brings in, each solved by search (src/puzzles/anycube/game.ts). Of the starts and exits tried on a board,
// the one taken is the hardest whose fewest moves come onto every tile the level brings in: by the fewest moves,
// then by the dead ends (places the exit cannot be reached from). The first levels are written by hand, here.
//
//   node scripts/anycube-levels.mjs [--seed 1]

import { writeFileSync } from 'node:fs'

import { START_STATE, act, kindsUsed, measure, readLevel, solve } from '../src/puzzles/anycube/game.ts'

const flag = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : fallback
}
let seed = Number(flag('seed', '1'))

/** The same numbers from the same seed (mulberry32). */
function rng() {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1))
const pick = (a) => a[Math.floor(rng() * a.length)]

/** The first levels, by hand: one move; a stop; a drop. */
const FIRST = [
  { rows: ['00000'], start: [0, 0], exit: [4, 0] },
  { rows: ['1111', '0001', '..0.'], start: [0, 1], exit: [2, 2] },
  { rows: ['1110', '...0'], start: [0, 0], exit: [3, 1] },
]

/**
 * The drawn levels, five to a chapter (the first chapter's first three by hand): the tiles each brings in (all of
 * them on its way; 'seen': a way only the view makes), the board's size, how many raised platforms, the fewest
 * moves wanted, and its hazards: lava (its height, and every how many moves it rises a step), earthquakes (every
 * how many moves), a time limit. A tile or a hazard first comes in on a small board.
 */
const PLAN = [
  // 石阶: each level from the fourth brings in one thing, so that all of them are in by the fifteenth.
  { need: ['arrow'], size: 5, tiers: 2, want: [4, 6] },
  { need: ['cracked'], size: 5, tiers: 1, want: [4, 6] },
  // 裂谷
  { need: ['brake'], size: 5, tiers: 2, want: [4, 6] },
  { need: ['spring'], size: 5, tiers: 2, want: [4, 6] },
  { need: ['brittle'], size: 5, tiers: 2, want: [4, 6] },
  { need: ['seen'], size: 5, tiers: 3, want: [3, 6] },
  { need: ['cracked', 'spring', 'brake'], size: 6, tiers: 2, want: [7, 10] },
  // 熔岩
  { need: [], size: 5, tiers: 3, want: [4, 6], lava: [1, 0] },
  { need: ['switch'], size: 6, tiers: 3, want: [5, 8], lava: [0, 4] },
  { need: ['portal'], size: 5, tiers: 2, want: [5, 7], lava: [1, 0] },
  { need: ['quake'], size: 5, tiers: 1, want: [4, 6], quake: 2 },
  { need: ['arrow', 'spring'], size: 6, tiers: 3, want: [6, 9], lava: [0, 4], timed: true },
  // 地震
  { need: ['quake', 'portal'], size: 6, tiers: 2, want: [8, 11], quake: 2 },
  { need: ['quake', 'cracked'], size: 6, tiers: 2, want: [9, 12], quake: 3 },
  { need: ['quake', 'switch'], size: 7, tiers: 2, want: [10, 13], quake: 2 },
  { need: ['seen', 'brittle'], size: 6, tiers: 3, want: [8, 11] },
  { need: ['switch', 'brake'], size: 6, tiers: 3, want: [9, 12], lava: [0, 4] },
  // 错觉
  { need: ['seen'], size: 6, tiers: 3, want: [8, 11] },
  { need: ['seen', 'arrow'], size: 6, tiers: 3, want: [9, 12] },
  { need: ['seen', 'spring'], size: 7, tiers: 3, want: [10, 13] },
  { need: ['seen', 'portal'], size: 7, tiers: 3, want: [11, 14] },
  { need: ['seen', 'switch'], size: 7, tiers: 3, want: [11, 14] },
  // 视界: against the clock.
  { need: ['brittle', 'brake', 'arrow'], size: 7, tiers: 2, want: [12, 15], timed: true },
  { need: ['switch', 'spring'], size: 7, tiers: 3, want: [13, 16], timed: true },
  { need: ['quake', 'portal', 'arrow'], size: 7, tiers: 2, want: [14, 17], quake: 3, timed: true },
  { need: ['seen', 'cracked', 'spring'], size: 7, tiers: 3, want: [15, 18], timed: true },
  { need: ['switch', 'portal', 'brake', 'seen'], size: 8, tiers: 3, want: [16, 20], timed: true },
]

// Before the view's ways come in, no level's fewest moves take one.
const SEEN_FROM = PLAN.findIndex((p) => p.need.includes('seen'))
PLAN.forEach((p, i) => (p.early = i < SEEN_FROM))

/** How many levels a chapter has. */
const CHAPTER = 5
/** The levels that bring in something new, each in its turn: not reordered. */
const INTRODUCED = 15

/** The seconds a timed level gives: some to think, and some for each move. */
const secondsFor = (fewest) => Math.ceil((15 + fewest * 4) / 5) * 5

/** How many of each tile a board with it gets. */
const COUNTS = { arrow: [2, 4], brake: [1, 3], spring: [1, 3], portal: [1, 1], cracked: [2, 5], switch: [1, 2], quake: [3, 6], brittle: [2, 4] }

/**
 * A board drawn at random: a floor at height 0, `tiers - 1` raised platforms on it, each a step up from what it
 * stands on, walls a step above the floor round them, gaps; then the tiles on it.
 */
function draw(w, d, tiers, kinds) {
  const h = Array.from({ length: d }, () => Array(w).fill(-1))
  const rect = (minW, minD, maxW, maxD, raise) => {
    const rw = int(minW, maxW)
    const rd = int(minD, maxD)
    const x0 = int(0, w - rw)
    const z0 = int(0, d - rd)
    for (let z = z0; z < z0 + rd; z++) for (let x = x0; x < x0 + rw; x++) h[z][x] = raise ? (h[z][x] < 0 ? 0 : h[z][x] + 1) : Math.max(h[z][x], 0)
  }
  rect(Math.ceil(w * 0.6), Math.ceil(d * 0.6), w, d, false)
  rect(2, 2, Math.ceil(w / 2), Math.ceil(d / 2), false)
  for (let t = 1; t < tiers; t++) rect(2, 2, Math.ceil(w * 0.6), Math.ceil(d * 0.6), true)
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
  const t = Array.from({ length: d }, () => Array(w).fill('.'))
  const free = () => {
    for (let tries = 0; tries < 50; tries++) {
      const x = int(0, w - 1)
      const z = int(0, d - 1)
      if (h[z][x] >= 0 && t[z][x] === '.') return [x, z]
    }
    return null
  }
  const put = (c) => {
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
      }
      else if (k === 'quake') put(rng() < 0.5 ? 'q' : 'Q')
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

/** The hardest start and exit tried on a board that the level's plan allows: plain columns both, its tiles all on the way. */
function best({ rows, tiles }, plan, tries) {
  const { need, want: [lo, hi] } = plan
  const plain = []
  rows.forEach((row, z) => [...row].forEach((c, x) => c !== '.' && tiles[z][x] === '.' && plain.push([x, z])))
  if (plain.length < 2) return null
  let top = null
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
    const level = { rows, tiles, start, exit, ...hazards(plan), ...(plan.early ? {} : { seen: true }) }
    let board
    try {
      board = readLevel(level)
    } catch {
      return null
    }
    const m = measure(board)
    if (m.fewest < 2 || m.fewest > hi) continue
    if (!needed(board, level, plan)) continue
    // Under the fewest moves wanted, much less liked than any within them.
    const score = m.fewest * 10 + Math.min(m.dead, 12) + m.resting / 20 - (m.fewest < lo ? 1000 : 0)
    if (!top || score > top.score) top = { level, score, ...m }
  }
  return top
}

/** A plan's hazards, as a level has them. */
const hazards = (plan) => ({ ...(plan.lava ? { lava: plan.lava } : {}), ...(plan.quake ? { quake: plan.quake } : {}) })

/**
 * Whether a level asks what its plan brings in: its fewest moves come onto every tile it brings in, and a hazard
 * that moves (rising lava, earthquakes) matters: the way that would win were it still does not, or it makes more
 * dead ends than there would be.
 */
function needed(board, level, plan) {
  const way = solve(board)
  const used = kindsUsed(board, way)
  if (!plan.need.every((k) => used.has(k)) || (plan.early && used.has('seen'))) return false
  const still = { ...level, ...(level.lava ? { lava: [level.lava[0], 0] } : {}), quake: 0 }
  if (!(level.lava?.[1] || level.quake)) return true
  const calm = readLevel(still)
  const naive = solve(calm)
  if (!naive || !wins(board, naive)) return true
  // Or it shuts off more of the board than there would be: more dead ends.
  return measure(board).dead > measure(calm).dead + 2
}

/** Whether `way` from the start wins. */
function wins(board, way) {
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
function judge(level, plan) {
  const { want: [lo, hi] } = plan
  let board
  try {
    board = readLevel(level)
  } catch {
    return null
  }
  const m = measure(board)
  if (m.fewest < 2 || m.fewest > hi) return null
  if (!needed(board, level, plan)) return null
  return { level, score: m.fewest * 10 + Math.min(m.dead, 12) + m.resting / 20 - (m.fewest < lo ? 1000 : 0), ...m }
}

/** A board changed a little: a column a step up or down, gone or come back, or a tile moved to another column. */
function mutate({ rows, tiles, start, exit, ...rest }) {
  const h = rows.map((r) => [...r])
  const t = tiles.map((r) => [...r])
  const d = h.length
  const w = h[0].length
  const x = int(0, w - 1)
  const z = int(0, d - 1)
  const keep = (x === start[0] && z === start[1]) || (x === exit[0] && z === exit[1])
  const r = rng()
  if (r < 0.5 && !keep) {
    const v = h[z][x] === '.' ? -1 : Number(h[z][x])
    const nv = Math.max(-1, Math.min(4, v + (rng() < 0.5 ? -1 : 1)))
    h[z][x] = nv < 0 ? '.' : String(nv)
    if (nv < 0) t[z][x] = '.'
  } else {
    const from = []
    t.forEach((row, tz) => row.forEach((c, tx) => c !== '.' && from.push([tx, tz])))
    if (!from.length || h[z][x] === '.' || keep || t[z][x] !== '.') return null
    const [fx, fz] = pick(from)
    t[z][x] = t[fz][fx]
    t[fz][fx] = '.'
  }
  return { rows: h.map((row) => row.join('')), tiles: t.map((row) => row.join('')), start, exit, ...rest }
}

/** A level without its empty rows and columns at the edges, its lowest column at height 0, and its tiles' rows left out if it has none. */
function trim({ rows, tiles, start, exit, lava, ...rest }) {
  const filled = (c) => c !== '.'
  const zs = rows.map((r, z) => ([...r].some(filled) ? z : -1)).filter((z) => z >= 0)
  const xs = [...rows[0]].map((_, x) => (rows.some((r) => filled(r[x])) ? x : -1)).filter((x) => x >= 0)
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const low = Math.min(...rows.join('').replaceAll('.', '').split('').map(Number))
  const cut = (r) => r.slice(x0, x1 + 1)
  const t = tiles?.slice(z0, z1 + 1).map(cut)
  return {
    rows: rows.slice(z0, z1 + 1).map((r) => [...cut(r)].map((c) => (filled(c) ? String(Number(c) - low) : c)).join('')),
    ...(t && t.some((r) => /[^.]/.test(r)) ? { tiles: t } : {}),
    start: [start[0] - x0, start[1] - z0],
    exit: [exit[0] - x0, exit[1] - z0],
    ...(lava ? { lava: [Math.max(0, lava[0] - low), lava[1]] } : {}),
    ...rest,
  }
}

const out = FIRST.map((level) => ({ ...level, fewest: measure(readLevel(level)).fewest }))
for (const [i, plan] of PLAN.entries()) {
  const from = Date.now()
  let found = null
  for (let boards = 0; boards < 6000 && !(found && found.fewest >= plan.want[0] && boards >= 300); boards++) {
    const n = plan.size
    const board = draw(n + int(0, 1), n + int(-1, 0), plan.tiers, [...new Set([...plan.need, ...(i > 16 && rng() < 0.5 ? [pick(['arrow', 'brake'])] : [])])])
    const b = best(board, plan, 60)
    if (b && (!found || b.score > found.score)) found = b
  }
  // Then worked on: small changes kept while the level gets no easier.
  for (let k = 0; found && k < 2500 && found.fewest < plan.want[1]; k++) {
    const next = mutate(found.level)
    const j = next && judge(next, plan)
    if (j && j.score >= found.score) found = j
  }
  if (!found) throw new Error(`No board found for level ${out.length + 1}: ${JSON.stringify(plan)}`)
  out.push({ ...trim(found.level), ...(plan.timed ? { seconds: secondsFor(found.fewest) } : {}), fewest: found.fewest })
  console.log(`${out.length}: ${plan.need.join('+') || 'plain'} · ${found.fewest} moves, ${found.resting} places, ${found.dead} dead ends · ${((Date.now() - from) / 1000).toFixed(1)} s`)
}
// Each chapter from the fewest moves to the most, once everything is in (the first three in the order things come in).
for (let c = INTRODUCED; c < out.length; c += CHAPTER) out.splice(c, CHAPTER, ...out.slice(c, c + CHAPTER).sort((a, b) => a.fewest - b.fewest))
writeFileSync(new URL('../src/puzzles/anycube/levels.json', import.meta.url), JSON.stringify(out, null, 1).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]') + '\n')
