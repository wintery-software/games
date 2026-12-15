// Makes andcube's levels (src/puzzles/andcube/levels.json): boards drawn at random, from a seed, each
// solved by search (src/puzzles/andcube/game.ts), the start and the exit put where the way between
// them is longest; then a run of them taken, from the fewest moves to the most. The first levels are
// written by hand, here, to show the rules one at a time.
//
//   node scripts/andcube-levels.mjs [--seed 1] [--count 30]

import { writeFileSync } from 'node:fs'

import { measure, readLevel, solve } from '../src/puzzles/andcube/game.ts'

const flag = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : fallback
}
const COUNT = Number(flag('count', '30'))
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

/** The first levels: one move; a stop; a drop; a drop as a stop. */
const FIRST = [
  { rows: ['00000'], start: [0, 0], exit: [4, 0] },
  { rows: ['1111', '0001', '..0.'], start: [0, 1], exit: [2, 2] },
  { rows: ['1110', '...0'], start: [0, 0], exit: [3, 1] },
  { rows: ['2221', '...1', '1111', '0000'], start: [0, 0], exit: [0, 3] },
]

/**
 * A board drawn at random: a floor at height 0, `tiers - 1` raised platforms on it, each a step up from what it
 * stands on, and walls: single columns a step above the floor round them. Gaps cut into it.
 */
function draw(w, d, tiers, walls, gaps) {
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
  const floor = h.map((row) => [...row])
  for (let z = 0; z < d; z++)
    for (let x = 0; x < w; x++) {
      if (floor[z][x] < 0) continue
      const r = rng()
      if (r < gaps) h[z][x] = -1
      else if (r < gaps + walls) h[z][x] = floor[z][x] + 1
    }
  return h.map((row) => row.map((v) => (v < 0 ? '.' : String(v))).join(''))
}

/** The hardest start and exit on a board, by the fewest moves between them, then its dead ends. */
function best(rows) {
  const cells = []
  rows.forEach((row, z) => [...row].forEach((c, x) => c !== '.' && cells.push([x, z])))
  let top = null
  for (const start of cells)
    for (const exit of cells) {
      if (start === exit) continue
      const level = { rows, start, exit }
      const board = readLevel(level)
      const way = solve(board)
      if (!way || way.length < 2) continue
      // The exit never a wall standing over its neighbours: a pit at the top of a pillar reads badly.
      const [ex, ez] = exit
      const hx = Number(rows[ez][ex])
      const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => rows[ez + dz]?.[ex + dx]).filter((c) => c && c !== '.').map(Number)
      if (around.length && around.every((v) => v < hx)) continue
      const m = measure(board)
      const score = m.fewest * 10 + Math.min(m.dead, 6) + m.resting / 10
      if (!top || score > top.score) top = { level, score, ...m }
    }
  return top
}

/** A level without its empty rows and columns at the edges, its lowest column at height 0. */
function trim({ rows, start, exit }) {
  const filled = (c) => c !== '.'
  const zs = rows.map((r, z) => ([...r].some(filled) ? z : -1)).filter((z) => z >= 0)
  const xs = [...rows[0]].map((_, x) => (rows.some((r) => filled(r[x])) ? x : -1)).filter((x) => x >= 0)
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const low = Math.min(...rows.join('').replaceAll('.', '').split('').map(Number))
  return {
    rows: rows.slice(z0, z1 + 1).map((r) => [...r.slice(x0, x1 + 1)].map((c) => (filled(c) ? String(Number(c) - low) : c)).join('')),
    start: [start[0] - x0, start[1] - z0],
    exit: [exit[0] - x0, exit[1] - z0],
  }
}

/** How the boards grow, level by level (0: the first drawn, 1: the last). */
function shape(t) {
  const n = 5 + Math.round(t * 2)
  return { w: n + int(0, 1), d: n + int(-1, 1), tiers: t < 0.2 ? 1 : t < 0.6 ? 2 : 3, walls: 0.1 + rng() * 0.06, gaps: 0.03 + rng() * 0.04 }
}

const drawn = COUNT - FIRST.length
const levels = [...FIRST.map((level) => ({ level, ...measure(readLevel(level)) }))]
for (let i = 0; i < drawn; i++) {
  const t = i / Math.max(1, drawn - 1)
  // The fewest moves wanted: from 3 to 14, rising.
  const want = Math.round(3 + t * 11)
  let pick = null
  for (let tries = 0; tries < 400 && !(pick && pick.fewest >= want); tries++) {
    const s = shape(t)
    const found = best(draw(s.w, s.d, s.tiers, s.walls, s.gaps))
    if (!found) continue
    if (found.fewest > want + 2) continue
    if (!pick || found.score > pick.score) pick = found
  }
  levels.push(pick)
  console.log(`${levels.length}: ${pick.fewest} moves, ${pick.resting} rests, ${pick.dead} dead ends`)
}
const ordered = [...levels.slice(0, FIRST.length), ...levels.slice(FIRST.length).sort((a, b) => a.fewest - b.fewest || a.resting - b.resting)]
const out = ordered.map(({ level, fewest }) => ({ ...trim(level), fewest }))
writeFileSync(new URL('../src/puzzles/andcube/levels.json', import.meta.url), JSON.stringify(out, null, 1).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]') + '\n')
