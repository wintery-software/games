// Luck by its rules (src/weat/luck.ts), and the formulas and festivals some go by.

import { describe, expect, test } from 'vitest'

import { festivalOn, FESTIVAL_KEYS } from '@/weat/festivals'
import { formulaOf } from '@/weat/formula'
import { chanceOf } from '@/weat/forge'
import { tryForge } from '@/weat/forgeTry'
import { FIRST_POLICY, isLuckSet, luckAhead, luckBy, moonAt, type LuckFacts, type LuckPolicy, type LuckRule, type RuleKind, type RuleOf, variablesNow } from '@/weat/luck'
import { policyFrom } from '@/weat/luckPolicy'
import { clockAt } from '@/weat/sun'
import { FAIR, forecastFrom, sampleOf } from '@/weat/weather'

/** Christmas Day of 2026 there, a Friday, at 21:05. */
const NIGHT = Date.parse('2026-12-25T21:05:00-08:00')
const HOUR_MS = 3600_000
const facts = (more: Partial<LuckFacts> = {}): LuckFacts => ({ at: NIGHT, weather: FAIR, online: 3, killsToday: 40, ...more })
let ids = 0
const rule = <K extends RuleKind>(kind: K, own: Omit<RuleOf<K>, 'id' | 'name' | 'isOn' | 'join' | 'kind'>, more: Partial<Pick<LuckRule, 'id' | 'isOn' | 'join'>> = {}) => ({ id: `r${ids++}`, name: '', isOn: true, join: 'add', kind, ...own, ...more }) as unknown as LuckRule
const policy = (...rules: LuckRule[]): LuckPolicy => ({ rules, low: -50, high: 50 })
const luck = (rules: LuckRule[], more?: Partial<LuckFacts>) => luckBy(policy(...rules), facts(more)).luck

describe('a formula', () => {
  const NAMES = new Set(['a', 'b'])
  const come = (text: string) => {
    const f = formulaOf(text, NAMES)
    return 'error' in f ? f.error.what : f.run({ a: 3, b: -2 })
  }
  test('is reckoned as it is written', () => {
    const all: [string, number][] = [
      ['1 + 2 * 3', 7], ['(1 + 2) * 3', 9], ['-a + 1', -2], ['2 ^ 3 ^ 2', 512], ['-2 ^ 2', -4], ['10 - 4 - 3', 3], ['a > 2 ? 5 : 1', 5], ['a > 2 && b > 0', 0], ['!b || 0', 0], ['a = 3', 1], ['a != 3', 0],
      ['min(a, b, 7)', -2], ['clamp(20, 0, 10)', 10], ['if(b < 0, 1, 2)', 1], ['mod(-1, 12)', 11], ['a ? b ? 1 : 2 : 3', 1], ['.5 * 4', 2],
      // (As a Chinese keyboard types it.)
      ['（a＋1）×2', 8], ['max（a，5）', 5], ['a ≥ 3', 1],
    ]
    for (const [text, value] of all) expect(come(text), text).toBe(value)
  })
  test('says what is wrong with it', () => {
    const all: [string, string][] = [['', 'none'], ['1 +', 'end'], ['1 2', 'extra'], ['c + 1', 'name'], ['foo(1)', 'function'], ['10%', 'percent'], ['a & b', 'sign'], ['clamp(1)', 'counts'], ['(1', 'end'], [')', 'extra'], ['('.repeat(150), 'long'], ['1+'.repeat(150), 'long'], ['-'.repeat(150), 'long']]
    for (const [text, what] of all) expect(come(text), text).toBe(what)
    expect(formulaOf('1 + ＠', NAMES)).toEqual({ error: { at: 4, what: 'sign', word: '＠' } })
  })
  test('is never code', () => {
    for (const text of ['constructor', 'a.b', 'a["b"]', 'globalThis', 'toString()', '__proto__', '`a`', 'a => a', 'constructor()']) expect(typeof come(text), text).toBe('string')
  })
})

test('festivals fall on their days', () => {
  const days = (year: number) => Object.fromEntries(FESTIVAL_KEYS.map((f) => [f, festivalOn(f, year)]))
  expect(days(2026)).toMatchObject({ easter: 405, memorial: 525, labor: 907, thanksgiving: 1126, blackFriday: 1127, springEve: 216, spring: 217, lantern: 303, qingming: 405, dragonBoat: 619, qixi: 819, midAutumn: 925 })
  expect(days(2027)).toMatchObject({ easter: 328, memorial: 531, labor: 906, thanksgiving: 1125, springEve: 205, spring: 206, lantern: 220, qingming: 405, midAutumn: 915 })
  expect(festivalOn('spring', 2050)).toBeNull()
})

