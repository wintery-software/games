// The random world line (src/puzzles/anycube/random.ts): the same seed and difficulty make the same level and world,
// to the last character, every time; every level made can be passed in the fewest moves it says; and each difficulty
// makes one in good time.

import { describe, expect, test } from 'vitest'

import { type Course, placeOf, setPlaying, worldIn } from '@/puzzles/anycube/courses'
import { measure, readLevel, solve } from '@/puzzles/anycube/game'
import { mulberry32, seedOf } from '@/puzzles/anycube/generate'
import { DIFFICULTIES, type Difficulty, makeRandom, planOf, turnHue, worldFrom } from '@/puzzles/anycube/random'
import { WORLDS } from '@/puzzles/anycube/worlds'

/** The seeds each difficulty is made from below (ones made quickly: some take a minute or more). */
const SEEDS: Record<Difficulty, string[]> = { easy: ['1', '13'], normal: ['4', '1'], hard: ['20', '11'] }

/**
 * What the first seed of each makes, as a fingerprint of the whole of it (the level and its world, as JSON): the same
 * on every run, on every machine. A change to the maker changes them: and then the kept levels' version in
 * worldLines.ts too, so that a level made before is not taken for the new one.
 */
const MADE: Record<Difficulty, number> = { easy: 395647094, normal: 2086049775, hard: 3856422437 }

describe('a seed', () => {
  test('from the same text, the same; from other text, another', () => {
    expect(seedOf('wintery games')).toBe(seedOf('wintery games'))
    expect(seedOf(' 42 ')).toBe(seedOf('42'))
    expect(seedOf('42')).not.toBe(seedOf('43'))
    expect(seedOf('世界线')).not.toBe(seedOf('世界'))
  })

  test('draws the same numbers', () => {
    const a = mulberry32(5)
    const b = mulberry32(5)
    const draws = Array.from({ length: 8 }, () => a.next())
    expect(Array.from({ length: 8 }, () => b.next())).toEqual(draws)
    expect(draws.every((n) => n >= 0 && n < 1)).toBe(true)
  })
})

describe('a plan and a world', () => {
  test.each(DIFFICULTIES.map((d) => d.id))('%s: the same from the same seed, and every kind of thing drawn in some', (d) => {
    const seen = new Set<string>()
    for (let s = 0; s < 400; s++) {
      const p = planOf(s, d)
      expect(planOf(s, d)).toEqual(p)
      expect(p.plan.need.length).toBeGreaterThan(0)
      for (const n of p.plan.need) seen.add(n)
      seen.add(p.hazard)
      if (p.plan.shape) seen.add(p.plan.shape)
      if (p.plan.timed) seen.add('timed')
      const w = worldFrom(s, p.hazard)
      expect(worldFrom(s, p.hazard)).toEqual(w)
      for (const c of [...w.sky, w.sun.color, w.bounce.sky, w.bounce.ground, w.haze.color]) expect(c).toMatch(/^#[0-9a-f]{6}$/)
      if (p.hazard === 'still' || p.hazard === 'rising') expect(w.below).toBe('lava')
    }
    for (const k of ['arrow', 'brake', 'spring', 'cracked', 'brittle', 'switch', 'portal', 'quake', 'seen', 'still', 'rising', 'timed', 'ring', 'cross', 'diamond', 'gorge', 'stairs']) expect(seen).toContain(k)
  })

  test('a colour turned round the wheel, as light and as strong', () => {
    expect(turnHue('#ff0000', 120)).toBe('#00ff00')
    expect(turnHue('#ff0000', 240)).toBe('#0000ff')
    expect(turnHue('#808080', 90)).toBe('#808080')
    expect(turnHue('#26345a', 360)).toBe('#26345a')
  })
})

describe.each(DIFFICULTIES.map((d) => d.id))('a random level, %s', (d: Difficulty) => {
  const { most } = DIFFICULTIES.find((o) => o.id === d)!
  for (const seed of SEEDS[d])
    test(`seed ${seed}: made in good time, passed in the fewest moves it says`, () => {
      const from = performance.now()
      const made = makeRandom(seed, d)
      expect(performance.now() - from).toBeLessThan(120_000)
      const { level } = made
      const b = readLevel(level)
      expect(solve(b)).not.toBeNull()
      expect(measure(b).fewest).toBe(level.fewest)
      expect(level.fewest).toBeGreaterThanOrEqual(most[0] - 3)
      expect(level.fewest).toBeLessThanOrEqual(most[1])
      if (seed !== SEEDS[d][0]) return
      // (Made again from the same seed: the same level and world, to the last character, as on every run.)
      const whole = JSON.stringify({ level: made.level, world: made.world })
      const again = makeRandom(seed, d)
      expect(JSON.stringify({ level: again.level, world: again.world })).toBe(whole)
      expect(seedOf(whole)).toBe(MADE[d])
    }, 300_000)
})

describe('a level made elsewhere, played', () => {
  test('is set in its own world while its set is played', () => {
    const level = { rows: ['000'], start: [0, 0] as [number, number], exit: [2, 0] as [number, number] }
    const world = worldFrom(7, 'none')
    const course: Course = { id: 'random', name: '1', levels: [level], key: null, chapters: [{ world, count: 1 }], turnFrom: 0, isBasicsTaught: true, hasLessons: false, back: '/puzzles/', baked: null }
    expect(placeOf(level)).toBeNull()
    const done = setPlaying(course)
    expect(placeOf(level)).toEqual({ course, i: 0 })
    expect(worldIn(course, 0)).toBe(world)
    expect(worldIn({ ...course, chapters: [{ world: 3, count: 1 }] }, 0)).toBe(WORLDS[3])
    // (Played again before the first is over: the first's end leaves the second.)
    const again = setPlaying(course)
    done()
    expect(placeOf(level)).toEqual({ course, i: 0 })
    again()
    expect(placeOf(level)).toBeNull()
  })
})
