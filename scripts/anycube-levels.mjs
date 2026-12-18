// Makes anycube's levels (src/puzzles/anycube/levels.json) and Anycube Mirage's (mirage.json): boards drawn at random, from a seed, with the tiles each
// level brings in, each solved by search (src/puzzles/anycube/game.ts). Of the starts and exits tried on a board,
// the one taken is the hardest whose fewest moves come onto every tile the level brings in: by the fewest moves,
// then by the dead ends (places the exit cannot be reached from). The first levels are written by hand, here.
//
// From the fifteenth on, a level must also read (see `faults`): what its way needs in sight, and no move on it that
// only passes the time.
//
//   node scripts/anycube-levels.mjs [--set anycube|mirage] [--seed 1] [--jobs 4] [--keep: keep the levels made before that still play as they say]
//   node scripts/anycube-levels.mjs --only 16,20 [--seed 1]: make only these again, every other kept as it is
//   (--partial: write what was made even if some level could not be)

import { readFileSync, writeFileSync } from 'node:fs'

import { START_STATE, VIEWS, VOID_DEPTH, act, heightAt, kindsUsed, measure, readLevel, solve } from '../src/puzzles/anycube/game.ts'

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

/**
 * The first levels, by hand, each one of the basics: sliding on until stopped by a higher column; landing on a lower
 * one (and the edge); turning the view, the exit hidden behind a tall column from the first corner.
 */
const FIRST = [
  { rows: ['0001', '..0.'], start: [0, 0], exit: [2, 1] },
  { rows: ['1110', '...0'], start: [0, 0], exit: [3, 1] },
  { rows: ['110', '040', '..0'], start: [1, 0], exit: [2, 2] },
]

/**
 * anycube's levels after the first three: the tiles each brings in (all of them on its way), the board's size, how
 * many raised platforms, the fewest moves wanted, and its hazards: lava (its height, and every how many moves it
 * rises a step), earthquakes (every how many moves), a time limit. Up to the thirteenth, each level brings in one
 * thing on a small board that cannot be passed without it; the two after mix them; from the sixteenth they get
 * harder, five at a time, each of the five worlds (twenty levels) a little easier at its start than the last ended,
 * and with its own hazard: 岩浆 rising lava, 地震 earthquakes, 视界 the clock. No way the view makes, anywhere.
 */
