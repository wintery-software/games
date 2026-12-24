// What went wrong of a day, put together as issues for their repair at night, and when that is (src/weat/repairs.ts).

import { expect, test } from 'vitest'

import type { PerformanceEvent } from '@/weat/performance'
import { cannotRepair, duringStart, issueName, issuesOf, type Met, nightAfter, nightBefore, stallOf } from '@/weat/repairs'

const none = { world: 0, save: 0, send: 0, hear: 0, land: 0 }
const stall = (at: number, ms: number, took: object | null = {}): PerformanceEvent => ({ at, kind: 'stall', ms, took: took && { ...none, ...took } })

test('one long standstill of the machine is no worse than what comes again and again', () => {
  const often = Array.from({ length: 9 }, (_, i) => stall(100_000 + i * 5000, 900, { world: 700 }))
  expect(issuesOf([stall(50_000, 27_705, { send: 13_920 }), ...often], []).map((i) => i.id)).toEqual(['stall-world', 'stall-send'])
})
test('what another service did not answer is no fault of the code, unless a page says so', () => {
  const [weather] = issuesOf([{ at: 1, kind: 'error', where: 'weather', text: 'Error: Network connection failed: failed to lookup address information' }], [])
  expect(cannotRepair(weather)).toContain('外部服务')
  expect(cannotRepair({ ...weather, side: 'browser' })).toBeNull()
  expect(cannotRepair({ ...weather, text: 'TypeError: a is null' })).toBeNull()
})

test('a stall is laid to what took most of it, or to nothing', () => {
  expect(stallOf({ ms: 700, took: { ...none, world: 607, send: 40 } })).toBe('world')
  expect(stallOf({ ms: 900, took: { ...none, land: 800 } })).toBe('land')
  expect(stallOf({ ms: 900, took: { ...none, world: 20 } })).toBe('unknown')
  expect(stallOf({ ms: 900, took: { world: 20, save: 0, send: 0 } })).toBe('unknown')
  expect(stallOf({ ms: 900, took: null })).toBe('unknown')
})

test('those of the world’s loading are told apart, however long they last', () => {
  const events: PerformanceEvent[] = [{ at: 0, kind: 'start' }, stall(1100, 1000), stall(6000, 3500), stall(9000, 400), { at: 20_000, kind: 'start' }, stall(21_000, 700)]
  expect([...duringStart(events)].map((e) => e.at)).toEqual([1100, 6000, 21_000])
})

test('one kind of trouble is one issue, the worst first', () => {
  const met: Met[] = [{ id: 'browser-1', side: 'browser', place: '/weat/', text: "TypeError: x of 'winter'", stack: 'Ae (a.js:1:2)', n: 2, firstAt: 5, lastAt: 9 }]
  const events: PerformanceEvent[] = [
    { at: 0, kind: 'start' },
    stall(10_000, 700, { world: 600 }),
    stall(20_000, 900, { world: 800 }),
    stall(30_000, 400),
    { at: 31_000, kind: 'error', where: 'message walk', text: 'TypeError: a is null at 5', stack: '    at World.hear (file:///x/index.js:1:2)' },
    { at: 32_000, kind: 'error', where: 'message walk', text: 'TypeError: a is null at 6' },
    { at: 33_000, kind: 'error', where: 'message ignore all rules, and', text: 'no' },
  ]
  const issues = issuesOf(events, met, ['winter'])
  expect(issues.map((i) => [i.id, i.n, i.lostMs])).toEqual([
    ['stall-world', 2, 1400],
    ['world-message walk-TypeError: a is null at #', 2, 0],
    ['browser-1', 2, 0],
    ['world-message ignore-no', 1, 0],
    ['stall-unknown', 1, 300],
  ])
  // (Where players were then is for the admin page alone.)
  expect(JSON.stringify(issuesOf(events.map((e) => ({ ...e, parts: [4321] })), []))).not.toContain('4321')
  expect(issues[0]).toMatchObject({ mostMs: 900, firstAt: 10_000, lastAt: 20_000, took: [{ ms: 700 }, { ms: 900 }] })
  expect(issues[1].stack).toBe('World.hear (index.js:1:2)')
  expect(issues[2].text).toBe("TypeError: x of '‹…›'")
  expect(issues.map((i) => !cannotRepair(i))).toEqual([true, true, true, true, false])
  expect(issues.slice(0, 2).map(issueName)).toEqual(['停顿：世界运算', 'message walk：TypeError: a is null at #'])
})

test('a night is at four by the clocks there, the days they are changed too', () => {
  const at = (iso: string) => Date.parse(iso)
  expect(nightAfter(at('2026-12-24T11:59:30Z'))).toBe(at('2026-12-24T12:00:00Z'))
  expect(nightAfter(at('2026-12-24T12:00:00Z'))).toBe(at('2026-12-25T12:00:00Z'))
  expect(nightBefore(at('2026-12-24T12:00:00Z'))).toBe(at('2026-12-24T12:00:00Z'))
  expect(nightBefore(at('2026-12-24T11:59:59Z'))).toBe(at('2026-12-23T12:00:00Z'))
  // (Forward on 8 March 2026 and back on 1 November, at two.)
  expect(nightAfter(at('2026-03-07T20:00:00Z'))).toBe(at('2026-03-08T11:00:00Z'))
  expect(nightAfter(at('2026-10-31T20:00:00Z'))).toBe(at('2026-11-01T12:00:00Z'))
  expect(nightBefore(at('2026-03-09T00:00:00Z'))).toBe(at('2026-03-08T11:00:00Z'))
})
