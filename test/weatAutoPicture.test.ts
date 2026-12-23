import { describe, expect, test } from 'vitest'
import { AUTO_STEPS, AutoPicture } from '@/weat/autoPicture'

/** So many seconds of play, each picture as fast as `fpsAt` says at the step it is at. */
function play(auto: AutoPicture, s: number, fpsAt: (step: number) => number) {
  const steps = [auto.step]
  for (let t = 0; t < s; ) {
    const dt = 1 / fpsAt(auto.step)
    t += dt
    if (auto.drew(dt)) steps.push(auto.step)
  }
  return steps
}

describe('the picture left to the game', () => {
  test('a device that draws it smoothly keeps it, and tries a finer one after a while', () => {
    expect(play(new AutoPicture(3), 120, () => 60)).toEqual([3])
    expect(play(new AutoPicture(2), 120, () => 60)).toEqual([2, 3])
  })
  test('it goes down as far as it takes to be smooth, and is longer and longer in trying what was slow', () => {
    expect(play(new AutoPicture(3), 600, (step) => [60, 60, 40, 30][step])).toEqual([3, 2, 1, 2, 1])
    expect(play(new AutoPicture(1), 200, (step) => [60, 60, 40, 30][step])).toEqual([1, 2, 1])
  })
  test('where less is of no help it is as it was', () => {
    const auto = new AutoPicture(2)
    expect(play(auto, 600, () => 30)).toEqual([2, 1, 0, 2])
    // Far slower than that, it is tried again.
    expect(play(auto, 30, (step) => [30, 25, 15, 10][step])).toEqual([2, 1])
  })
  test('one slow moment, or a page out of sight, changes nothing', () => {
    const auto = new AutoPicture(3)
    play(auto, 10, () => 60)
    play(auto, 3, () => 30)
    play(auto, 10, () => 60)
    for (let i = 0; i < 50; i++) auto.drew(2)
    expect(auto.step).toBe(3)
  })
  test('it never picks the finest by itself', () => {
    expect(AUTO_STEPS.some((s) => s.sharpness === 'high')).toBe(false)
  })
})
