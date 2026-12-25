import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { AUTOMATIC, clockText, currencyText, dateText, dayOf, dayText, type Formats, formatsFrom, formatsIn, formatsText, lastsText, momentText, numberText, percentText, shortText, timeText, usdText } from '@/shared/formats'

const as = (formats: Partial<Formats>): Formats => ({ ...AUTOMATIC, ...formats })
/** 2026-12-24 15:04:05.678 UTC. */
const AT = Date.UTC(2026, 11, 24, 15, 4, 5, 678)
const of = (formats: Partial<Formats>) => ({ zone: 'UTC', formats: as(formats) })

describe('numbers', () => {
  it('are written as chosen, else as the region has them', () => {
    const N = 1234567.891
    expect((['comma', 'dot', 'space', 'apostrophe', 'none'] as const).map((number) => numberText(N, 2, 0, as({ number })))).toEqual(['1,234,567.89', '1.234.567,89', '1\u00a0234\u00a0567,89', "1'234'567.89", '1234567.89'])
    expect(numberText(N, 2, 0, as({ region: 'de-DE' }))).toBe('1.234.567,89')
    expect(numberText(N, 2, 0, as({ region: 'de-DE', number: 'comma' }))).toBe('1,234,567.89')
  })
  it('have no more decimals than asked, and none that say nothing', () => {
    expect([numberText(3), numberText(3.456), numberText(3.4, 1, 1), numberText(3, 1, 1), numberText(-0.001), numberText(0.5, 0)]).toEqual(['3', '3.46', '3.4', '3.0', '0', '1'])
    expect([percentText(0.1234), percentText(0.5)]).toEqual(['12.3%', '50%'])
    expect([999, 12_345, 1_234_567, 2_500_000_000].map(shortText)).toEqual(['999', '12.3K', '1.23M', '2.5B'])
  })
})

describe('money', () => {
  it('has its sign where that goes', () => {
    const told = (formats: Partial<Formats>) => usdText(1234.5, undefined, as(formats))
    expect([told({}), told({ currency: 'after' }), told({ currency: 'code' }), told({ region: 'de-DE' }), told({ region: 'de-DE', currency: 'before' })]).toEqual(['$1,234.50', '1,234.50\u00a0$', 'USD\u00a01,234.50', '1.234,50\u00a0$', '$1.234,50'])
  })
  it('tells what is less than a cent as that, and what is below none', () => {
    expect([usdText(0), usdText(0.004), usdText(0.0041, 4), usdText(-3), usdText(20, 0)]).toEqual(['$0.00', '< $0.01', '$0.0041', '-$3.00', '$20'])
    expect(currencyText('1.2M', { isBelow: true, formats: as({ currency: 'code' }) })).toBe('-USD\u00a01.2M')
  })
})

describe('dates and times', () => {
  it('are in the order chosen, else in the region’s', () => {
    expect((['y-m-d', 'y/m/d', 'm/d/y', 'd/m/y', 'd.m.y', 'words'] as const).map((date) => dateText(AT, of({ date })))).toEqual(['2026-12-24', '2026/12/24', '12/24/2026', '24/12/2026', '24.12.2026', '2026年12月24日'])
    expect((['y-m-d', 'm/d/y', 'd/m/y', 'd.m.y', 'words'] as const).map((date) => dayText(AT, of({ date })))).toEqual(['12-24', '12/24', '24/12', '24.12.', '12月24日'])
    expect([dateText(AT, of({ region: 'en-GB' })), dateText(AT, of({ region: 'zh-CN' })), dateText(AT, of({ region: 'en-US' }))]).toEqual(['24/12/2026', '2026/12/24', '12/24/2026'])
    expect(dayOf('2026-01-02')).toBe('1/2')
  })
  it('are to twelve or to twenty-four', () => {
    expect([timeText(AT, 'minute', of({ hours: '24' })), timeText(AT, 'millisecond', of({ hours: '24' })), timeText(AT, 'second', of({ hours: '12' }))]).toEqual(['15:04', '15:04:05.678', '下午3:04:05'])
    expect([timeText(AT, 'minute', of({ region: 'en-GB' })), timeText(AT, 'minute', of({ region: 'en-US' }))]).toEqual(['15:04', '下午3:04'])
    expect(timeText(Date.UTC(2026, 0, 1), 'minute', of({ hours: '24' }))).toBe('00:00')
    expect(momentText(AT, 'minute', of({ region: 'zh-CN' }))).toBe('2026/12/24 15:04')
    expect(clockText(540)).toBe('上午9:00')
  })
  it('are counted down as a clock does', () => {
    expect([0, 5, 65.2, 3665, 90_061].map(lastsText)).toEqual(['0:00', '0:05', '1:06', '1:01:05', '1 d 01:01:01'])
  })
})

describe('what is kept', () => {
  it('is what there is to choose, nothing else', () => {
    expect(formatsIn({ region: 'de-DE', date: 'x', hours: 12, other: 1 })).toEqual(as({ region: 'de-DE' }))
    expect([formatsText(AUTOMATIC), formatsFrom(null), formatsFrom('{')]).toEqual([null, AUTOMATIC, AUTOMATIC])
    const chosen = as({ date: 'd.m.y', currency: 'after' })
    expect(formatsFrom(formatsText(chosen))).toEqual(chosen)
  })
})

/** What reckons with a clock, or asks the browser what it is; and code that is not ours. */
const APART = [/^src\/shared\/formats\.ts$/, /^src\/components\/reportFacts\.ts$/, /^src\/components\/liquid-glass\//, /^src\/components\/ui\//]
it('nothing is written in another way than by formats.ts', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).map((f) => `src/${f.replaceAll('\\', '/')}`)
  const other = files
    .filter((f) => /\.(ts|tsx|astro)$/.test(f) && !APART.some((a) => a.test(f)))
    .filter((f) => /\.toLocale(Date|Time)?String\(|new Intl\.(DateTime|Number|RelativeTime)Format/.test(readFileSync(f, 'utf8')))
  expect(other).toEqual([])
})
