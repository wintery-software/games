import { beforeEach, describe, expect, it } from 'vitest'

import { nextTip, setTips, TIP_MAX, TIPS, TIPS_MAX, tipsOf } from '@/weat/tips'

describe('the lines the page has', () => {
  beforeEach(() => setTips(TIPS))
  it('tells each of them, and none twice running', () => {
    const told = Array.from({ length: 4000 }, () => nextTip())
    expect(new Set(told)).toEqual(new Set(TIPS))
    expect(told.every((tip, i) => tip !== told[i - 1])).toBe(true)
  })
  it('has no full stops in them, one comma at the most, and each fits a line on a phone held upright', () => {
    expect(TIPS.filter((tip) => /[。,.]|，.*，/.test(tip) || tip.length > 18)).toEqual([])
    expect(tipsOf(TIPS)).toEqual(TIPS)
  })
  it('tells an edited list from then on, be it a single line', () => {
    setTips(['甲', '乙'])
    expect(new Set(Array.from({ length: 50 }, () => nextTip()))).toEqual(new Set(['甲', '乙']))
    setTips(['甲'])
    expect([nextTip(), nextTip()]).toEqual(['甲', '甲'])
  })
})

it('takes a list only with something in each line, no line twice, and none too long', () => {
  expect(tipsOf([' 甲 ', '乙'])).toEqual(['甲', '乙'])
  for (const list of [null, 'x', [], [''], ['  '], [1], ['甲', ' 甲'], ['字'.repeat(TIP_MAX + 1)], ['甲\n乙'], Array.from({ length: TIPS_MAX + 1 }, (_, i) => `${i}`)]) expect(tipsOf(list)).toBe(null)
})
