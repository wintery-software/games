// Weat's sounds: the files are those of their list, each the code plays is among them, and any file put in the place of another plays as it should (src/weat/take.ts).

import { existsSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { ENGINES, MOTOR } from '@/weat/engine'
import { MUTTER } from '@/weat/mutter'
import { type Entry, filesOf } from '@/weat/recordings'
import { LOOPS, ROWS, WAYS } from '@/weat/sound'
import { boundsOf, hzOf, levelOf, loopOf, roundOf } from '@/weat/take'
import LIST from '../public/assets/sounds/sounds.json'

const HOME = 'public/assets/sounds'
const sounds = LIST.sounds as Record<string, Entry>

describe('the files', () => {
  test('are those of the list, none missing and none more; and none lie where they were', () => {
    const there = readdirSync(HOME, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/^(README\.md|sounds\.json)$/.test(f.name)).map((f) => `${f.parentPath}/${f.name}`.slice(HOME.length + 1))
    expect(there.sort()).toEqual(Object.entries(sounds).flatMap(([id, s]) => filesOf(id, s)).sort())
    // (A new sound goes into public/assets/sounds, with what it is in sounds.json.)
    expect(existsSync('public/sounds/weat')).toBe(false)
  })
  test('are those the code plays, all of them', () => {
    const turning = [MOTOR, ...Object.values(ENGINES).flatMap((e) => [e.idle, e.run])]
    const played = new Set([...Object.values(WAYS), ...Object.values(ROWS), ...Object.values(LOOPS), ...turning, MUTTER].map((w) => w.file))
    // (One whose file is yet to be made is listed as wanted.)
    expect([...played].sort()).toEqual([...Object.keys(sounds), ...Object.keys(LIST.wanted)].sort())
    const [rounds, pieces] = [Object.values(ROWS).filter((r) => !r.everyS), Object.values(ROWS).filter((r) => r.everyS)]
    for (const { file } of [...Object.values(LOOPS), ...rounds, ...turning]) expect(file).toMatch(/-loop$/), sounds[file] && expect(sounds[file].loop, file).toBe(true)
    for (const { file, hz } of turning) expect(sounds[file].hz, file).toBe(hz)
    for (const { file } of [...Object.values(WAYS), ...pieces]) expect(sounds[file]?.loop, file).toBeFalsy()
    // (Each as long as it is until the next: made to follow on itself.)
    for (const { file, everyS } of pieces) expect(Math.abs(sounds[file].seconds - everyS!), file).toBeLessThan(0.05)
  })
})

describe('any recording', () => {
  const RATE = 44100
  const chance = (seed: number) => () => (((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 2 ** 24) * 2 - 1
  /** Something like rain. */
  const noise = (s: number, seed = 1) => {
    const rnd = chance(seed)
    let y = 0
    return Float32Array.from({ length: Math.round(s * RATE) }, () => (y += (rnd() - y) * 0.2))
  }
  const tone = (s: number, hz: number) => Float32Array.from({ length: Math.round(s * RATE) }, (_, i) => [1, 2, 3, 5].reduce((v, n) => v + Math.sin((i / RATE) * Math.PI * 2 * hz * n) / n, 0) * 0.2)

  test('begins and ends where it is heard, however much of nothing is round it', () => {
    const x = new Float32Array(RATE)
    x.fill(0.3, 4000, 9000)
    const [from, to] = boundsOf(x, RATE)
    expect(from).toBeGreaterThan(3500)
    expect(from).toBeLessThanOrEqual(4000)
    expect(to).toBe(9000)
    expect(boundsOf(new Float32Array(100), RATE)).toEqual([0, 0])
    expect(levelOf(x.subarray(from, to), RATE)).toBeCloseTo(0.3, 2)
  })
  test('made to go round, with a little over at each end, goes round as it was made to, unchanged', () => {
    const round = noise(4)
    const spare = RATE / 2
    const x = Float32Array.from({ length: round.length + 2 * spare }, (_, i) => round[(i - spare + round.length) % round.length])
    const { loop, alike } = loopOf(x, RATE)
    expect(alike).toBeGreaterThan(0.999)
    expect(loop.length).toBe(round.length)
    const at = round.findIndex((v, i) => v === loop[0] && round[(i + 1) % round.length] === loop[1])
    expect(at).toBeGreaterThanOrEqual(0)
    expect(loop.reduce((most, v, i) => Math.max(most, Math.abs(v - round[(at + i) % round.length])), 0)).toBeLessThan(1e-5)
  })
  test('made to go round whole does so just as it is; with an encoder\'s nothing left round it, as any other', () => {
    const x = noise(4)
    expect(roundOf(x, RATE, 4)).toBe(x)
    const padded = new Float32Array(x.length + 1700)
    padded.set(x, 1100)
    expect(roundOf(padded, RATE, 4).length).toBeLessThan(x.length)
    expect(roundOf(padded, RATE, 4).every((v) => v === v)).toBe(true)
  })
  test('of any other kind goes round without a seam, as loud where its ends meet', () => {
    for (const x of [noise(5, 3), tone(5, 40.3)]) {
      const { loop } = loopOf(x, RATE)
      expect(loop.length / RATE).toBeGreaterThan(3)
      const steps = Array.from(loop, (v, i) => Math.abs(v - loop[(i || loop.length) - 1]))
      expect(steps[0]).toBeLessThanOrEqual(steps.slice(1).reduce((a, b) => Math.max(a, b)) * 1.05)
      const lap = levelOf(loop.subarray(loop.length - RATE / 4), RATE, true)
      expect(lap / levelOf(loop, RATE, true)).toBeGreaterThan(0.85)
      expect(lap / levelOf(loop, RATE, true)).toBeLessThan(1.15)
    }
  })
  test("tells how fast an engine in it turns, near what is told; and nothing of what has no pitch", () => {
    expect(hzOf(tone(4, 33), RATE, 28)).toBeCloseTo(33, 0)
    expect(hzOf(tone(4, 28.05), RATE, 28)).toBe(28)
    // (A little off is told too, or two of one engine beat against each other.)
    expect(hzOf(tone(4, 28.5), RATE, 28)).toBeCloseTo(28.5, 1)
    expect(hzOf(noise(4), RATE, 28)).toBeNull()
  })
})
