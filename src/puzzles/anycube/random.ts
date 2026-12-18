// A random world line: a level made in the browser from a seed (any text) and a difficulty, by the same maker as
// anycube's own (generate.ts). The same seed and difficulty make the same level, anywhere: a seed can be shared.
// Only what anycube teaches: no way the view makes, nor illusions.

import type { CourseLevel } from './courses.ts'
import { type Made, type MakeOptions, type Need, type Plan, makeLevel, mulberry32, seedOf } from './generate.ts'
import { WORLDS } from './worlds.ts'

export type Difficulty = 'easy' | 'normal' | 'hard'

/**
 * The difficulties, by the fewest moves wanted, how many kinds of tile, the board's size and its hazards: their
 * names, and how many rounds a level is worked on at most before the next seed is tried.
 */
export const DIFFICULTIES: { id: Difficulty; name: string; most: number; kinds: [number, number]; size: number; hazard: number }[] = [
  { id: 'easy', name: '简单', most: 7, kinds: [1, 2], size: 5, hazard: 0 },
  { id: 'normal', name: '普通', most: 10, kinds: [2, 2], size: 6, hazard: 0.35 },
  { id: 'hard', name: '困难', most: 13, kinds: [2, 3], size: 7, hazard: 0.6 },
]

export const difficultyOf = (id: string | null): Difficulty => DIFFICULTIES.find((d) => d.id === id)?.id ?? 'normal'

/** The tiles a random level may have: all anycube teaches. */
const TILES: Need[] = ['arrow', 'brake', 'spring', 'cracked', 'brittle', 'switch', 'portal']

/** A random level's plan and its world, drawn from its seed. */
export function planOf(seed: number, difficulty: Difficulty): { plan: Plan; world: number } {
  const d = DIFFICULTIES.find((o) => o.id === difficulty)!
  const { next, int, pick } = mulberry32(seed ^ 0x5bd1e995)
  const need: Need[] = []
  for (let n = int(...d.kinds); n > 0; ) {
    const k = pick(TILES)
    if (!need.includes(k)) need.push(k), n--
  }
  const hazard = next() < d.hazard ? pick(['rising', 'quake', 'timed'] as const) : null
  const tiers = d.most >= 10 ? 3 : 2
  const plan: Plan = {
    need,
    size: d.size,
    tiers: hazard === 'rising' ? tiers + 1 : hazard === 'quake' ? 2 : tiers,
    want: [d.most - (difficulty === 'easy' ? 2 : 3), d.most],
    ...(hazard === 'rising' ? { lava: [0, Math.ceil(d.most * 0.6)] as [number, number] } : {}),
    ...(hazard === 'quake' ? { quake: d.most >= 12 ? 3 : 2 } : {}),
    ...(hazard === 'timed' ? { timed: true } : {}),
    early: true,
    isLong: true,
  }
  const name = hazard === 'rising' ? '岩浆' : hazard === 'quake' ? '地震' : hazard === 'timed' ? '视界' : pick(['石阶', '裂谷'])
  return { plan, world: WORLDS.findIndex((w) => w.name === name) }
}

/** A random level made: the level, its world (WORLDS' index), and its seed and difficulty as given. */
export type RandomLevel = { level: CourseLevel & Made; world: number; seed: string; difficulty: Difficulty }

/** How a random level is coming: how far (0–1, an estimate: it is not known beforehand how long it takes), and the attempt (each from a seed of its own). */
export type RandomProgress = { fraction: number; attempt: number }

/** How many rounds each attempt is worked on at most, and how many attempts before giving up. */
const ROUNDS = 2
const ATTEMPTS = 40

/**
 * The work (boards drawn, and changes tried, a twentieth of one each) a level of each difficulty takes, about: how
 * far one has come is told by it, as 1 - e^(-work / this).
 */
const WORK: Record<Difficulty, number> = { easy: 400, normal: 1500, hard: 2000 }

/**
 * The random level for `seed` (any text) and `difficulty`: made from the seed, or, if no level that reads is found
 * from it, from the next of a fixed line of seeds after it. Throws only if none of them makes one. `onProgress` hears
 * how it is coming, after each board drawn and each change tried.
 */
export function makeRandom(seed: string, difficulty: Difficulty, onProgress?: (p: RandomProgress) => void): RandomLevel & { work: number } {
  const base = seedOf(`${difficulty}:${seed}`)
  let work = 0
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const s = (base + Math.imul(attempt, 0x9e3779b9)) >>> 0
    const { plan, world } = planOf(s, difficulty)
    const progress: MakeOptions['onProgress'] = (p) => {
      work += p.stage === 'draw' ? 1 : 0.05
      onProgress?.({ attempt, fraction: 1 - Math.exp(-work / WORK[difficulty]) })
    }
    try {
      const level = makeLevel(plan, { seed: s, isMixed: difficulty !== 'easy', rounds: ROUNDS, onProgress: progress })
      return { level, world, seed, difficulty, work }
    } catch {
      // (None that reads from this seed: on to the next.)
    }
  }
  throw new Error(`no level for ${difficulty}:${seed}`)
}
