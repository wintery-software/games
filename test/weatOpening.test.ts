import { describe, expect, it } from 'vitest'

import en from '../src/i18n/en'
import zhCN from '../src/i18n/zh-CN'
import { CAPTIONS, captionAt, captionShown, darkAt, DIP_S, eyeAt, OPENING_S, sceneAt, SCENES } from '../src/weat/opening'

/** How much there is to read: a character of Chinese, and a word in Latin letters as two. */
const lengthOf = (line: string) => line.replace(/[A-Za-z0-9.]+/g, '字字').replace(/[ ，、]/g, '').length
const said = { zh: zhCN.weat.opening.captions, en: en.weat.opening.captions }

describe('the opening', () => {
  it('goes from one scene into the next with no gap, in the dark', () => {
    expect(SCENES[0].from).toBe(0)
    SCENES.slice(1).forEach((scene, i) => expect(scene.from).toBe(SCENES[i].to))
    for (const { from, to } of SCENES) {
      expect(darkAt(from)).toBe(1)
      expect(darkAt((from + to) / 2)).toBe(0)
      expect(darkAt(to - 0.001)).toBeGreaterThan(0.99)
    }
    expect(sceneAt(OPENING_S + 1)).toBe(SCENES.length - 1)
  })

  it('says one thing at a time, each all within the light of one scene', () => {
    CAPTIONS.slice(1).forEach((c, i) => expect(c.from).toBeGreaterThanOrEqual(CAPTIONS[i].to))
    for (const { key, from, to } of CAPTIONS) {
      const scene = SCENES[sceneAt(from)]
      expect(from, key).toBeGreaterThanOrEqual(scene.from + DIP_S)
      expect(to, key).toBeLessThanOrEqual(scene.to - DIP_S)
      expect(captionAt((from + to) / 2)).toBe(key)
      expect(captionShown((from + to) / 2)).toBe(1)
    }
    expect(captionShown(0)).toBe(0)
  })

  it('leaves the time to read each, in either language', () => {
    expect(Object.keys(said.zh)).toEqual(CAPTIONS.map((c) => c.key))
    for (const { key, from, to } of CAPTIONS) {
      expect(lengthOf(said.zh[key]) / (to - from), key).toBeLessThan(8)
      expect(said.en[key].length / (to - from), key).toBeLessThan(21)
    }
  })

  it('keeps the names as they are written, and ends no line with a stop', () => {
    for (const of of Object.values(said)) {
      const all = Object.values(of)
      for (const name of ['ClosedAI', 'Cathropic', 'Doodle', 'AGI', 'The Creator 1.0']) expect(all.some((line) => line.includes(name)), name).toBe(true)
      for (const line of all) expect(line).not.toMatch(/[。.，,]$/)
    }
  })

  it('glides from the one place to the other, never back', () => {
    for (const { eyes } of SCENES) {
      expect(eyeAt(eyes, 0)).toEqual(eyes[0])
      expect(eyeAt(eyes, 1).x).toBeCloseTo(eyes[1].x)
      let last = 0
      for (let k = 0.1; k <= 1; k += 0.1) {
        const e = eyeAt(eyes, k)
        const gone = Math.hypot(e.x - eyes[0].x, e.z - eyes[0].z)
        expect(gone).toBeGreaterThan(last)
        last = gone
      }
    }
  })
})
