// Makes anycube's levels (src/puzzles/anycube/levels.json) and Anycube Mirage's (mirage.json): boards drawn at random, from a seed, with the tiles each
// level brings in, each made by src/puzzles/anycube/generate.ts (which the browser makes its own levels with too). The
// first levels are written by hand, here; their plans are below.
//
// From the fifteenth on, a level must also read (see generate.ts's `faults`): what its way needs in sight, and no move
// on it that only passes the time.
//
//   node scripts/anycube-levels.mjs [--set anycube|mirage] [--seed 1] [--jobs 4] [--keep: keep the levels made before that still play as they say]
//   node scripts/anycube-levels.mjs --only 16,20 [--seed 1]: make only these again, every other kept as it is
//   (--partial: write what was made even if some level could not be)

import { readFileSync, writeFileSync } from 'node:fs'

import { kindsUsed, measure, readLevel, solve } from '../src/puzzles/anycube/game.ts'
import { levelKey as keyOf, makeLevel } from '../src/puzzles/anycube/generate.ts'

const flag = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : fallback
}
const BASE_SEED = Number(flag('seed', '1'))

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

/** The levels already made, as generate.ts's levelKey writes them: none made twice. */
const taken = new Set()

const FILE = new URL(`../src/puzzles/anycube/${SET.file}`, import.meta.url)

/** Level `n` (from 1) made by its plan, from a seed of its own: the same whether made alone or with the others. */
function make(n) {
  const from = Date.now()
  const say = (line) => console.error(`${n}: ${line}`)
  try {
    const level = makeLevel(PLAN[n - 1 - SET.first.length], { seed: BASE_SEED * 7919 + n, seen: SET.seen, taken, isMixed: n > SET.sortFrom + 2, log: say })
    say(`${((Date.now() - from) / 1000).toFixed(1)} s`)
    return level
  } catch (e) {
    throw new Error(`Level ${n}: ${e.message}`)
  }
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
