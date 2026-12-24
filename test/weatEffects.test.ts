import { describe, expect, it } from 'vitest'

import { effectIcon, ICON_SQUARES, ICONS, POSTPONED } from '@/weat/effectIcons'
import { EFFECT_KINDS, type Effects, give, shareLeft, type Spans } from '@/weat/effectKinds'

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
