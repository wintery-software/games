import { beforeEach, describe, expect, it } from 'vitest'

import { type Locale, LOCALES } from '@/i18n/locales'
import { nextTip, setTips, TIP_MAX, TIPS, TIPS_MAX, tipsOf } from '@/weat/tips'

describe.each(Object.keys(LOCALES) as Locale[])('the lines the page has in %s', (locale) => {
  beforeEach(() => setTips(TIPS))
  it('tells each of them, and none twice running', () => {
    const told = Array.from({ length: 4000 }, () => nextTip(locale))
    expect(new Set(told)).toEqual(new Set(TIPS[locale]))
    expect(told.every((tip, i) => tip !== told[i - 1])).toBe(true)
  })
  it('has no full stops in them, one comma at the most, and each fits a line on a phone held upright', () => {
    expect(TIPS[locale].filter((tip) => /[。.]|[，,].*[，,]/.test(tip) || (locale === 'zh-CN' && /,/.test(tip)) || tip.length > (locale === 'zh-CN' ? 18 : 60))).toEqual([])
    expect(tipsOf(TIPS)).toEqual(TIPS)
  })
  it('tells an edited list from then on, be it a single line', () => {
    setTips({ [locale]: ['甲', '乙'] })
    expect(new Set(Array.from({ length: 50 }, () => nextTip(locale)))).toEqual(new Set(['甲', '乙']))
    setTips({ [locale]: ['甲'] })
    expect([nextTip(locale), nextTip(locale)]).toEqual(['甲', '甲'])
  })
})

it('takes a list only with something in each line, no line twice, and none too long', () => {
  expect(tipsOf({ 'zh-CN': [' 甲 ', '乙'] })).toEqual({ 'zh-CN': ['甲', '乙'] })
  for (const list of [null, 'x', [], [''], ['  '], [1], ['甲', ' 甲'], ['字'.repeat(TIP_MAX['zh-CN'] + 1)], ['甲\n乙'], Array.from({ length: TIPS_MAX + 1 }, (_, i) => `${i}`)]) expect(tipsOf({ 'zh-CN': list })).toBe(null)
  for (const lists of [null, 'x', {}, { 'zh-CN': ['甲'], en: [] }, { xx: ['x'] }]) expect(tipsOf(lists)).toBe(null)
})
it('takes a list of before there were languages for a Chinese one', () => {
  expect(tipsOf(['甲'])).toEqual({ 'zh-CN': ['甲'] })
})
it('tells the page’s own lines in a language no list was edited in', () => {
  setTips({ 'zh-CN': ['甲'] })
  expect([nextTip('zh-CN'), TIPS.en.includes(nextTip('en'))]).toEqual(['甲', true])
})
