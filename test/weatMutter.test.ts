import { describe, expect, test } from 'vitest'
import { bagOf, lastsOf, lengthOf, MUTTER, mutterOf, syllablesIn, voiceOf, type Mood } from '@/weat/mutter'
import { GIVER_IDS } from '@/weat/errands'
import LIST from '../public/assets/sounds/sounds.json'

/** So many are recorded, each at least so long (s). */
const SYLLABLES = (LIST.sounds as Record<string, { variants?: number }>)[MUTTER.file].variants ?? 1
const LONG_S = 0.14
const chance = (seed: number) => () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 2 ** 24
const say = (who: string, mood: Mood, n: number, seed = 1) => {
  const rnd = chance(seed)
  return mutterOf(voiceOf(who), mood, n, bagOf(SYLLABLES, rnd), rnd, () => LONG_S)
}
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
/** How high it is as a whole, over many times. */
const highOf = (who: string, mood: Mood) => mean(Array.from({ length: 40 }, (_, i) => mean(say(who, mood, 6, i + 1).map((s) => (s.from + s.to) / 2))))

describe('what people mutter', () => {
  test('each has a voice of their own, always the same', () => {
    expect(voiceOf('staff reeds 1-2')).toEqual(voiceOf('staff reeds 1-2'))
    const all = [...GIVER_IDS.filter((id) => id !== 'reeds'), 'staff reeds 1-0', 'staff reeds 1-1', 'staff reeds 1-2', 'staff reeds 1-3', 'staff reeds 1-4'].map((id) => voiceOf(id))
    expect(new Set(all.map((v) => JSON.stringify(v))).size).toBe(all.length)
    expect(new Set(all.map((v) => v.high.toFixed(2))).size).toBe(all.length)
    expect(voiceOf('staff reeds 1-2', true).high).toBeGreaterThan(voiceOf('staff reeds 1-2').high * 1.15)
  })
  test('it is as long as what is said, in any writing, and never goes on', () => {
    expect(syllablesIn('此处需要你的协助')).toBe(8)
    expect(syllablesIn('Your help is needed here')).toBeGreaterThan(5)
    expect(lengthOf('asks', '此处需要你的协助')).toBeGreaterThan(lengthOf('asks', '好的'))
    for (const mood of ['greets', 'asks', 'refuses', 'thanks'] as const) {
      expect(lastsOf(say('aid', mood, lengthOf(mood)))).toBeGreaterThan(0.3)
      expect(lastsOf(say('aid-downtown', mood, lengthOf(mood, '长'.repeat(200))))).toBeLessThan(3.6)
    }
  })
  test('each tone is its own: a question goes up at its end, a refusal is low and falls', () => {
    const last = (mood: Mood) => mean(Array.from({ length: 40 }, (_, i) => say('costco-gas', mood, 6, i + 1).at(-1)!).map((s) => s.to / s.from))
    expect(last('asks')).toBeGreaterThan(1.1)
    expect(last('refuses')).toBeLessThan(0.95)
    expect(highOf('costco-gas', 'refuses')).toBeLessThan(highOf('costco-gas', 'greets'))
    expect(highOf('costco-gas', 'thanks')).toBeGreaterThan(highOf('costco-gas', 'greets'))
  })
  test('no syllable is heard twice in a row, nor beyond what is recorded of it', () => {
    const draw = bagOf(SYLLABLES, chance(7))
    const drawn = Array.from({ length: 500 }, draw)
    expect(drawn.every((cut, i) => cut !== drawn[i - 1])).toBe(true)
    expect(new Set(drawn).size).toBe(SYLLABLES)
    for (let i = 0; i < 200; i++)
      for (const s of say(i % 2 ? 'aid' : 'aid-downtown', i % 3 ? 'asks' : 'refuses', 11, i + 1)) {
        // (Heard whole, no more of it; and at a pace it still sounds itself at.)
        expect((s.s * (s.from + s.to)) / 2).toBeCloseTo(LONG_S, 6)
        expect(s.from).toBeGreaterThan(0.7)
        expect(s.from).toBeLessThan(1.45)
      }
  })
})
