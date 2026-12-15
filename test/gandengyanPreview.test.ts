import { expect, test } from 'vitest'
import { preview } from '../src/cards/gandengyan/preview'
import { SKILL_KEYS } from '../src/cards/gandengyan/skills'

test('every skill card is seen at work at a table of three: cast, and acting before the next turn has come', () => {
  for (const k of SKILL_KEYS) {
    const p = preview(k, 3)
    expect(p.hasActed, k).toBe(true)
    expect(p.events.length, k).toBeGreaterThan(1)
    expect(p.events.length, k).toBeLessThan(40)
  }
})
