// anycube's workshop (src/puzzles/anycube/workshop): a board edited cell by cell, turned into a level, and checked.

import { describe, expect, test } from 'vitest'

import { readLevel, solve } from '@/puzzles/anycube/game'
import { WORLDS } from '@/puzzles/anycube/worlds'
import { readCode, writeCode } from '@/puzzles/anycube/workshop/code'
import { SIZE, WORLD_COUNT, check, wins, newDraft, place, previewLevel, setCell, toLevel } from '@/puzzles/anycube/workshop/draft'

/** The cell at (x, z). */
const at = (x: number, z: number) => x + z * SIZE

describe('a draft', () => {
  test('knows how many worlds there are', () => {
    expect(WORLD_COUNT).toBe(WORLDS.length)
  })

  test('starts as a level that can be won', () => {
    const d = newDraft('x', '1')
    expect(check(d)).toEqual({ way: [0] })
    expect(solve(readLevel(toLevel(d)))).toEqual([0])
  })

  test('is written as a level, the empty rows and columns round it left out', () => {
    let d = newDraft('x', '1')
    d = setCell(d, at(3, 3), { h: 2, t: 'j' })
    d = setCell(d, at(2, 4), { h: 1, t: '.' })
    expect(toLevel(d)).toEqual({ rows: ['0200', '1...'], tiles: ['.j..', '....'], start: [0, 0], exit: [3, 0] })
  })

  test('loses its start with the column under it', () => {
    const d = setCell(newDraft('x', '1'), at(2, 3), { h: -1, t: '.' })
    expect(d.start).toBeNull()
    expect(check(d)).toEqual({ fault: 'start' })
  })

  test('puts a column under a start set on none, and moves the exit off it', () => {
    let d = place(newDraft('x', '1'), 0, 'start')
    expect(d.cells[0].h).toBe(0)
    d = place(d, 0, 'exit')
    expect(d.exit).toBe(0)
    expect(d.start).toBeNull()
  })

  test('needs both ends of a portal', () => {
    const d = setCell(newDraft('x', '1'), at(3, 3), { h: 0, t: 'a' })
    expect(check(d)).toEqual({ fault: 'portal' })
  })

  test('says when the exit cannot be reached', () => {
    const d = setCell(newDraft('x', '1'), at(4, 3), { h: 3, t: '.' })
    expect(check(d)).toEqual({ fault: 'unsolvable' })
  })

  test('is seen while it is edited even with no start, no exit or a lone portal', () => {
    let d = setCell(newDraft('x', '1'), at(3, 3), { h: 0, t: 'a' })
    d = setCell(setCell(d, at(2, 3), { h: -1, t: '.' }), at(5, 3), { h: -1, t: '.' })
    // (All eight rows and columns: each column where its cell is on the grid.)
    const rows = Array.from({ length: 8 }, (_, z) => (z === 3 ? '...00...' : '........'))
    expect(previewLevel(d)).toEqual({ rows, start: [3, 3], exit: [4, 3] })
    expect(() => readLevel(previewLevel(d)!)).not.toThrow()
  })
})

describe('a way sent with a level', () => {
  test('wins it only if it ends in the exit', () => {
    const level = toLevel(setCell(newDraft('x', '1'), at(3, 3), { h: 0, t: 'o' }))
    expect(wins(level, [0])).toBe(false)
    const way = solve(readLevel(level))!
    expect(wins(level, way)).toBe(true)
    expect(wins(level, [...way, 0])).toBe(false)
    expect(wins(level, ['up'])).toBe(false)
  })
})

describe('a code', () => {
  test('reads back as the level it was written from', () => {
    let d = setCell(newDraft('x', '我的关卡'), at(3, 3), { h: 2, t: 'j' })
    d = { ...d, world: 3, lava: [1, 2] }
    const back = readCode(writeCode(d), 'y')!
    expect(back.name).toBe('我的关卡')
    expect(back.world).toBe(3)
    expect(toLevel(back)).toEqual(toLevel(d))
  })

  test('that does not read is none', () => {
    expect(readCode('nonsense!', 'y')).toBeNull()
  })
})