const ANYCUBE = [
  { need: ['arrow'], size: 4, tiers: 2, want: [2, 4] },
  { need: ['cracked'], size: 4, tiers: 2, want: [2, 4] },
  { need: ['brake'], size: 4, tiers: 2, want: [2, 4] },
  { need: ['spring'], size: 4, tiers: 2, want: [2, 4] },
  { need: ['brittle'], size: 4, tiers: 2, want: [2, 4] },
  // (By hand: the lava rises at the first move, over the floor the wrong first move lands on.)
  { need: [], level: { rows: ['112', '01.'], start: [0, 0], exit: [1, 1], lava: [0, 1] } },
  { need: ['switch'], size: 5, tiers: 2, want: [2, 4] },
  { need: ['portal'], size: 5, tiers: 2, want: [2, 4] },
  { need: ['quake'], size: 5, tiers: 1, want: [2, 4], quake: 2 },
  { need: [], size: 4, tiers: 2, want: [3, 5], timed: true, seconds: 10 },
  { need: ['arrow', 'spring', 'brake'], size: 5, tiers: 2, want: [4, 5] },
  { need: ['switch', 'portal'], size: 5, tiers: 2, want: [4, 5] },
  ...groups([
    // 石阶
    [7, {}, [['cracked', 'brake'], ['arrow', 'cracked'], ['spring', 'brittle'], ['arrow', 'brake'], ['brittle', 'cracked']]],
    // 裂谷
    [8, {}, [['portal', 'arrow'], ['switch', 'spring'], ['portal', 'brake'], ['switch', 'cracked'], ['arrow', 'brittle']]],
    [9, {}, [['switch', 'portal'], ['spring', 'cracked', 'brake'], ['portal', 'brittle'], ['arrow', 'switch'], ['spring', 'portal']]],
    [11, {}, [['switch', 'brake', 'arrow'], ['portal', 'cracked'], ['brittle', 'spring', 'arrow'], ['switch', 'brittle'], ['portal', 'arrow', 'brake']]],
    [12, {}, [['switch', 'portal', 'spring'], ['cracked', 'arrow', 'brittle'], { need: ['switch', 'cracked', 'brake'], want: [9, 12] }, ['portal', 'spring', 'brittle'], ['switch', 'portal', 'arrow']]],
    // 岩浆
    [9, { rising: true }, [['brake'], ['arrow'], ['spring'], ['cracked'], ['arrow', 'brake']]],
    [10, { rising: true }, [['switch'], ['portal'], ['brittle'], ['arrow', 'brake'], ['spring', 'cracked']]],
    [12, { rising: true }, [{ need: ['switch', 'brake'], want: [8, 12] }, ['portal', 'arrow'], ['brittle', 'spring'], { need: ['cracked', 'switch'], want: [8, 12] }, ['portal', 'brake']]],
    [13, { rising: true }, [{ need: ['switch', 'arrow'], want: [8, 13] }, ['portal', 'spring'], { need: ['brittle', 'brake', 'arrow'], want: [8, 13] }, { need: ['switch', 'portal'], want: [8, 13] }, { need: ['cracked', 'spring', 'arrow'], want: [8, 13] }]],
    // 地震
    [11, { quake: 2 }, [['brake'], ['arrow'], ['cracked'], ['spring'], ['arrow', 'brake']]],
    [12, { quake: 2 }, [['portal'], ['switch'], ['brittle'], ['arrow', 'brake'], ['cracked', 'spring']]],
    [14, { quake: 3 }, [['portal', 'arrow'], { need: ['switch', 'brake'], want: [10, 14] }, ['brittle', 'arrow'], ['spring', 'portal'], { need: ['cracked', 'brake'], want: [10, 14] }]],
    [15, { quake: 3 }, [['switch', 'portal'], ['arrow', 'spring', 'brake'], ['portal', 'cracked'], ['switch', 'brittle'], ['portal', 'arrow', 'brake']]],
    // 视界: against the clock.
    [13, { timed: true }, [['arrow', 'brake'], ['portal', 'spring'], ['switch', 'cracked'], { rising: true, need: ['arrow', 'spring'], want: [10, 13] }, { quake: 3, need: ['brake'] }]],
    [14, { timed: true }, [['switch', 'portal'], ['brittle', 'spring', 'arrow'], { rising: true, need: ['switch', 'spring'], want: [10, 14] }, { quake: 3, need: ['portal'] }, ['cracked', 'arrow', 'brake']]],
    [16, { timed: true }, [['switch', 'portal', 'brake'], { rising: true, need: ['portal', 'arrow'], want: [11, 16] }, { quake: 3, need: ['spring', 'arrow'] }, { need: ['brittle', 'cracked', 'switch'], want: [12, 16] }, ['portal', 'spring', 'arrow']]],
    [18, { timed: true }, [['switch', 'portal', 'arrow'], { quake: 3, need: ['switch', 'brake'], want: [13, 18] }, { rising: true, need: ['spring', 'brake'], want: [13, 18] }, { need: ['portal', 'brittle', 'arrow', 'brake'], want: [13, 18] }, ['switch', 'portal', 'spring', 'arrow']]],
  ]),
]

/**
 * Five levels at a time, as [the most fewest moves wanted, the hazards they all have, what each needs (or its own
 * hazards with it)]: each wanting from two fewer to that many, its board the larger and higher the more. Rising lava
 * (`rising`) rises over the floor once most of the moves wanted are made, on a board a step higher. A level the search
 * finds none so long for has its own `want`, the fewest it will take.
 */
function groups(list) {
  return list.flatMap(([most, all, needs]) =>
    needs.map((n) => {
      const { rising, ...own } = { ...all, ...(Array.isArray(n) ? { need: n } : n) }
      const tiers = own.quake ? 2 : most >= 10 ? 3 : 2
      return { size: most <= 8 ? 5 : most <= 12 ? 6 : most <= 16 ? 7 : 8, tiers: rising ? tiers + 1 : tiers, want: [most - 2, most], ...own, ...(rising ? { lava: [0, Math.ceil(most * 0.6)] } : {}) }
    }),
  )
}

/**
 * Anycube Mirage's levels: the ways the view makes. The first brings them in on a small board; the others are long,
 * with the tiles and hazards of anycube.
 */
