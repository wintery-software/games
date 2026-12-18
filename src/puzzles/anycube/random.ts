// A random world line: a level made in the browser from a seed (any text) and a difficulty, by the same maker as
// anycube's own (generate.ts). The seed settles all of it: the board's size, height and outline, what is on it (any
// of anycube's tiles, the ways the view makes), its hazards (lava, still or rising, earthquakes, the clock), and the
// world it is set in (its stone, its sky, its sun, what lies below). The difficulty only sets how hard: how many moves,
// how many kinds of thing, how big. The same seed and difficulty make the same level anywhere, to the last character:
// only the seed's numbers go into it (no clock, nothing of the device's), and only sums, products and quotients,
// which every browser works out alike.

import type { CourseLevel } from './courses.ts'
import { type Made, type MakeOptions, type Need, type Plan, SHAPES, makeLevel, mulberry32, seedOf } from './generate.ts'
import { type Below, type World, WORLDS } from './worlds.ts'

export type Difficulty = 'easy' | 'normal' | 'hard'

/** The difficulties, by the fewest moves wanted, how many kinds of thing, the board's size and how many raised platforms (each from, to). */
export const DIFFICULTIES: { id: Difficulty; name: string; most: [number, number]; kinds: [number, number]; size: [number, number]; tiers: [number, number] }[] = [
  { id: 'easy', name: '简单', most: [5, 8], kinds: [1, 2], size: [4, 5], tiers: [2, 3] },
  { id: 'normal', name: '普通', most: [9, 11], kinds: [2, 3], size: [5, 6], tiers: [2, 3] },
  { id: 'hard', name: '困难', most: [12, 14], kinds: [2, 4], size: [6, 7], tiers: [3, 4] },
]

export const difficultyOf = (id: string | null): Difficulty => DIFFICULTIES.find((d) => d.id === id)?.id ?? 'normal'

/** The tiles a random level may have: all of anycube's (the quake columns come with earthquakes). */
const TILES: Need[] = ['arrow', 'brake', 'spring', 'cracked', 'brittle', 'switch', 'portal']

/** A board's hazard: none, lava that stays over the floor, lava that rises, or earthquakes. */
type Hazard = 'none' | 'still' | 'rising' | 'quake'

/** A random level's plan, and whether the view makes ways in it. */
export type RandomPlan = { plan: Plan; seen: boolean; hazard: Hazard }

/** A random level's plan, drawn from its seed. */
export function planOf(seed: number, difficulty: Difficulty): RandomPlan {
  const d = DIFFICULTIES.find((o) => o.id === difficulty)!
  const { next, int, pick } = mulberry32(seed ^ 0x5bd1e995)
  const most = int(...d.most)
  const seen = next() < 0.25
  const hazard = pick(['none', 'none', 'still', 'rising', 'quake'] as const)
  const need: Need[] = seen ? ['seen'] : []
  for (let n = int(...d.kinds) - (seen ? 1 : 0); n > 0; ) {
    const k = pick(TILES)
    if (!need.includes(k)) need.push(k), n--
  }
  if (hazard === 'quake') need.push('quake')
  const tiers = int(...d.tiers)
  const plan: Plan = {
    need,
    size: int(...d.size),
    tiers: hazard === 'quake' ? 2 : hazard === 'still' || hazard === 'rising' ? tiers + 1 : tiers,
    want: [most - (difficulty === 'easy' ? 2 : 3), most],
    ...(hazard === 'still' ? { lava: [1, 0] as [number, number] } : {}),
    ...(hazard === 'rising' ? { lava: [0, Math.ceil(most * 0.6)] as [number, number] } : {}),
    ...(hazard === 'quake' ? { quake: int(2, 3) } : {}),
    ...(next() < 0.3 ? { timed: true } : {}),
    ...(next() < 0.6 ? { shape: pick(SHAPES) } : {}),
    early: !seen,
    isLong: true,
  }
  return { plan, seen, hazard }
}

// The world.

