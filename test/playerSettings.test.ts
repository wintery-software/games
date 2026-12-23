// The player's settings kept in the browser (src/shared/settings.ts): the look is plain until the player chooses; how loud the sound is.

import { beforeEach, describe, expect, test } from 'vitest'

import { loadSettings, saveSettings } from '@/shared/settings'

const kept = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
  clear: () => kept.clear(),
  key: (i: number) => [...kept.keys()][i] ?? null,
  get length() {
    return kept.size
  },
} as Storage

describe('the look', () => {
  beforeEach(() => kept.clear())

  test('plain before the player chooses', () => {
    expect(loadSettings().look).toBe('plain')
  })

  test('the glass the settings kept before is not a choice', () => {
    kept.set('games:settings', JSON.stringify({ look: 'glass', music: false }))
    expect(loadSettings()).toMatchObject({ look: 'plain', music: false })
  })

  test('the look chosen is kept', () => {
    saveSettings({ ...loadSettings(), look: 'glass' })
    expect(loadSettings().look).toBe('glass')
    expect(JSON.parse(kept.get('games:settings')!)).not.toHaveProperty('look')
  })
})

describe('how loud the sound is', () => {
  beforeEach(() => kept.clear())

  test('full until it is set, and kept as set', () => {
    expect(loadSettings()).toMatchObject({ musicVolume: 100, effectsVolume: 100 })
    saveSettings({ ...loadSettings(), effectsVolume: 40, musicVolume: 1 })
    expect(loadSettings()).toMatchObject({ musicVolume: 1, effectsVolume: 40 })
  })

  test('what is kept wrongly is full', () => {
    kept.set('games:settings', JSON.stringify({ musicVolume: 'loud', effectsVolume: 400 }))
    expect(loadSettings()).toMatchObject({ musicVolume: 100, effectsVolume: 100 })
  })
})
