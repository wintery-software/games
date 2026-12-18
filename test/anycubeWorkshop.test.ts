// anycube's workshop (src/puzzles/anycube/workshop): a board edited cell by cell, turned into a level, and checked.

import { describe, expect, test } from 'vitest'

import { readLevel, solve } from '@/puzzles/anycube/game'
import { readCode, writeCode } from '@/puzzles/anycube/workshop/code'
import { check, newDraft, place, resize, setCell, toLevel } from '@/puzzles/anycube/workshop/draft'

describe('a draft', () => {
  test('starts as a level that can be won', () => {
    const d = newDraft('x', '1')
    expect(check(d)).toEqual({ fewest: 1 })
    expect(solve(readLevel(toLevel(d)))).toEqual([0])
  })

  test('is written as a level', () => {
    let d = newDraft('x', '1')
    d = setCell(d, 5, { h: 2, t: 'j' })
    expect(toLevel(d)).toEqual({ rows: ['....', '0200', '....', '....'], tiles: ['....', '.j..', '....', '....'], start: [0, 1], exit: [3, 1] })
  })

  test('loses its start with the column under it', () => {
    const d = setCell(newDraft('x', '1'), 4, { h: -1, t: '.' })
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
    const d = setCell(newDraft('x', '1'), 5, { h: 0, t: 'a' })
    expect(check(d)).toEqual({ fault: 'portal' })
  })

  test('says when the exit cannot be reached', () => {
    const d = setCell(newDraft('x', '1'), 6, { h: 3, t: '.' })
    expect(check(d)).toEqual({ fault: 'unsolvable' })
  })

  test('keeps its cells where they were when resized', () => {
    const d = resize(newDraft('x', '1'), 6, 2)
    expect(toLevel(d).rows).toEqual(['......', '0000..'])
    expect(d.exit).toBe(9)
    expect(resize(d, 3, 2).exit).toBeNull()
  })
})

describe('a code', () => {
  test('reads back as the level it was written from', () => {
    let d = setCell(newDraft('x', '我的关卡'), 5, { h: 2, t: 'j' })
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
