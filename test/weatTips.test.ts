import { beforeEach, describe, expect, it } from 'vitest'

import { ALL_LOCALES } from '@/i18n/locales'
import { grumblesOf, isTip, nextTip, OTHER_LOCALES, PAGE_TIPS, readTips, ROLES, type Said, SAID, setTips, TIP_MAX, TIPS, TIPS_MAX, tipEditsOf, tipsOf, tipsWith, toldOf } from '@/weat/tips'

const saidOf = (text: string) => Object.fromEntries(OTHER_LOCALES.map((l) => [l, `${l} ${text}`])) as Said
const synced = (...texts: string[]) => texts.map((text) => ({ text, isSynced: true }))

describe.each(ALL_LOCALES)('the lines the page has in %s', (locale) => {
  beforeEach(() => setTips({}))
  it('tells each of them, and none twice running', () => {
    const told = Array.from({ length: 4000 }, () => nextTip(locale))
    expect(new Set(told)).toEqual(new Set(TIPS[locale]))
    expect(told.every((tip, i) => tip !== told[i - 1])).toBe(true)
  })
  it('has no full stops in them, one comma at the most, and each fits a line on a phone held upright', () => {
    expect(TIPS[locale].filter((tip) => !isTip(tip, locale) || /[。.]|[，,、].*[，,、]/.test(tip) || tip.length > (locale === 'zh-CN' ? 20 : 60))).toEqual([])
    expect(new Set(TIPS[locale]).size).toBe(TIPS[locale].length)
  })
  it('tells an edited list from then on, be it a single line, and its own while that is empty', () => {
    setTips({ [locale]: ['甲', '乙'] })
    expect(new Set(Array.from({ length: 50 }, () => nextTip(locale)))).toEqual(new Set(['甲', '乙']))
    setTips({ [locale]: ['甲'] })
    expect([nextTip(locale), nextTip(locale)]).toEqual(['甲', '甲'])
    setTips({ [locale]: [] })
    expect(TIPS[locale]).toContain(nextTip(locale))
  })
})

it('tells a synced line in every language, one that is not in Chinese alone, and one of a language’s own there', () => {
  const told = toldOf({ source: [...synced('甲', '乙'), { text: '丙', isSynced: false }], own: { en: ['Mine', 'en 甲'] } }, (text) => (text === '乙' ? undefined : saidOf(text)))
  expect(told['zh-CN']).toEqual(['甲', '乙', '丙'])
  // (乙 is not translated yet: not told, nor told in Chinese.)
  expect(told.en).toEqual(['Mine', 'en 甲'])
  expect(told.ja).toEqual(['ja 甲'])
  const alone = PAGE_TIPS.source.filter((tip) => !tip.isSynced)
  expect(TIPS.ko.length).toBe(TIPS['zh-CN'].length - alone.length)
})

it('takes a list only with something in each line, no line twice, and none too long', () => {
  expect(tipsOf({ source: [{ text: ' 甲 ', isSynced: true }, { text: '乙' }], own: { en: [' A '], ja: [] } })).toEqual({ source: [{ text: '甲', isSynced: true }, { text: '乙', isSynced: false }], own: { en: ['A'] } })
  for (const texts of [[], [''], ['  '], [1], ['甲', ' 甲'], ['字'.repeat(TIP_MAX['zh-CN'] + 1)], ['甲\n乙'], Array.from({ length: TIPS_MAX + 1 }, (_, i) => `${i}`)]) expect(tipsOf({ source: texts.map((text) => ({ text, isSynced: true })), own: {} })).toBe(null)
  for (const v of [null, 'x', [], {}, { source: synced('甲') }, { source: ['甲'], own: {} }, { source: synced('甲'), own: { xx: ['x'] } }, { source: synced('甲'), own: { 'zh-CN': ['乙'] } }, { source: synced('甲'), own: { en: [''] } }]) expect(tipsOf(v)).toBe(null)
})

