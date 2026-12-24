// Weat's sound engine (src/weat/audio): how each sound is listed, what gives way of too many, and that what is told ahead is one by when it is heard.

import { describe, expect, test } from 'vitest'
import { DEFAULTS, loadSettings, SOUND_KINDS } from '@/shared/settings'
import { restAt } from '@/weat/audio/once'
import { GUNS } from '@/weat/guns'
import { Lately, leastOf } from '@/weat/mixer'
import { LOOPS, ROWS, WAYS } from '@/weat/sound'
import { REST_STEP_S, restOf } from '@/weat/take'

describe('the list of sounds', () => {
  test('has each of a kind that has a volume, and every kind has sounds', () => {
    const kinds = [...Object.values(WAYS), ...Object.values(LOOPS), ...Object.values(ROWS)].map((w) => w.kind)
    expect(new Set(kinds)).toEqual(new Set(SOUND_KINDS))
  })
  test('has what a gun does heard each time, as fast as the fastest fires', () => {
    const fastestMs = Math.min(...Object.values(GUNS).map((g) => g.everyS)) * 1000
    for (const [name, way] of Object.entries(WAYS)) if (/^(gun-(?!empty)|act-|case-|shell-)/.test(name)) expect(way.apartMs, name).toBeLessThan(fastestMs)
  })
  test('has what must be heard matter more than a step or a case', () => {
    for (const must of ['gun-ar15', 'hurt', 'blast', 'horn-german', 'robot-alert'] as const) for (const besides of ['step-stone', 'case-hard', 'bird-jay'] as const) expect(WAYS[must].rank!, must).toBeGreaterThan(WAYS[besides].rank!)
  })
})

describe('one told ahead', () => {
  const one = (at: number) => ({ x: 0, y: 0, z: 0, at, who: 'a' })
  test('is the same as another only if they are heard together, whichever is told first', () => {
    const lately = new Lately()
    expect([500, 100, 130, 480, 560].map((at) => lately.isNew('case', one(at), 30))).toEqual([true, true, true, false, true])
  })
})

describe('what is still to come of a sound', () => {
  const RATE = 44100
  const shot = Float32Array.from({ length: RATE }, (_, i) => Math.sin(i) * Math.exp((-12 * i) / RATE))
  test('grows less as it dies away, and is nothing after its end', () => {
    const rest = restOf(shot, RATE)
    expect(rest).toHaveLength(Math.ceil(1 / REST_STEP_S))
    expect(rest[0]).toBe(1)
    for (let i = 1; i < rest.length; i++) expect(rest[i]).toBeLessThanOrEqual(rest[i - 1])
    expect([restAt(rest, -0.1), restAt(rest, 0), restAt(rest, 5)]).toEqual([1, 1, 0])
    expect(restAt(rest, 0.5)).toBeLessThan(0.01)
  })
  test('of one that begins softly is as loud as it still becomes', () => {
    expect(restOf(shot.slice().reverse(), RATE).slice(0, 18).every((v) => v === 1)).toBe(true)
  })
  test('has the end of a shot give way to a step', () => {
    const rest = restOf(shot, RATE)
    const [old, step] = [{ loud: 0.5 * restAt(rest, 0.8), rank: 4 }, { loud: 0.04, rank: 1 }]
    expect(leastOf([old], step)).toBe(old)
  })
})

describe('the volumes of the kinds', () => {
  test('are all full until they are set, and what is no volume is full', () => {
    const kept = new Map<string, string>()
    const was = globalThis.localStorage
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) } })
    expect(loadSettings().soundVolumes).toEqual(DEFAULTS.soundVolumes)
    kept.set('games:settings', JSON.stringify({ soundVolumes: { guns: 40, cars: 0, talk: 900 } }))
    expect(loadSettings().soundVolumes).toEqual({ ...DEFAULTS.soundVolumes, guns: 40, cars: 0 })
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: was })
  })
})
