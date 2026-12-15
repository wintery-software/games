// andcube's rules (src/puzzles/andcube/game.ts) and its levels: every level can be passed, in the fewest
// moves it says.

import { describe, expect, test } from 'vitest'

import { measure, move, readLevel, solve } from '@/puzzles/andcube/game'
import { LEVELS } from '@/puzzles/andcube/levels'

describe('a move', () => {
  test('slides on to the column before a higher one', () => {
    const b = readLevel({ rows: ['0001'], start: [0, 0], exit: [3, 0] })
    const m = move(b, b.start, 0)
    expect(m.outcome).toBe('stopped')
    expect(m.end).toBe(2)
  })

  test('against a higher column at once goes nowhere', () => {
    const b = readLevel({ rows: ['01'], start: [0, 0], exit: [1, 0] })
    expect(move(b, b.start, 0).outcome).toBe('blocked')
  })

  test('goes over a drop and stops where it lands', () => {
    const b = readLevel({ rows: ['2100'], start: [0, 0], exit: [3, 0] })
    const m = move(b, b.start, 0)
    expect(m.outcome).toBe('stopped')
    expect(m.end).toBe(1)
    expect(m.steps.map((s) => s.kind)).toEqual(['slide', 'drop'])
  })

  test('off the board or into a gap falls into the void', () => {
    const b = readLevel({ rows: ['00.0'], start: [0, 0], exit: [3, 0] })
    expect(move(b, b.start, 0).outcome).toBe('fell')
    expect(move(b, b.start, 2).outcome).toBe('fell')
  })

  test('wins over the exit, slid over or dropped onto', () => {
    const slid = readLevel({ rows: ['0000'], start: [0, 0], exit: [2, 0] })
    expect(move(slid, slid.start, 0)).toMatchObject({ outcome: 'won', end: 2 })
    const dropped = readLevel({ rows: ['10'], start: [0, 0], exit: [1, 0] })
    expect(move(dropped, dropped.start, 0)).toMatchObject({ outcome: 'won', end: 1 })
  })
})

describe('the levels', () => {
  test('each can be passed, in the fewest moves it says', () => {
    for (const [i, level] of LEVELS.entries()) {
      const way = solve(readLevel(level))
      expect(way, `level ${i + 1}`).not.toBeNull()
      expect(way!.length, `level ${i + 1}`).toBe(level.fewest)
    }
  })

  test('the moves found pass it', () => {
    for (const level of LEVELS) {
      const b = readLevel(level)
      let at = b.start
      const way = solve(b)!
      way.forEach((d, n) => {
        const m = move(b, at, d)
        expect(m.outcome).toBe(n === way.length - 1 ? 'won' : 'stopped')
        at = m.end
      })
    }
  })

  test('they get no easier', () => {
    const fewest = LEVELS.map((l) => measure(readLevel(l)).fewest)
    for (let i = 1; i < fewest.length; i++) expect(fewest[i], `level ${i + 1}`).toBeGreaterThanOrEqual(fewest[i - 1])
  })
})