/** A colour (#rrggbb) turned round the colour wheel by `by` degrees, as light and as strong as it was. */
export function turnHue(hex: string, by: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const c = max - min
  if (c === 0) return hex
  let h = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4
  h = (((h * 60 + by) % 360) + 360) % 360
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return '#' + [rr, gg, bb].map((v) => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0')).join('')
}

/** What may lie below a random board (lava seldom, and always under lava). */
const BELOWS: Below[] = ['water', 'mist', 'desert', 'clouds', 'space']

/**
 * A random level's world, drawn from its seed: the stone of one of anycube's worlds, the sky and its light of another
 * turned round the colour wheel, a sun from anywhere, and what lies below, the light thrown up from it its own (as the
 * world with it below has it: lava's glow, a desert's warmth).
 */
export function worldFrom(seed: number, hazard: Hazard): World {
  const { next, int, pick } = mulberry32(seed ^ 0x2545f491)
  const stone = pick(WORLDS)
  const sky = pick(WORLDS)
  const turn = int(0, 11) * 30
  const hue = (c: string) => turnHue(c, turn)
  const below: Below = hazard === 'still' || hazard === 'rising' || next() < 0.15 ? 'lava' : pick(BELOWS)
  const ground = WORLDS.find((w) => w.below === below)!.bounce.ground
  return {
    name: '随机',
    surface: stone.surface,
    color: stone.color,
    roughness: stone.roughness,
    metalness: stone.metalness,
    clearcoat: stone.clearcoat,
    sky: sky.sky.map(hue) as [string, string, string],
    sun: { color: pick(WORLDS).sun.color, k: Math.round(sky.sun.k * (80 + int(0, 40))) / 100, elevation: int(22, 66), azimuth: int(-18, 18) * 10 },
    bounce: { sky: hue(sky.bounce.sky), ground, k: sky.bounce.k },
    env: sky.env,
    haze: { color: hue(sky.haze.color), k: Math.round(sky.haze.k * (60 + int(0, 60))) / 100 },
    below,
    dust: stone.dust,
    outline: sky.outline,
  }
}

/** A random level made: the level, its world, and its seed and difficulty as given. */
export type RandomLevel = { level: CourseLevel & Made; world: World; seed: string; difficulty: Difficulty }

/** How a random level is coming: how far (0–1, an estimate: it is not known beforehand how long it takes), and the attempt (each from a seed of its own). */
export type RandomProgress = { fraction: number; attempt: number }

/** How many rounds each attempt is worked on at most, and how many attempts before giving up. */
const ROUNDS = 2
const ATTEMPTS = 60

/**
 * The work (boards drawn, and changes tried, a twentieth of one each) a level of each difficulty takes, about: how
 * far one has come is told by it, as 1 - e^(-work / this).
 */
const WORK: Record<Difficulty, number> = { easy: 400, normal: 1500, hard: 2000 }

/**
 * The random level for `seed` (any text) and `difficulty`: made from the seed, or, if no level that reads is found
 * from it, from the next of a fixed line of seeds after it (each its own plan and world). Throws only if none of them
 * makes one. `onProgress` hears how it is coming, after each board drawn and each change tried.
 */
export function makeRandom(seed: string, difficulty: Difficulty, onProgress?: (p: RandomProgress) => void): RandomLevel & { work: number } {
  const base = seedOf(`${difficulty}:${seed}`)
  let work = 0
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const s = (base + Math.imul(attempt, 0x9e3779b9)) >>> 0
    const { plan, seen, hazard } = planOf(s, difficulty)
    const progress: MakeOptions['onProgress'] = (p) => {
      work += p.stage === 'draw' ? 1 : 0.05
      onProgress?.({ attempt, fraction: 1 - Math.exp(-work / WORK[difficulty]) })
    }
    try {
      const level = makeLevel(plan, { seed: s, seen, isMixed: difficulty !== 'easy', rounds: ROUNDS, onProgress: progress })
      return { level, world: worldFrom(s, hazard), seed, difficulty, work }
    } catch {
      // (None that reads from this seed: on to the next.)
    }
  }
  throw new Error(`no level for ${difficulty}:${seed}`)
}
