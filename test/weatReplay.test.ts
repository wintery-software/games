import * as T from 'three'
import { describe, expect, test } from 'vitest'

import { AFTER_S, Film, paceAt, SHOTS, turnFor } from '@/weat/replay'

const DT = 1 / 60
const at = (x: number) => ({ x, y: 0, z: 0 })
/** One who walks along x at 2 m/s and turns, with an arm that goes up; falls after `s` seconds, and lies. */
function filmed(s = 4) {
  const film = new Film()
  const [me, arm, other] = [new T.Group(), new T.Bone(), new T.Group()]
  me.add(arm)
  const calls: string[] = []
  const effects = film.through({ wound: (n: number) => void calls.push(`wound ${n}`) })
  const models: T.Object3D[] = [me, other]
  let x = 0
  const go = (isUp: boolean) => {
    if (isUp) (x += 2 * DT), (arm.rotation.x += DT)
    me.position.x = x
    me.rotation.y = x / 4
    film.write(DT, models, at(x), at(x), isUp ? 'bat' : null)
  }
  for (let t = 0; t < s; t += DT) go(true)
  effects.wound(9)
  film.falls()
  for (let t = 0; t < 2; t += DT) go(false)
  return { film, me, arm, other, models, effects, calls, x }
}

describe('a fall seen again', () => {
  test('is played from shot to shot, each to its end, once; and again when asked for', () => {
    const { film, x } = filmed()
    expect(film.isKept).toBe(true)
    for (let again = 0; again < 2; again++) {
      const begun: number[] = []
      let last = -Infinity
      film.rewind()
      for (let seen = film.play(DT); seen; seen = film.play(DT)) {
        if (seen.isNew) begun.push(SHOTS.indexOf(seen.shot)), (last = -Infinity)
        // (Forward only, and no jump.)
        expect(seen.me.x).toBeGreaterThanOrEqual(last)
        if (last > 0) expect(seen.me.x - last).toBeLessThan(2 * DT * 1.6)
        last = seen.me.x
        expect(seen.me.x).toBeLessThanOrEqual(x + 1e-6)
      }
      expect(begun).toEqual([0, 1, 2, 3])
      expect(film.isPlaying).toBe(false)
    }
  })
  test('has everyone where they were, and after each picture back where they are', () => {
    const { film, me, arm, other, models, x } = filmed()
    const late = new T.Group()
    models.push(late)
    other.visible = false
    const now = { x: me.position.x, turn: me.rotation.y, arm: arm.rotation.x }
    const seen = film.play(DT)!
    const back = film.pose(models)
    // (The first shot: from 2.2 s before.)
    expect(me.position.x).toBeCloseTo(x - 2.2 * 2, 1)
    expect(me.position.x).toBeCloseTo(seen.me.x, 5)
    expect(me.rotation.y).toBeCloseTo(seen.me.x / 4, 3)
    expect(arm.rotation.x).toBeCloseTo(seen.me.x / 2, 3)
    expect([other.visible, late.visible, seen.held]).toEqual([true, false, 'bat'])
    back()
    expect({ x: me.position.x, turn: me.rotation.y, arm: arm.rotation.x }).toEqual(now)
    expect([other.visible, late.visible]).toEqual([false, true])
  })
  test('what flew about flies again as each shot comes to it, and nothing of now does', () => {
    const { film, effects, calls } = filmed()
    calls.length = 0
    while (film.play(DT)) effects.wound(1)
    expect(calls.filter((c) => c === 'wound 1')).toHaveLength(0)
    expect(calls).toEqual(['wound 9', 'wound 9', 'wound 9', 'wound 9'])
  })
  test('of one who had just come there is as much as there is; of one who is up again, none', () => {
    const { film } = filmed(0.2)
    expect(film.play(DT)!.me.x).toBeLessThan(0.1)
    film.clear()
    expect([film.isKept, film.isPlaying]).toEqual([false, false])
  })
  test('knows whom it shows, for them to be kept as long as it is', () => {
    const { film, other } = filmed()
    expect([film.shows(other), film.shows(new T.Group())]).toEqual([true, false])
    film.clear()
    expect(film.shows(other)).toBe(false)
  })
  test('goes slow about the blow, evenly', () => {
    for (const shot of SHOTS) {
      expect(paceAt(shot, -2)).toBe(shot.pace)
      expect(paceAt(shot, 0)).toBe(shot.slow)
      for (let s = -1; s < AFTER_S; s += 0.01) expect(Math.abs(paceAt(shot, s) - paceAt(shot, s + 0.01))).toBeLessThan(0.05)
    }
  })
  test('is seen from beside what stands before it', () => {
    expect(turnFor(1, () => Infinity)).toBe(1)
    expect(turnFor(1, (turn) => (turn > 1.3 ? Infinity : 2))).toBeCloseTo(1.349, 2)
    expect(turnFor(1, (turn) => 10 - Math.abs(turn - 0.65))).toBeCloseTo(0.651, 2)
  })
})
