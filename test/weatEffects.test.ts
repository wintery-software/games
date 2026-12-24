import { describe, expect, it } from 'vitest'

import { HEALTH_MAX } from '@/weat/day'
import { lossOf } from '@/weat/economy'
import { effectIcon, ICON_SQUARES, ICONS, POSTPONED } from '@/weat/effectIcons'
import { EFFECT_KINDS, effectOf, type Effects, give, shareLeft, type Spans, withWeakness } from '@/weat/effectKinds'
import { billsOf } from '@/weat/medical'
import { healthLost, healthMost } from '@/weat/stats'
import './weatEconomy'

describe('the pictures of the effects', () => {
  it.each(EFFECT_KINDS)('%s has its own, whole', (kind) => {
    const rows = ICONS[kind]
    expect(rows, `no picture of ${kind} in effectIcons.ts`).toBeDefined()
    expect(rows.map((r) => r.length)).toEqual(Array(ICON_SQUARES).fill(ICON_SQUARES))
    expect(decodeURIComponent(effectIcon(kind))).not.toContain('undefined')
  })
})

it('the mark of an update put off is of the same size', () => {
  expect(POSTPONED.map((r) => r.length)).toEqual(Array(ICON_SQUARES).fill(ICON_SQUARES))
})

describe('what is left of an effect', () => {
  it('is a share of what was last given', () => {
    const [e, spans]: [Effects, Spans] = [{}, {}]
    give(e, 'bleeding', 40, spans)
    e.bleeding = 10
    expect(shareLeft(e.bleeding, spans.bleeding)).toBe(0.25)
    // Less than is left changes nothing; more begins it again.
    give(e, 'bleeding', 5, spans)
    expect([e.bleeding, spans.bleeding]).toEqual([10, 40])
    give(e, 'bleeding', 20, spans)
    expect(shareLeft(e.bleeding, spans.bleeding)).toBe(1)
  })
  it('is no share where it does not go by itself', () => {
    const [e, spans]: [Effects, Spans] = [{}, {}]
    give(e, 'infection', 0, spans)
    expect(shareLeft(e.infection!, spans.infection)).toBeNull()
  })
})

describe('the most health one can have', () => {
  const lost = (effects: Effects, points = {}) => healthLost({ effects, points, xp: 0 }).value
  it('is less for each grave wound and sickness, up to a bound, and for a common bleeding not at all', () => {
    expect(lost({ bleeding: 20, fed: 5 })).toBe(0)
    for (const k of ['hemorrhage', 'fracture', 'infection', 'poison'] as const) expect(lost({ [k]: null }), k).toBeGreaterThan(0)
    expect(lost({ fracture: null, poison: null })).toBe(lost({ fracture: null }) + lost({ poison: null }))
    const all = Object.fromEntries(EFFECT_KINDS.map((k) => [k, null])) as Effects
    expect(healthMost({ effects: all, points: {}, xp: 0 }).value).toBe(HEALTH_MAX * (1 - lossOf('most')))
    // (Of more health, more.)
    expect(lost({ fracture: null }, { physique: 10 })).toBeGreaterThan(lost({ fracture: null }))
  })
  it('has every one that takes of it last until it is treated, and never kill of itself', () => {
    for (const k of EFFECT_KINDS.filter((k) => lossOf(k))) {
      const { isLasting, health, least } = effectOf(k)
      expect(isLasting, k).toBe(true)
      if (health) expect(least, k).toBeGreaterThan(0)
    }
  })
  it('is told by one effect for them all, gone with the last of them', () => {
    expect(withWeakness({ fracture: null, poison: null })).toEqual({ fracture: null, poison: null, weakened: null })
    expect(withWeakness({ bleeding: 9 })).toEqual({ bleeding: 9 })
    expect(billsOf({ effects: withWeakness({ fracture: null }), health: HEALTH_MAX, xp: 0 }).map((b) => b.what)).toEqual(['fracture'])
  })
})
