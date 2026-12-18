// anycube's workshop (src/puzzles/anycube/workshop): a board edited cell by cell, turned into a level, and checked.

import { describe, expect, test } from 'vitest'

import { readLevel, solve } from '@/puzzles/anycube/game'
import { WORLDS } from '@/puzzles/anycube/worlds'
import { readCode, writeCode } from '@/puzzles/anycube/workshop/code'
import { SIZE, WORLD_COUNT, check, clearedWay, wins, moveCell, newDraft, paintCells, place, previewLevel, setCell, toLevel, withClear } from '@/puzzles/anycube/workshop/draft'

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

describe('a column dragged on the grid', () => {
  const d = newDraft('d', 'x') // (a row of four at 26..29: the start at 26, the exit at 29)
  test('moves to an empty cell with its height and top', () => {
    const tall = setCell(d, 27, { h: 3, t: 'j' })
    const m = moveCell(tall, 27, 35)
    expect(m.cells[35]).toEqual({ h: 3, t: 'j' })
    expect(m.cells[27].h).toBe(-1)
  })
  test('swaps with a column there', () => {
    const m = moveCell(setCell(d, 27, { h: 3, t: '.' }), 27, 28)
    expect([m.cells[27].h, m.cells[28].h]).toEqual([0, 3])
  })
  test('carries the start and the exit', () => {
    const m = moveCell(d, 26, 40)
    expect(m.start).toBe(40)
    const s = moveCell(d, 26, 29)
    expect([s.start, s.exit]).toEqual([29, 26])
  })
  test('keeps a portal pair a pair', () => {
    const p = setCell(setCell(d, 27, { h: 0, t: 'a' }), 28, { h: 0, t: 'a' })
    const m = moveCell(p, 27, 50)
    expect(m.cells.filter((c) => c.t === 'a').length).toBe(2)
  })
  test('does nothing from an empty cell or onto itself', () => {
    expect(moveCell(d, 0, 5)).toBe(d)
    expect(moveCell(d, 27, 27)).toBe(d)
  })
})

describe('a stroke painted', () => {
  const d = setCell(newDraft('d', 'x'), 27, { h: 2, t: 'j' })
  test('puts the column on every cell at once, not on itself', () => {
    const p = paintCells(d, 27, [27, 35, 36])
    expect([p.cells[35], p.cells[36]]).toEqual([{ h: 2, t: 'j' }, { h: 2, t: 'j' }])
  })
  test('leaves the start and the exit theirs, raised', () => {
    const p = paintCells(d, 27, [26, 29])
    expect([p.start, p.exit]).toEqual([26, 29])
    expect(p.cells[26]).toEqual({ h: 2, t: '.' })
  })
  test("paints no portal's end", () => {
    const p = paintCells(setCell(d, 27, { h: 1, t: 'a' }), 27, [35])
    expect(p.cells[35]).toEqual({ h: 1, t: '.' })
  })
  test('an empty cell painted clears columns', () => {
    const p = paintCells(d, 0, [27, 28])
    expect([p.cells[27].h, p.cells[28].h]).toEqual([-1, -1])
  })
})

describe('a draft won by its maker', () => {
  const d = newDraft('d', '一')
  const way = solve(readLevel(toLevel(d)))!
  test('kept with the way it was won in', () => {
    expect(clearedWay(d)).toBe(null)
    expect(clearedWay(withClear(d, way))).toEqual(way)
  })
  test('to be won again once the board is changed, and not by a change to its name or world', () => {
    const won = withClear(d, way)
    expect(clearedWay(setCell(won, 0, { h: 0, t: '.' }))).toBe(null)
    expect(clearedWay({ ...won, quake: 2 })).toBe(null)
    expect(clearedWay({ ...won, name: '二', world: 3 })).toEqual(way)
    // (Changed back, it is the board won again.)
    expect(clearedWay(setCell(setCell(won, 0, { h: 0, t: '.' }), 0, { h: -1, t: '.' }))).toEqual(way)
  })
  test('not with a way that does not win it', () => {
    expect(clearedWay({ ...d, cleared: { way: ['left'], level: JSON.stringify(toLevel(d)) } })).toBe(null)
  })
})
