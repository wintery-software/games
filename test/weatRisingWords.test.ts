import { expect, test } from 'vitest'

import en from '@/i18n/en'
import zhCN from '@/i18n/zh-CN'

// What the loading screen says it does for one who is to be up again (src/i18n/…/rising.ts).

/** How wide it is, in Chinese characters: a letter is half of one. */
const widthOf = (text: string) => [...text].reduce((w, c) => w + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0)
test.each([['zh-CN', zhCN.weat.rising, 16], ['en', en.weat.rising, 26]] as const)('%s: each of them is short, by itself, and there once', (_, rising, most) => {
  const steps: string[] = Object.values(rising)
  expect(steps.filter((step) => widthOf(step) > most || /[，,。.…]/.test(step))).toEqual([])
  expect(new Set(steps).size).toBe(steps.length)
  // (Three of them each time: no one has read them all soon.)
  expect(steps.length).toBeGreaterThanOrEqual(20)
})
