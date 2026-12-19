// The pad (shared/pad.ts, components/Pad.tsx): every action has its button's name and icon, and the stick
// holds the ways a thumb points.

import { describe, expect, test } from 'vitest'

import { PAD_BUTTONS } from '@/components/Pad'
import { GAMES } from '@/flash/games'
import { BUTTON_ACTIONS, STICK_DEFAULTS, waysOf } from '@/shared/pad'

const STICK_4 = { ...STICK_DEFAULTS, ways: 4 } as const
const STICK_8 = { ...STICK_DEFAULTS, ways: 8 } as const

describe('the pad', () => {
  test('every button action has a name and an icon', () => {
    expect(Object.keys(PAD_BUTTONS).sort()).toEqual([...BUTTON_ACTIONS].sort())
    for (const a of BUTTON_ACTIONS) expect(PAD_BUTTONS[a].label, a).toMatch(/\S/)
  })

  test('the stick: nothing near the middle; four ways one at a time; eight, two together on the diagonals', () => {
    expect(waysOf(3, -2, STICK_8)).toEqual([])
    expect(waysOf(40, -10, STICK_4)).toEqual(['right'])
    expect(waysOf(10, -40, STICK_4)).toEqual(['up'])
    expect(waysOf(30, -30.1, STICK_4)).toEqual(['up'])
    expect(waysOf(30, -30, STICK_8)).toEqual(['right', 'up'])
    expect(waysOf(-30, 30, STICK_8)).toEqual(['left', 'down'])
    expect(waysOf(-40, 1, STICK_8)).toEqual(['left'])
  })

  test('a game with nothing said of its stick has the default feel', () => {
    const sticks = GAMES.flatMap((g) => (g.pad.stick ? [g.pad.stick] : []))
    expect(sticks.length).toBeGreaterThan(0)
    expect(sticks.every((s) => s.reachPx > 0 && s.letGoPx <= s.deadPx)).toBe(true)
  })

  test('the stick: a held way holds a little past its edge and nearer the middle, so a thumb on the edge does not flick', () => {
    // 25° below the right, past the 22.5° edge of the eight ways' right: right while right is held, else right and down.
    const [x, y] = [40 * Math.cos((25 * Math.PI) / 180), 40 * Math.sin((25 * Math.PI) / 180)]
    expect(waysOf(x, y, STICK_8)).toEqual(['right', 'down'])
    expect(waysOf(x, y, STICK_8, ['right'])).toEqual(['right'])
    // Far past the edge, the way changes.
    expect(waysOf(40, 40, STICK_8, ['right'])).toEqual(['right', 'down'])
    // Four ways: 40° above the right holds up when up is held, right otherwise.
    const [u, v] = [40 * Math.cos((-40 * Math.PI) / 180), 40 * Math.sin((-40 * Math.PI) / 180)]
    expect(waysOf(u, v, STICK_4)).toEqual(['right'])
    expect(waysOf(u, v, STICK_4, ['up'])).toEqual(['up'])
    // Near the middle: nothing new is taken, but what is held holds.
    expect(waysOf(10, 0, STICK_4)).toEqual([])
    expect(waysOf(10, 0, STICK_4, ['right'])).toEqual(['right'])
  })
})
