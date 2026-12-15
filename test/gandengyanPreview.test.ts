import { expect, test } from 'vitest'
import { preview } from '../src/cards/gandengyan/preview'
import { SKILL_KEYS, SKILLS } from '../src/cards/gandengyan/skills'

test('every skill card is seen at work at a table of three: cast, and acting before the next turn has come', () => {
  for (const k of SKILL_KEYS) {
    const p = preview(k, 3)
    expect(p.hasActed, k).toBe(true)
    expect(p.events.length, k).toBeGreaterThan(1)
    expect(p.events.length, k).toBeLessThan(40)
  }
})

test('a card that strikes minions strikes a dummy that does nothing as it dies', () => {
  for (const k of SKILL_KEYS.filter((k) => SKILLS[k].verb === 'destroy' || SKILLS[k].verb === 'damage')) {
    const p = preview(k, 3)
    expect(p.dummy, k).not.toBeNull()
    // Nothing done but by the card itself: no other card's effect.
    expect(p.events.filter((e) => e.kind === 'effect' && e.note?.skill !== k), k).toEqual([])
    expect(SKILLS[p.dummy!].verb, k).not.toBe('removeTraps')
  }
})