describe('luck', () => {
  test('goes a little either way until it is set, another every few hours', () => {
    const all = Array.from({ length: 1000 }, (_, i) => luckBy(FIRST_POLICY, facts({ at: NIGHT + i * 6 * HOUR_MS })).luck)
    expect([Math.min(...all), Math.max(...all)]).toEqual([-0.1, 0.1])
    expect(Math.abs(all.reduce((a, b) => a + b, 0) / all.length)).toBeLessThan(0.01)
    for (const v of all) expect(isLuckSet(v)).toBe(true)
    for (const v of [0.51, -0.6, 0.123, '0.1', undefined, NaN]) expect(isLuckSet(v), `${v}`).toBe(false)
    expect(policyFrom(FIRST_POLICY)).toEqual(FIRST_POLICY)
  })
  test('goes by the day, the weather and the hour there', () => {
    const christmas = rule('festival', { percent: 10, festivals: ['christmas'], days: [] })
    expect([luck([christmas]), luck([christmas], { at: NIGHT + 3 * HOUR_MS })]).toEqual([0.1, 0])
    expect(luck([rule('festival', { percent: 5, festivals: [], days: [1225] })])).toBe(0.05)
    const wet = rule('weather', { percent: -8, weathers: ['rain', 'storm'] })
    expect([luck([wet]), luck([wet], { weather: sampleOf('storm') })]).toEqual([0, -0.08])
    const hours = (from: string, to: string) => luck([rule('hours', { percent: 5, when: 'hours', from, to })])
    expect([hours('21:00', '22:00'), hours('20:00', '02:00'), hours('22:00', '21:00'), hours('09:00', '21:00')]).toEqual([0.05, 0.05, 0, 0])
    expect((['day', 'night'] as const).map((when) => luck([rule('hours', { percent: 5, when, from: '00:00', to: '01:00' })]))).toEqual([0, 0.05])
    const event = (from: string, to: string) => luck([rule('event', { percent: 20, from, to })])
    expect([event('2026-12-25T21:00', '2026-12-26T00:00'), event('2026-12-24T00:00', '2026-12-25T21:00')]).toEqual([0.2, 0])
  })
  test('is what the rules come to one after another, within its bounds', () => {
    const [ten, five] = [rule('fixed', { percent: 10 }), rule('fixed', { percent: 5 })]
    const then = (join: LuckRule['join'], percent: number) => luck([ten, five, rule('fixed', { percent }, { join })])
    expect([then('add', -20), then('times', 20), then('most', 12), then('most', 30), then('over', -3)]).toEqual([-0.05, 0.18, 0.15, 0.3, -0.03])
    expect(luck([ten, { ...five, isOn: false }])).toBe(0.1)
    // (One that does not hold does nothing, whatever it would do.)
    expect(luck([ten, rule('weather', { percent: 0, weathers: ['snow'] }, { join: 'over' })])).toBe(0.1)
    const made = luckBy({ ...policy(ten, five), high: 12 }, facts())
    expect([made.luck, made.sum, made.steps.map((s) => s.by)]).toEqual([0.12, 15, [10, 5]])
  })
  test('goes by a formula of what there is, and by what it last came to when no number comes of it', () => {
    const by = (text: string, more?: Partial<LuckFacts>) => luck([rule('formula', { text })], more)
    expect(by('online * 2 + killsToday / 10')).toBe(0.1)
    expect([by('weather == rain ? 7 : 1'), by('weather == rain ? 7 : 1', { weather: sampleOf('rain') })]).toEqual([0.01, 0.07])
    expect(by('isHoliday * 3 + isNight * 2 + (weekday == 5) + hour')).toBe(0.27)
    expect(by('999')).toBe(0.5)
    expect(luck([rule('fixed', { percent: 8 }), rule('formula', { text: '-luck / 2' })])).toBe(0.04)
    const share = rule('formula', { text: '12 / online' }, { id: 'share' })
    const first = luckBy(policy(share), facts())
    expect([first.luck, first.last]).toEqual([0.04, { share: 4 }])
    const later = luckBy(policy(share), facts({ online: 0 }), first.last)
    expect([later.luck, later.last, later.steps[0].isOld]).toEqual([0.04, { share: 4 }, true])
    expect(luckBy(policy(share), facts({ online: 0 })).steps[0]).toEqual({ id: 'share', gave: null, by: 0, isOld: true })
  })
  test('is foretold as it will be', () => {
    const rules = policy(...FIRST_POLICY.rules, rule('hours', { percent: 5, when: 'hours', from: '23:00', to: '01:00' }), rule('weather', { percent: 9, weathers: ['snow'] }))
    const snow = Math.floor(NIGHT / HOUR_MS) * HOUR_MS + 2 * HOUR_MS
    const forecast = [{ at: snow - HOUR_MS, weather: FAIR }, { at: snow, weather: sampleOf('snow') }, { at: snow + HOUR_MS, weather: FAIR }]
    const ahead = luckAhead(rules, facts(), forecast, {}, 24)
    expect(ahead).toHaveLength(145)
    for (const { at, luck } of ahead) expect(luck).toBe(luckBy(rules, facts({ at, weather: at >= snow && at < snow + HOUR_MS ? sampleOf('snow') : FAIR })).luck)
  })
})