const MIRAGE = [
  { need: ['seen'], size: 4, tiers: 3, want: [2, 4] },
  { need: ['arrow', 'spring', 'brake'], size: 5, tiers: 2, want: [5, 5] },
  { need: ['quake', 'portal'], size: 5, tiers: 2, want: [7, 7], quake: 2 },
  { need: ['quake', 'cracked'], size: 6, tiers: 2, want: [9, 9], quake: 3 },
  { need: ['seen', 'brittle'], size: 6, tiers: 3, want: [10, 11] },
  { need: ['quake', 'switch'], size: 7, tiers: 2, want: [11, 12], quake: 2 },
  { need: ['switch', 'brake'], size: 6, tiers: 3, want: [12, 12], lava: [0, 4] },
  { need: ['seen'], size: 6, tiers: 3, want: [11, 12] },
  { need: ['seen', 'arrow'], size: 6, tiers: 3, want: [12, 12] },
  { need: ['seen', 'spring'], size: 7, tiers: 3, want: [13, 13] },
  { need: ['seen', 'portal'], size: 7, tiers: 3, want: [13, 13] },
  { need: ['seen', 'switch'], size: 7, tiers: 3, want: [14, 14] },
  { need: ['brittle', 'brake', 'arrow'], size: 7, tiers: 2, want: [14, 14], timed: true },
  { need: ['switch', 'spring'], size: 7, tiers: 3, want: [15, 15], timed: true },
  { need: ['quake', 'portal', 'arrow'], size: 7, tiers: 2, want: [15, 16], quake: 3, timed: true },
  { need: ['seen', 'cracked', 'spring'], size: 7, tiers: 3, want: [16, 16], timed: true },
  { need: ['switch', 'portal', 'brake', 'seen'], size: 8, tiers: 3, want: [17, 18], timed: true },
]

/**
 * The two sets of levels: the file each is kept in, the levels written by hand before the drawn ones, the drawn ones'
 * plans, whether the view makes ways, how many of the first levels bring things in (kept easy, and in their order),
 * and from which on each five go from the fewest moves to the most.
 */
const SETS = {
  anycube: { file: 'levels.json', first: FIRST, plan: ANYCUBE, seen: false, easy: 13, sortFrom: 15 },
  mirage: { file: 'mirage.json', first: [], plan: MIRAGE, seen: true, easy: 1, sortFrom: 2 },
}
const SET = SETS[flag('set', 'anycube')]
const PLAN = SET.plan

// Where the view makes no ways, no level's fewest moves take one.
PLAN.forEach((p) => (p.early = !SET.seen))
// The levels that bring things in: kept easy.
PLAN.forEach((p, i) => (p.easy = i + SET.first.length < SET.easy))
// The levels after them are long: what their way needs must be in sight (see `faults`).
PLAN.forEach((p) => (p.isLong = !p.easy))
// What each level brings in for the first time: those it must not be passed as quickly without.
PLAN.forEach((p, i) => {
  const before = new Set(PLAN.slice(0, i).flatMap((q) => q.need))
  const fresh = p.need.filter((k) => !before.has(k))
  if (fresh.length) p.first = fresh
})

/** How many levels go from the fewest moves to the most. */
const CHAPTER = 5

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
    const level = { rows, tiles, start, exit, ...hazards(plan), ...(SET.seen ? { seen: true } : {}) }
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
    const score = scoreOf(m, plan, level, board)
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
/**
 * Whether the level can be won without ever coming onto `kind` (a tile's kind, or 'seen'): every place and view it
 * can reach by moves that do not, up to `depth` moves.
 */
