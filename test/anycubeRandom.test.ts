// The random world line (src/puzzles/anycube/random.ts): the same seed and difficulty make the same level, every
// level made can be passed in the fewest moves it says, and each difficulty makes one in good time.

import { describe, expect, test } from 'vitest'

import { type Course, placeOf, setPlaying, worldIn } from '@/puzzles/anycube/courses'
import { kindsUsed, measure, readLevel, solve } from '@/puzzles/anycube/game'
import { mulberry32, seedOf } from '@/puzzles/anycube/generate'
import { DIFFICULTIES, type Difficulty, makeRandom, planOf } from '@/puzzles/anycube/random'
import { WORLDS } from '@/puzzles/anycube/worlds'

/** The seeds each difficulty is made from below (ones made quickly: some take a minute or more). */
const SEEDS: Record<Difficulty, string[]> = { easy: ['7', '世界线'], normal: ['8', '5'], hard: ['14', '19'] }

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

describe('a plan', () => {
  test.each(DIFFICULTIES.map((d) => d.id))('%s: only what anycube teaches, the same from the same seed', (d) => {
    for (let s = 0; s < 200; s++) {
      const { plan, world } = planOf(s, d)
      expect(planOf(s, d)).toEqual({ plan, world })
      expect(plan.need.length).toBeGreaterThan(0)
      expect(plan.need).not.toContain('seen')
      expect(world).toBeGreaterThanOrEqual(0)
    }
  })
})

describe.each(DIFFICULTIES.map((d) => d.id))('a random level, %s', (d: Difficulty) => {
  const { most } = DIFFICULTIES.find((o) => o.id === d)!
  for (const seed of SEEDS[d])
    test(`seed ${seed}: made in good time, passed in the fewest moves it says, on its tiles`, () => {
      const from = performance.now()
      const made = makeRandom(seed, d)
      expect(performance.now() - from).toBeLessThan(120_000)
      const { level } = made
      expect(level.seen).toBeUndefined()
      const b = readLevel(level)
      const way = solve(b)
      expect(way).not.toBeNull()
      expect(measure(b).fewest).toBe(level.fewest)
      expect(level.fewest).toBeGreaterThanOrEqual(most - 3)
      expect(level.fewest).toBeLessThanOrEqual(most)
      expect(kindsUsed(b, way!).has('seen')).toBe(false)
      // (Made again from the same seed: the same level.)
      if (seed === SEEDS[d][0]) expect(makeRandom(seed, d)).toEqual(made)
    }, 300_000)
})

describe('a level made elsewhere, played', () => {
  test('is set in its own world while its set is played', () => {
    const level = { rows: ['000'], start: [0, 0] as [number, number], exit: [2, 0] as [number, number] }
    const course: Course = { id: 'random', name: '1', levels: [level], key: null, chapters: [{ world: 3, count: 1 }], turnFrom: 0, isBasicsTaught: true, hasLessons: false, back: '/puzzles/', baked: null }
    expect(placeOf(level)).toBeNull()
    const done = setPlaying(course)
    expect(placeOf(level)).toEqual({ course, i: 0 })
    expect(worldIn(course, 0)).toBe(WORLDS[3])
    // (Played again before the first is over: the first's end leaves the second.)
    const again = setPlaying(course)
    done()
    expect(placeOf(level)).toEqual({ course, i: 0 })
    again()
    expect(placeOf(level)).toBeNull()
  })
})
