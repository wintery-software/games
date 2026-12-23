import { describe, expect, it } from 'vitest'

import { POINTER_KEYS, POINTERS, squaresOf } from '@/weat/pointers'

describe("Weat's pointers", () => {
  it.each(POINTER_KEYS)('%s is whole, and drawn at or right beside its point', (key) => {
    const { at, rows } = POINTERS[key]
    expect(rows.map((r) => r.length)).toEqual(Array(14).fill(14))
    expect(rows.join('')).toMatch(/^[.wdcrh]+$/)
    const [x, y] = at.map((px) => Math.floor(px / 2))
    const squares = squaresOf(key)
    if (key !== 'shut' && key !== 'open') expect(squares[y * 16 + x]).not.toBeNull()
    // The line closes round it: nothing drawn is cut off at the edge.
    expect(squares.filter((c, i) => c && c !== '#12161b' && (i % 16 === 0 || i % 16 === 15 || i < 16 || i >= 240))).toEqual([])
  })

  it.each(['plain', 'attack'] as const)('%s points with its tip', (key) => {
    const [x, y] = POINTERS[key].at.map((px) => px / 2 - 1)
    const { rows } = POINTERS[key]
    expect(rows[y][x]).toBe('w')
    expect(rows.slice(0, y).join('') + rows[y].slice(0, x)).toMatch(/^\.*$/)
  })
})