it('reads what was kept before only the edits were: synced, but for what is only funny in Chinese', () => {
  const alone = PAGE_TIPS.source.find((tip) => !tip.isSynced)!.text
  const muttered = PAGE_TIPS.source.filter((tip) => tip.by)
  expect(readTips(['甲', alone])).toEqual({ source: [{ text: '甲', isSynced: true }, { text: alone, isSynced: false, base: alone }, ...muttered], own: {} })
  expect(readTips({ 'zh-CN': ['甲'], en: ['A'] })).toEqual({ source: [...synced('甲'), ...muttered], own: { en: ['A'] } })
  expect(readTips({ en: ['A'] })).toEqual({ ...PAGE_TIPS, own: { en: ['A'] } })
  // (The very list there is by default is no edit at all.)
  expect(tipEditsOf(readTips({ 'zh-CN': TIPS['zh-CN'] })!)).toEqual({ changed: {}, added: [], own: {} })
})

describe('of the lines by default', () => {
  const [first, second, third] = PAGE_TIPS.source
  const rest = PAGE_TIPS.source.slice(3)
  const edited = { source: [{ ...first, text: '甲' }, { ...third, isSynced: !third.isSynced }, ...rest, { text: '乙', isSynced: true }], own: { en: ['A'] } }
  const edits = tipEditsOf(edited)
  it('only what is not so any more is kept, and all is there again by it', () => {
    expect(tipEditsOf(PAGE_TIPS)).toEqual({ changed: {}, added: [], own: {} })
    expect(edits).toEqual({
      changed: { [first.text]: { text: '甲', isSynced: first.isSynced }, [second.text]: null, [third.text]: { text: third.text, isSynced: !third.isSynced } },
      added: [{ text: '乙', isSynced: true }],
      own: { en: ['A'] },
    })
    expect(readTips(JSON.parse(JSON.stringify(edits)))).toEqual({ source: [{ text: '乙', isSynced: true }, ...edited.source.slice(0, -1)], own: { en: ['A'] } })
  })
  it('one written anew is that one, and nothing is kept of it', () => {
    expect(tipEditsOf({ ...PAGE_TIPS, source: PAGE_TIPS.source.map(({ base: _, ...tip }) => tip) }).changed).toEqual({})
  })
  it('one that is no longer there by default stays as it was made, and one that is by now is there once', () => {
    const { source } = tipsWith({ changed: { 'gone since': { text: '丙', isSynced: true }, 'gone too': null }, added: [{ text: first.text, isSynced: false }], own: {} })
    expect(source).toEqual([{ text: '丙', isSynced: true }, ...PAGE_TIPS.source])
  })
})

it('has a whole translation of each of its lines that is synced', () => {
  expect(PAGE_TIPS.source.filter((tip) => tip.isSynced).map((tip) => tip.text)).toEqual([...SAID.keys()])
})

describe('what those who serve mutter', () => {
  const page = grumblesOf(PAGE_TIPS, (text) => SAID.get(text))
  it('is several lines each in Chinese and English, as short as the guide’s, none of them told by two', () => {
    for (const by of ROLES)
      for (const locale of ['zh-CN', 'en'] as const) {
        expect(page[by][locale].length).toBeGreaterThanOrEqual(8)
        expect(page[by][locale].filter((line) => !isTip(line, locale) || /[。.]|[，,].*[，,]/.test(line) || line.length > (locale === 'zh-CN' ? 20 : 70))).toEqual([])
      }
    const all = ROLES.flatMap((by) => page[by]['zh-CN'])
    expect(new Set([...all, ...TIPS['zh-CN']]).size).toBe(all.length + TIPS['zh-CN'].length)
  })
  it('is kept in the guide’s list, and told apart from it', () => {
    const tips = tipsOf({ source: [...synced('甲'), { text: '乙', isSynced: true, by: 'doctor' }], own: { en: ['Mine'] } })!
    expect(toldOf(tips, saidOf)).toMatchObject({ 'zh-CN': ['甲'], en: ['Mine', 'en 甲'] })
    expect(grumblesOf(tips, (text) => SAID.get(text) ?? saidOf(text))).toMatchObject({ doctor: { 'zh-CN': ['乙'], en: ['en 乙'] }, clerk: { 'zh-CN': [] } })
    expect(tipsOf({ source: [{ text: '乙', isSynced: true, by: 'nobody' }], own: {} })).toBe(null)
  })
})
