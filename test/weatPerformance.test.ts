import { describe, expect, it } from 'vitest'

import { levelsTo } from '@/components/WeatAdminPerformanceChart'
import { emptySample, everyStep, levelOf, merged, pointOf, type PerformanceEvent, resetsAt, type Sample, usedUpAt } from '@/weat/performance'

const sample = (at: number, more: Partial<Sample>): Sample => ({ ...emptySample(at), ...more })

describe('what was measured', () => {
  it('tells what half of the ticks and 95 in 100 took, the longest, and how many were late', () => {
    const p = pointOf(sample(0, { ticks: { 2: 50, 7: 40, 30: 6, 100: 2, 250: 2 } }))
    expect(p).toMatchObject({ p50: 2, p95: 30, maxMs: 250, over: 0.02 })
    expect(pointOf(emptySample(0))).toMatchObject({ p50: 0, p95: 0, maxMs: 0, over: 0 })
  })
  it('is told as one: sums, the most, and the ticks of all', () => {
    const start: PerformanceEvent = { at: 1, kind: 'start' }
    const all = merged([sample(10, { s: 5, sent: 3, players: 2, gapMs: 100, heap: null, ticks: { 1: 9 }, events: [start] }), sample(15, { s: 5, sent: 4, players: 1, gapMs: 400, heap: 7, d1Rows: 2, ticks: { 1: 1, 200: 1 } })])
    expect(all).toMatchObject({ at: 10, s: 10, sent: 7, players: 2, gapMs: 400, heap: 7, d1Rows: 2, ticks: { 1: 10, 200: 1 }, events: [start] })
    expect(merged([]).d1Rows).toBeNull()
  })
  it('is told by the step, with nothing where there was nothing', () => {
    const steps = everyStep([sample(61, { s: 1 }), sample(99, { s: 2 }), sample(301, { s: 4 })], 60)
    expect(steps.map(({ at, s }) => [at, s])).toEqual([[60, 3], [300, 4]])
  })
})

describe('a quota', () => {
  const at = (time: string) => Date.parse(`2026-12-24T${time}Z`)
  it('of a day is used up as it goes lately, or not before the day is over', () => {
    // 30,000 in an hour and a half, and 60,000 left: three hours.
    expect(usedUpAt('requests', { used: 40_000, lately: 30_000 }, at('10:30:00'))).toBe(at('13:30:00'))
    expect(usedUpAt('requests', { used: 40_000, lately: 3000 }, at('10:30:00'))).toBeNull()
    expect(usedUpAt('requests', { used: 40_000, lately: 0 }, at('10:30:00'))).toBeNull()
    expect(usedUpAt('requests', { used: 100_000, lately: 0 }, at('10:30:00'))).toBe(at('10:30:00'))
    expect(resetsAt(at('10:30:00'))).toBe(Date.parse('2026-12-25T00:00Z'))
  })
  it('is trouble once it is nearly gone, or will be', () => {
    const now = at('10:30:00')
    expect(levelOf.usage('requests', { used: 10_000, lately: 100 }, now)).toBe('good')
    expect(levelOf.usage('requests', { used: 40_000, lately: 30_000 }, now)).toBe('warning')
    expect(levelOf.usage('requests', { used: 95_000, lately: 0 }, now)).toBe('danger')
    expect(levelOf.usage('d1Storage', { used: 4e9, lately: 0 }, now)).toBe('warning')
  })
})

describe('a chart', () => {
  it('is ruled at round numbers that hold all of it', () => {
    expect(levelsTo(4)).toEqual([0, 1, 2, 3, 4])
    expect(levelsTo(203)).toEqual([0, 50, 100, 150, 200, 250])
    expect(levelsTo(0)).toEqual([0, 1])
    const MB = 1024 * 1024
    expect(levelsTo(128 * MB, true)).toEqual([0, 32 * MB, 64 * MB, 96 * MB, 128 * MB])
  })
})
