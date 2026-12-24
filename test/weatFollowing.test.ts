import { describe, expect, it } from 'vitest'

import { STICK_STEER_HELD, stickWheel } from '../src/weat/driving'
import { Following } from '../src/weat/following'
import { Turning } from '../src/weat/turning'

const DEG = Math.PI / 180
const DT = 1 / 60
const [UP, LEFT, RIGHT, DOWN] = [0, 90, -90, 180]

/** A player pushed about, and the camera after them. Degrees, leftward positive. */
function walker() {
  const following = new Following()
  following.isOn = true
  const turning = new Turning()
  const seen = { fastest: 0, jump: 0, v: 0 }
  /** So long (s) pushed so far off straight up (null: not at all). The way they go over the ground after it. */
  const go = (s: number, push: number | null | ((t: number) => number), { isHeld = false, keys = 0 } = {}) => {
    let way = 0
    for (let i = 0; i < Math.round(s / DT); i++) {
      const at = typeof push === 'function' ? push(i * DT) : push
      const rad = at === null ? null : at * DEG
      way = turning.at + following.wayOf(rad)
      turning.lead = following.lead(DT, isHeld || turning.isTaken, rad, null)
      turning.step(DT, keys)
      following.went(turning.led, turning.glided)
      const v = turning.led / DT
      seen.fastest = Math.max(seen.fastest, Math.abs(v) / DEG)
      seen.jump = Math.max(seen.jump, Math.abs(v - seen.v) / DEG)
      seen.v = v
    }
    return way / DEG
  }
  return { go, seen, following, turning, at: () => turning.at / DEG }
}

describe('the camera after one who walks', () => {
  it('does not turn as they go straight up', () => {
    const w = walker()
    expect(w.go(5, UP)).toBeCloseTo(UP, 6)
    expect(w.at()).toBe(0)
  })
  it.each([LEFT, RIGHT, 45, -45, 135, -135, 179])('turns once for a key held (%i°), however long, and they go straight on over the ground', (push) => {
    const w = walker()
    w.go(0.1, push)
    for (let i = 0; i < 20; i++) expect(Math.abs(w.go(0.5, push) - push)).toBeLessThan(0.01)
    expect(Math.abs(w.at() - push)).toBeLessThan(1.2)
    // (Then up is where they go already.)
    expect(Math.abs(w.go(2, UP) - push)).toBeLessThan(1.2)
    // And another push, another turn.
    w.go(0.2, null)
    w.go(5, push)
    expect(Math.abs(w.at() - 2 * push)).toBeLessThan(1)
  })
  it.each([UP, 60, RIGHT, -135, DOWN])('does not turn for a thumb trembling at %i°, nor, little by little, round', (at) => {
    const w = walker()
    const trembles = (t: number) => at + 3 * Math.sin(t * 100) + 2 * Math.sin(t * 37)
    w.go(1.5, trembles)
    const was = w.at()
    for (let i = 0; i < 20; i++) {
      w.go(1, trembles)
      expect(Math.abs(w.at() - was)).toBeLessThan(2)
    }
  })
  it.each([30, 90, 240, 400])('goes round with a thumb going round the stick at %i°/s, all the while and as far', (v) => {
    for (const way of [1, -1]) {
      const w = walker()
      let at = 0
      for (let t = 0; t < 720 / v; t += 0.1) {
        const from = t
        const is = w.go(0.1, (s) => way * v * (from + s))
        // (The way they go is the thumb's own.)
        expect(Math.abs(is - way * v * (from + 0.1 - DT))).toBeLessThan(12)
        // (And the camera never stands, nor is far behind it.)
        if (t > 0.3) expect(way * (w.at() - at)).toBeGreaterThan(v * 0.05)
        expect(Math.abs(way * v * (from + 0.1) - w.at())).toBeLessThan(7 + v * 0.12)
        at = w.at()
      }
    }
  })
  it('takes keys changed one for another by rolling a finger as the one they end on', () => {
    const keys = (...each: [number, number][]) => {
      const w = walker()
      for (const [s, push] of each) w.go(s, push)
      return w.at()
    }
    expect(keys([1, UP], [0.05, -45], [1, RIGHT])).toBeCloseTo(-90, 0)
    expect(keys([1, RIGHT], [0.05, -45], [1, UP])).toBeCloseTo(-90, 0)
    expect(keys([1, RIGHT], [0.05, -135], [1, DOWN])).toBeCloseTo(-270, 0)
    // (Turned round, to the right is to the right of the picture there is then.)
    expect(Math.cos((keys([1.5, DOWN], [0.05, -135], [1, RIGHT]) - 90) * DEG)).toBeCloseTo(1, 3)
  })
  it('turns as far as a stick is held aside, and goes on evenly as that slides', () => {
    const w = walker()
    w.go(4, -40)
    expect(Math.abs(w.at() + 40)).toBeLessThan(1.2)
    const held = w.go(DT, -40)
    // Back to the middle: straight on.
    expect(Math.abs(w.go(0.5, (t) => -40 + 80 * t) - held)).toBeLessThan(1.5)
  })
  it('is there at once: it turns in the first frame, and nine tenths of a quarter turn in a quarter of a second', () => {
    const w = walker()
    for (const _ of [0, 1]) {
      const at = w.at()
      w.go(DT, RIGHT)
      expect(at - w.at()).toBeGreaterThan(1)
      w.go(0.25 - DT, RIGHT)
      expect(at - w.at()).toBeGreaterThan(81)
      // (From straight on to aside, with no letting go between, too.)
      w.go(1, UP)
    }
  })
  it('never turns faster than one can follow, and comes to rest with no swinging back', () => {
    const w = walker()
    w.go(1.2, RIGHT)
    w.go(1, null)
    w.go(1, LEFT)
    w.go(3, RIGHT)
    expect(w.seen.fastest).toBeGreaterThan(40)
    expect(w.seen.fastest).toBeLessThan(520)
    const at = w.at()
    w.go(1, null)
    expect(w.at()).toBeCloseTo(at, 1)
  })
  it('keeps still while they aim, and comes after them at once then', () => {
    const w = walker()
    w.go(3, RIGHT, { isHeld: true })
    expect(w.at()).toBe(0)
    w.go(0.25, RIGHT)
    expect(w.at()).toBeLessThan(-80)
  })
  it('is left as the player turns it, until they go on', () => {
    const w = walker()
    w.go(1, null, { keys: 1 })
    w.go(5, null)
    const at = w.at()
    expect(at).toBeGreaterThan(90)
    w.go(5, UP)
    expect(w.at()).toBe(at)
  })
  it('does nothing unless it is asked to', () => {
    const w = walker()
    w.following.isOn = false
    expect(w.go(5, RIGHT)).toBe(RIGHT)
    expect(w.at()).toBe(0)
  })
  it('is told to follow no more, and one who holds a key goes on as they went, until they push anew', () => {
    const w = walker()
    expect(w.go(4, RIGHT)).toBeCloseTo(RIGHT, 0)
    w.following.isOn = false
    expect(Math.abs(w.go(1, RIGHT) - RIGHT)).toBeLessThan(1)
    w.go(DT, null)
    expect(Math.abs(w.go(1, RIGHT) - 2 * RIGHT)).toBeLessThan(1.5)
  })
  it('turns back to north, and one who holds a key goes straight on the while', () => {
    const w = walker()
    w.go(4, RIGHT)
    w.following.isOn = false
    w.turning.face(0)
    for (let i = 0; i < 60; i++) expect(Math.abs(w.go(DT, RIGHT) - RIGHT)).toBeLessThan(3)
    expect(w.at()).toBeCloseTo(0, 6)
    expect(w.go(1, RIGHT)).toBeCloseTo(RIGHT, 6)
  })
  it('has a stick mean what it says again as it moves, with no jump, once it follows no more', () => {
    const w = walker()
    w.go(4, RIGHT)
    w.following.isOn = false
    let was = w.go(DT, RIGHT)
    for (let i = 0; i < 90; i++) {
      const is = w.go(DT, Math.min(-50, -90 + i * 2))
      expect(Math.abs(is - was)).toBeLessThan(10)
      was = is
    }
    expect(Math.abs(was - w.at() + 50)).toBeLessThan(1)
  })
  it('goes to a way asked for from as fast as it turns', () => {
    const w = walker()
    w.go(0.1, RIGHT)
    const was = w.turning.at
    const v = w.turning.led / DT
    expect(Math.abs(v)).toBeGreaterThan(0.8)
    w.turning.lead = null
    w.turning.face(0)
    w.turning.step(DT, 0)
    expect(Math.abs((w.turning.at - was) / DT - v)).toBeLessThan(Math.abs(v) * 0.2)
    for (let i = 0; i < 90; i++) w.turning.step(DT, 0)
    expect(w.turning.at).toBeCloseTo(0, 6)
  })
})

