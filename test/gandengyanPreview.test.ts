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

test('a minion is seen doing what it does itself, not only struck or gone, at a table of any size', () => {
  for (const k of SKILL_KEYS.filter((k) => SKILLS[k].kind === 'minion' && SKILLS[k].verb !== 'guard'))
    for (const size of [2, 3, 4]) {
      const { events } = preview(k, size)
      const did = events.filter((e) => e.note?.skill === k && e.note.card !== undefined && !['cast', 'hide', 'die'].includes(e.kind))
      expect(did.length, `${k} at ${size}`).toBeGreaterThan(0)
    }
})

test('a minion that guards is seen taking the blow of a trick\'s winner for another of its side', () => {
  for (const k of SKILL_KEYS.filter((k) => SKILLS[k].verb === 'guard'))
    for (const size of [2, 3, 4]) {
      const { events, caster } = preview(k, size)
      const i = events.findLastIndex((e) => e.kind === 'hit' && e.note?.skill === k)
      expect(events.slice(0, i).findLast((e) => e.kind === 'play' || e.kind === 'sweep')?.kind, `${k} at ${size}`).toBe('sweep')
      expect(events[i].snap.boards[caster].some((m) => m.skill !== k), `${k} at ${size}`).toBe(true)
    }
})