function winsWithout(board, kind, depth = 40) {
  const key = (cell, s) => `${cell}|${s.view}|${s.flipped ? 1 : 0}|${[...s.fallen].sort()}|${[...s.broken].sort()}|${s.moves}`
  let ring = [[board.start, START_STATE]]
  const been = new Set([key(board.start, START_STATE)])
  for (let d = 0; d < depth && ring.length; d++) {
    const next = []
    for (const [cell, s] of ring) {
      for (const a of [0, 1, 2, 3, 'left', 'right']) {
        const m = act(board, cell, a, s)
        if (m.touched.has(kind)) continue
        if (m.outcome === 'won') return true
        if (m.outcome !== 'stopped') continue
        const k = key(m.end, m.state)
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
function looksJoined(level) {
  const board = readLevel({ ...level, seen: true })
  const key = (cell, s) => `${cell}|${s.view}|${s.flipped ? 1 : 0}|${[...s.fallen].sort()}|${[...s.broken].sort()}|${s.moves}`
  const todo = [[board.start, START_STATE]]
  const been = new Set([key(board.start, START_STATE)])
  while (todo.length) {
    const [cell, s] = todo.pop()
    for (const a of [0, 1, 2, 3, 'left', 'right']) {
      const m = act(board, cell, a, s)
      if (m.touched.has('seen')) return true
      if (m.outcome !== 'stopped' || s.moves > 40) continue
      const k = key(m.end, m.state)
      if (been.has(k) || been.size > 300000) continue
      been.add(k)
      todo.push([m.end, m.state])
    }
  }
  return false
}

/**
 * How much a level is liked: the harder the better, by its fewest moves and its dead ends; but a level that brings
 * something in, the easier to get used to it the better: few columns, few places to be stuck in.
 */
function scoreOf(m, plan, level, board) {
  const [lo] = plan.want
  const short = m.fewest < lo ? 1000 : 0
  if (plan.easy) return -m.dead * 4 - columnsOf(level) - m.resting / 10 - short
  return m.fewest * 10 + Math.min(m.dead, 12) + Math.min(m.resting, 400) / 20 - short - faults(board, m) * 100
}

/** How much of the top of column `cell` is in sight (0–1), no column in front of it, nor the black hole, a column's height above the exit, nor the cube if it is on `cube`. */
function sightOf(board, s, cell, cube = -1) {
  const [ax, ay, az] = VIEWS[s.view]
  const [cx, cz] = [cell % board.w, Math.floor(cell / board.w)]
  const y = heightAt(board, cx, cz, s)
  if (y < 0) return 0
  const on = (x, z) => (x >= 0 && x < board.w ? x + z * board.w : -1)
  const h = (x, z) => heightAt(board, x, z, s) + (on(x, z) !== cell && on(x, z) >= 0 && (on(x, z) === board.exit || on(x, z) === cube) ? 1 : 0)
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
function holeOf(board, s) {
  const [ax, , az] = VIEWS[s.view]
  const [ex, ez] = [board.exit % board.w, Math.floor(board.exit / board.w)]
  const y = heightAt(board, ex, ez, s)
  const points = []
  for (const u of [-0.3, 0, 0.3])
    for (const v of [0.15, 0.45, 0.75]) points.push([ex - ax * 0.42, y + v, ez + u], [ex + u, y + v, ez - az * 0.42], [ex + u, y + 0.84, ez + v - 0.45])
  const isHidden = ([px, py, pz]) => {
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
 * start (a portal not all in sight); the black hole half hidden then, or as the cube goes into it; a tile out of sight from every corner; a top its way comes onto out of sight as the cube does; a move on its
 * way back to where the cube has been, nothing changed (it only waits for an earthquake or the lava); more than two
 * turns of the view to every five moves; most of its places dead ends; and a move that goes round for ever.
 */
function faults(board, m) {
  let n = 0
  const views = [0, 1, 2, 3].map((view) => ({ ...START_STATE, view }))
  board.tiles.forEach((t, cell) => {
    if (board.heights[cell] < 0 || (t.kind === 'plain' && cell !== board.exit)) return
    if ((t.kind === 'portal' || t.kind === 'switch' || cell === board.exit) && sightOf(board, views[0], cell, board.start) < (t.kind === 'portal' ? 0.9 : 0.6)) n++
    if (!views.some((s) => sightOf(board, s, cell) > 0.5)) n++
  })
  if (holeOf(board, views[0]) < 0.65) n++
  const way = solve(board)
  const place = (cell, s) => `${cell}|${s.flipped}|${[...s.fallen].sort()}|${[...s.broken].sort()}`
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
        const cell = step.x + step.z * board.w
        if (!('x' in step) || step.y < 0 || heightAt(board, step.x, step.z, now) !== step.y) continue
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
function loops(board) {
  const key = (cell, s) => `${cell}|${s.view}|${s.flipped ? 1 : 0}|${[...s.fallen].sort()}|${[...s.broken].sort()}|${board.quake ? s.moves % (2 * board.quake) : board.lava ? Math.min(s.moves, 40) : 0}`
  const todo = [[board.start, START_STATE]]
  const been = new Set([key(board.start, START_STATE)])
  while (todo.length) {
    const [cell, s] = todo.pop()
    for (const a of [0, 1, 2, 3, 'left', 'right']) {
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
const columnsOf = (level) => level.rows.join('').replace(/\./g, '').length

/** The tiles of each kind, as a level writes them. */
const CHARS_OF = { arrow: '><v^', brake: 'o', spring: 'j', portal: 'ab', switch: 's', brittle: 'x' }

/** The levels already made, as `trim` writes them: none made twice. */
const taken = new Set()
const keyOf = (level) => {
  const { rows, tiles = [] } = trim(level)
  return `${rows}|${tiles}`
}

function needed(board, level, plan) {
  if (taken.has(keyOf(level))) return false
  const way = solve(board)
  const used = kindsUsed(board, way)
  if (!plan.need.every((k) => used.has(k)) || (plan.early && used.has('seen'))) return false
  // (No move on the way that only passes the time, back where it began: what it is for cannot be seen.)
  if (idles(board, way)) return false
  // (An easy level that does not bring in the view's ways is passed as quickly without them.)
  if (plan.easy && !plan.need.includes('seen') && used.has('seen')) return false
  // (A switch has gates; and the level that brings in a tile cannot be passed were those tiles plain columns.)
  if (plan.need.includes('switch') && !level.tiles.some((r) => /[gG]/.test(r))) return false
  for (const k of plan.first ?? []) {
    if (!CHARS_OF[k]) continue
    const plain = level.tiles.map((r) => [...r].map((c) => (CHARS_OF[k].includes(c) ? '.' : c)).join(''))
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
  const still = { ...level, ...(level.lava ? { lava: [level.lava[0], 0] } : {}), quake: 0 }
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
function inSight(board, level, plan) {
  const [ax, ay, az] = VIEWS[0]
  const [ex, ez] = level.exit
  const h = (x, z) => heightAt(board, x, z) + (x === ex && z === ez ? 1 : 0)
  const hidden = (x, y, z) => {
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
function idles(board, way) {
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
  return { level, score: scoreOf(m, plan, level, board), ...m }
}

/** A board changed a little: a column a step up or down, gone or come back, a tile moved to another column, or the start or the exit. */
function mutate({ rows, tiles, start, exit, ...rest }) {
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

const FILE = new URL(`../src/puzzles/anycube/${SET.file}`, import.meta.url)
const BASE_SEED = seed
/** Level `n` (from 1) made by its plan, from a seed of its own: the same whether made alone or with the others. */
function make(n) {
  const plan = PLAN[n - 1 - SET.first.length]
  if (plan.level) return { ...plan.level, fewest: measure(readLevel(plan.level)).fewest }
  seed = BASE_SEED * 7919 + n
  const from = Date.now()
  let found = null
  const isDone = () => found && found.fewest >= plan.want[1] && !(plan.isLong && faults(readLevel(found.level), found))
  // (A long level worked on from several beginnings, until one reads: the best of some boards each time.)
  for (let round = 0; round < (plan.isLong ? 60 : 1) && !isDone(); round++) {
    let here = null
    for (let boards = 0; boards < (plan.isLong ? 1500 : 6000) && !(here && here.fewest >= plan.want[0] && boards >= 300) && !(plan.isLong && here && boards >= 150); boards++) {
      const size = plan.size
      const board = draw(size + int(0, 1), size + int(-1, 0), plan.tiers, [...new Set([...plan.need, ...(n > SET.sortFrom + 2 && rng() < 0.5 ? [pick(['arrow', 'brake'])] : [])])])
      const b = best(board, plan, plan.isLong ? 20 : 60)
      if (b && (!here || b.score > here.score)) here = b
    }
    // Then worked on: small changes kept while the level gets no easier (nor harder to read).
    for (let k = 0; here && k < 2500 && !(here.fewest >= plan.want[1] && !(plan.isLong && faults(readLevel(here.level), here))); k++) {
      const next = mutate(here.level)
      const j = next && judge(next, plan)
      if (j && j.score >= here.score) here = j
    }
    if (here && (!found || here.score > found.score)) found = here
    if (plan.isLong) console.error(`  ${n}, round ${round + 1}: ${here?.fewest} moves, ${here && faults(readLevel(here.level), here)} faults`)
  }
  // (Short of the most wanted, the best found will do, so long as it reads and is not short of the least.)
  if (plan.isLong && (!found || found.fewest < plan.want[0] || faults(readLevel(found.level), found))) throw new Error(`Level ${n}: none that reads`)
  if (!found) throw new Error(`No board found for level ${n}: ${JSON.stringify(plan)}`)
  console.error(`${n}: ${plan.need.join('+') || 'plain'} · ${found.fewest} moves, ${found.resting} places, ${found.dead} dead ends · ${((Date.now() - from) / 1000).toFixed(1)} s`)
  return { ...trim(found.level), ...(plan.timed ? { seconds: plan.seconds ?? secondsFor(found.fewest) } : {}), fewest: found.fewest }
}

// One level made for another run of this script (--jobs): written out as a line, and nothing else.
const MAKE = Number(flag('make', '0'))
if (MAKE) {
  process.stdout.write(JSON.stringify(make(MAKE)) + '\n')
  process.exit(0)
}

const COUNT = SET.first.length + PLAN.length
// With --keep, the levels made before that still play as they say are kept, and only the others made again.
const ONLY = flag('only', '').split(',').filter(Boolean).map(Number)
const KEPT = process.argv.includes('--keep') || ONLY.length ? JSON.parse(readFileSync(FILE, 'utf8')) : []
const used = new Set()
/** A level made before for level `n`'s plan: in its place (or its five), with the same hazards and things on its way, still as it says. */
function keptFor(n) {
  const at = n - 1
  const plan = PLAN[at - SET.first.length]
  const from = at < SET.sortFrom ? at : SET.sortFrom + Math.floor((at - SET.sortFrom) / CHAPTER) * CHAPTER
  const to = at < SET.sortFrom ? at + 1 : from + CHAPTER
  for (let j = from; j < Math.min(to, KEPT.length); j++) {
    const l = KEPT[j]
    if (used.has(j) || !!l.seen !== SET.seen || !!l.seconds !== !!plan.timed || !!l.quake !== !!plan.quake || !!l.lava !== !!(plan.lava || plan.level?.lava)) continue
    const b = readLevel(l)
    if (measure(b).fewest !== l.fewest) continue
    const kinds = kindsUsed(b, solve(b) ?? [])
    if (!plan.need.every((k) => kinds.has(k))) continue
    used.add(j)
    return plan.timed && plan.seconds ? { ...l, seconds: plan.seconds } : l
  }
  return null
}

const out = SET.first.map((level) => ({ ...level, fewest: measure(readLevel(level)).fewest }))
const todo = []
for (let n = out.length + 1; n <= COUNT; n++) {
  const kept = ONLY.length ? (ONLY.includes(n) ? null : KEPT[n - 1]) : KEPT.length ? keptFor(n) : null
  if (kept) out[n - 1] = kept
  else todo.push(n)
}
for (const level of out) if (level) taken.add(keyOf(level))

// Made here one after another, or by `--jobs` runs of this script at once (each level from its own seed, the same either way).
const JOBS = Number(flag('jobs', '1'))
const failed = []
if (JOBS <= 1)
  for (const n of todo) {
    try {
      out[n - 1] = make(n)
      taken.add(keyOf(out[n - 1]))
    } catch (e) {
      failed.push(`${n}: ${e.message}`)
    }
  }
else {
  const { spawn } = await import('node:child_process')
  const queue = [...todo]
  const run = () =>
    new Promise((done) => {
      const next = () => {
        const n = queue.shift()
        if (!n) return done()
        const args = [process.argv[1], '--set', flag('set', 'anycube'), '--seed', String(BASE_SEED), '--make', String(n)]
        const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] })
        let text = ''
        child.stdout.on('data', (d) => (text += d))
        child.on('close', (code) => {
          if (code === 0) out[n - 1] = JSON.parse(text)
          else failed.push(`${n}: failed`)
          next()
        })
      }
      next()
    })
  await Promise.all(Array.from({ length: JOBS }, run))
  // (None made twice: drawn apart, the same board is all but impossible, but it is checked.)
  const keys = out.filter(Boolean).map(keyOf)
  if (new Set(keys).size !== keys.length) failed.push('a level made twice')
}
if (failed.length) {
  console.error(`Not made:\n${failed.join('\n')}`)
  process.exitCode = 1
}
// Each five from the fewest moves to the most, once everything is in (the first in the order things come in).
for (let c = SET.sortFrom; c < out.length; c += CHAPTER) out.splice(c, CHAPTER, ...out.slice(c, c + CHAPTER).sort((a, b) => (a?.fewest ?? 99) - (b?.fewest ?? 99)))
if (!failed.length || process.argv.includes('--partial')) writeFileSync(FILE, JSON.stringify(out.filter(Boolean), null, 1).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]') + '\n')
