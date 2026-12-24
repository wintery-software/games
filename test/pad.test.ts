// The pad (shared/pad.ts, components/Pad.tsx): every action has its button's name and icon, and the stick
// holds the ways a thumb points.

import { describe, expect, test } from 'vitest'

import { PAD_BUTTONS } from '@/components/Pad'
import { GAMES } from '@/flash/games'
import { t } from '@/i18n'
import { type Action, BUTTON_ACTIONS, isRunAt, pacedHold, type PadClock, pointOf, STICK_DEFAULTS, waysOf } from '@/shared/pad'

const STICK_4 = { ...STICK_DEFAULTS, ways: 4 } as const
const STICK_8 = { ...STICK_DEFAULTS, ways: 8 } as const

describe('the pad', () => {
  test('every button action has a name and an icon', () => {
    expect(Object.keys(PAD_BUTTONS).sort()).toEqual([...BUTTON_ACTIONS].sort())
    for (const a of BUTTON_ACTIONS) expect(t(`shared.pad.act.${a}`), a).toMatch(/\S/)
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

  test('the stick: where a thumb points, any way round, while it holds a way', () => {
    expect(pointOf(3, -2, [])).toEqual([0, 0])
    for (const deg of [0, 10, 100, 200, 350]) {
      const [x, y] = [25 * Math.cos((deg * Math.PI) / 180), 25 * Math.sin((deg * Math.PI) / 180)]
      const [px, py] = pointOf(x, y, waysOf(x, y, STICK_8))
      expect(Math.hypot(px, py)).toBeCloseTo(1, 9)
      expect(Math.atan2(-py, px)).toBeCloseTo(Math.atan2(y, x), 9)
    }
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

/** A clock run by hand: `to(ms)` moves it on, running what falls due. */
function handClock() {
  let now = 0
  let calls: { at: number; run: () => void }[] = []
  const clock: PadClock = {
    now: () => now,
    after: (ms, run) => {
      const call = { at: now + ms, run }
      calls.push(call)
      return () => (calls = calls.filter((c) => c !== call))
    },
  }
  const to = (ms: number) => {
    for (;;) {
      const due = calls.filter((c) => c.at <= ms).sort((a, b) => a.at - b.at)[0]
      if (!due) break
      calls = calls.filter((c) => c !== due)
      now = due.at
      due.run()
    }
    now = ms
  }
  return { clock, to }
}

describe('pacedHold', () => {
  const LEAST_MS = 100
  const setUp = () => {
    const { clock, to } = handClock()
    const heard: string[] = []
    const { hold } = pacedHold((a, isDown) => heard.push(`${clock.now()} ${a} ${isDown ? 'down' : 'up'}`), LEAST_MS, clock)
    return { hold, to, heard }
  }

  test('holds a quick tap for the least time', () => {
    const { hold, to, heard } = setUp()
    hold('attack', true)
    to(10)
    hold('attack', false)
    to(500)
    expect(heard).toEqual(['0 attack down', '100 attack up'])
  })

  test('lets a tap go for the least time before the next, so the game sees each', () => {
    const { hold, to, heard } = setUp()
    for (const at of [0, 60, 120]) {
      to(at)
      hold('attack', true)
      to(at + 20)
      hold('attack', false)
    }
    to(1000)
    expect(heard).toEqual(['0 attack down', '100 attack up', '200 attack down', '300 attack up', '400 attack down', '500 attack up'])
  })

  test('keeps a held button held, and lets it go when the finger lifts', () => {
    const { hold, to, heard } = setUp()
    hold('fire', true)
    to(400)
    hold('fire', false)
    to(1000)
    expect(heard).toEqual(['0 fire down', '400 fire up'])
  })

  test('presses a button only after a while with none held, past one held only for its least time', () => {
    const { hold, to, heard } = setUp()
    hold('attack', true)
    to(10)
    hold('attack', false)
    to(30)
    hold('jump', true)
    to(150)
    hold('jump', false)
    to(1000)
    expect(heard).toEqual(['0 attack down', '100 attack up', '200 jump down', '300 jump up'])
  })

  test('presses a button a while after another was let go', () => {
    const { hold, to, heard } = setUp()
    hold('attack', true)
    to(300)
    hold('attack', false)
    to(320)
    hold('jump', true)
    to(1000)
    expect(heard).toEqual(['0 attack down', '300 attack up', '400 jump down'])
  })

  test('lets two buttons held by fingers be held together, and the ways with them', () => {
    const { hold, to, heard } = setUp()
    hold('fire' as Action, true)
    hold('special', true)
    hold('left', true)
    to(300)
    expect(heard).toEqual(['0 fire down', '0 special down', '0 left down'])
  })
})

test('a stick pushed right out runs, and still does a little way back', () => {
  expect(isRunAt(47, 48, false)).toBe(false)
  expect(isRunAt(48, 48, false)).toBe(true)
  expect(isRunAt(41, 48, true)).toBe(true)
  expect(isRunAt(39, 48, true)).toBe(false)
  expect(isRunAt(200, undefined, false)).toBe(false)
})
