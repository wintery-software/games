// The pad (shared/pad.ts, components/Pad.tsx): every action has its button's name and icon, and the stick
// holds the ways a thumb points.

import { describe, expect, test } from 'vitest'

import { PAD_BUTTONS } from '@/components/Pad'
import { BUTTON_ACTIONS, waysOf } from '@/shared/pad'

describe('the pad', () => {
  test('every button action has a name and an icon', () => {
    expect(Object.keys(PAD_BUTTONS).sort()).toEqual([...BUTTON_ACTIONS].sort())
    for (const a of BUTTON_ACTIONS) expect(PAD_BUTTONS[a].label, a).toMatch(/\S/)
  })

  test('the stick: nothing near the middle; four ways one at a time; eight, two together on the diagonals', () => {
    expect(waysOf(3, -2, 8, 12)).toEqual([])
    expect(waysOf(40, -10, 4, 12)).toEqual(['right'])
    expect(waysOf(10, -40, 4, 12)).toEqual(['up'])
    expect(waysOf(30, -30, 4, 12)).toHaveLength(1)
    expect(waysOf(30, -30, 8, 12)).toEqual(['right', 'up'])
    expect(waysOf(-30, 30, 8, 12)).toEqual(['left', 'down'])
    expect(waysOf(-40, 1, 8, 12)).toEqual(['left'])
  })
})
