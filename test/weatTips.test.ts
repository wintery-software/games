import { expect, it } from 'vitest'

import { nextTip, TIPS } from '@/weat/tips'

it('tells each of the tips, and none twice running', () => {
  const told = Array.from({ length: 2000 }, () => nextTip())
  expect(new Set(told)).toEqual(new Set(TIPS))
  expect(told.every((tip, i) => tip !== told[i - 1])).toBe(true)
})
it('has no commas nor full stops in them', () => {
  expect(TIPS.filter((tip) => /[，。,.]/.test(tip))).toEqual([])
})