describe('the camera after a car', () => {
  const drive = (facingAt: (t: number) => number, s: number, v = 10) => {
    const following = new Following()
    following.isOn = true
    const turning = new Turning()
    for (let i = 0; i * DT < s; i++) {
      turning.lead = following.lead(DT, turning.isTaken, null, { off: facingAt(i * DT) * DEG - turning.at, v })
      turning.step(DT, 0)
    }
    return turning.at / DEG
  }
  it('has its front straight up, turned any way round', () => {
    for (const to of [90, -90, 170, 200]) expect(Math.abs(drive(() => to, 6) - (to > 180 ? to - 360 : to))).toBeLessThan(1.1)
  })
  it('stays close behind it in a bend', () => {
    expect(Math.abs(drive((t) => 60 * t, 4) - 240)).toBeLessThan(10)
  })
  it('is still while it stands, and nearly so while it only weaves a little', () => {
    expect(drive(() => 90, 3, 0)).toBe(0)
    for (let s = 0.2; s < 5; s += 0.2) expect(Math.abs(drive((t) => 2 * Math.sin(t * 5), s))).toBeLessThan(1.1)
  })
  it('has a stick held aside turn its wheels as far, off its own front', () => {
    const steer = (off: number) => stickWheel({ facing: 1 } as Parameters<typeof stickWheel>[0], Math.sin(1 + off * DEG), Math.cos(1 + off * DEG), 1, STICK_STEER_HELD)
    expect(steer(0)).toMatchObject({ gas: 1, steer: expect.closeTo(0, 9) })
    expect(steer(30).steer).toBeCloseTo(-steer(-30).steer, 9)
    expect(steer(30).steer).toBeGreaterThan(0.3)
    expect(steer(30).steer).toBeLessThan(0.6)
    expect(steer(180).gas).toBe(-1)
  })
})