test('a clock there, and the moon', () => {
  expect(clockAt(NIGHT)).toEqual({ year: 2026, month: 12, day: 25, weekday: 5, hour: 21, minute: 5 })
  expect(clockAt(Date.parse('2026-07-05T00:00:00-07:00'))).toMatchObject({ month: 7, day: 5, weekday: 7, hour: 0 })
  // (Full on the 23rd of December 2026, new on the 7th of January 2027.)
  expect(moonAt(Date.parse('2026-12-24T01:28Z'))).toBeGreaterThan(0.98)
  expect(moonAt(Date.parse('2027-01-07T20:24Z'))).toBeLessThan(0.02)
  expect(variablesNow(facts(), 4)).toMatchObject({ hour: 21, minute: 0, luck: 4, isHoliday: 1, isWeekend: 0 })
})

test('the hours foretold are read, those told wrong left out', () => {
  const hourly = { time: [3600, 7200], temperature_2m: [10.4, null], weather_code: [61, 0], cloud_cover: [90, 0], wind_speed_10m: [2, 0], wind_direction_10m: [0, 0] }
  expect(forecastFrom({ hourly })).toMatchObject([{ at: 3600_000, weather: { kind: 'rain', temperature: 10 } }])
  expect(forecastFrom(null)).toEqual([])
})

test('only what is right is kept', () => {
  const may = (r: unknown) => !!policyFrom({ rules: [r], low: -50, high: 50 })
  expect(may(rule('formula', { text: 'moon * 10' }))).toBe(true)
  const wrong = [
    rule('fixed', { percent: 51 }), rule('fixed', { percent: 0.5 }), { ...rule('fixed', { percent: 1 }), more: 1 }, rule('festival', { percent: 1, festivals: [], days: [] }), rule('festival', { percent: 1, festivals: [], days: [231] }),
    rule('weather', { percent: 1, weathers: [] }), rule('hours', { percent: 1, when: 'hours', from: '10:00', to: '10:00' }), rule('hours', { percent: 1, when: 'hours', from: '10:05', to: '11:00' }),
    rule('random', { low: 5, high: 1, hours: 6, seed: 1 }), rule('random', { low: 0, high: 1, hours: 5 as 6, seed: 1 }), rule('formula', { text: 'alert(1)' }), rule('event', { percent: 1, from: '2026-12-25T21:00', to: '2026-12-25T21:00' }),
  ]
  for (const r of wrong) expect(may(r), JSON.stringify(r)).toBe(false)
  const one = rule('fixed', { percent: 1 })
  expect(policyFrom({ rules: [one, one], low: -50, high: 50 })).toBeNull()
  expect(policyFrom({ rules: [], low: 10, high: 0 })).toBeNull()
})

test('tried many times over, the workbench comes to its own chance, and more luck never to less', () => {
  const odds = { bench: 1, parts: 0 as const, luck: 0.2 }
  const [now, was] = [tryForge(2, odds, 20_000, 5), tryForge(2, { ...odds, luck: 0 }, 20_000, 5)]
  expect(now.failed + now.came.reduce((a, b) => a + b, 0)).toBe(20_000)
  expect(Math.abs(1 - now.failed / now.n - chanceOf(2, odds))).toBeLessThan(0.015)
  expect(now.failed).toBeLessThan(was.failed)
  now.came.forEach((n, q) => expect(n).toBeGreaterThanOrEqual(was.came[q]))
  expect(tryForge(2, odds, 20_000, 5)).toEqual(now)
})
