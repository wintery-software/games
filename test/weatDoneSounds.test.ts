import { describe, expect, it } from 'vitest'
import { dropSound, holdSound, isHeavyBlow, restSound, shownSound, storeSound, wearSound } from '@/weat/doneSounds'
import { WAYS } from '@/weat/audio/registry'
import LIST from '../public/assets/sounds/sounds.json'

describe('what is heard of what players do', () => {
  it('tells a gun from a stick as it is drawn, and is silent when the hand is empty or the same', () => {
    expect(holdSound(null, 'p320')).toBe('draw-gun')
    expect(holdSound('p320', 'bat')).toBe('draw-melee')
    expect(holdSound('bat', 'bat')).toBeNull()
    expect(holdSound('bat', null)).toBeNull()
    expect(holdSound('p320', 'bandage')).toBeNull()
  })
  it('hears a crate lifted and set down, whatever is in hand after it', () => {
    expect(holdSound('p320', 'crate')).toBe('crate-lift')
    expect(holdSound('crate', 'p320')).toBe('crate-set-down')
    expect(holdSound('crate', null)).toBe('crate-set-down')
  })
  it('hears a vest put on, and any other clothes on or off', () => {
    expect(wearSound({}, { vest: 'plateCarrier' })).toBe('armour-on')
    expect(wearSound({ vest: 'plateCarrier' }, {})).toBe('change-clothes')
    expect(wearSound({ vest: 'plateCarrier' }, { vest: 'plateCarrier' })).toBeNull()
  })
  it('hears a weapon let go of as heavier than coins or food', () => {
    expect(dropSound('ar15')).toBe('drop-heavy')
    expect(dropSound('coins')).toBe('drop-light')
    expect(dropSound('bandage')).toBe('drop-light')
  })
  it('hears what is done at home, not what is only looked at', () => {
    expect(shownSound('cook', { has: {} })).toBeNull()
    expect(shownSound('cook', { has: {}, made: 'bandage' })).toBe('cook')
    expect(shownSound('forge', { bench: 1, luck: 0 })).toBeNull()
    expect(shownSound('forge', { bench: 1, luck: 0, hasFailed: true, nth: 0 })).toBe('forge-failed')
    expect(shownSound('forge', { bench: 1, luck: 0, parts: 3 })).toBe('forge-scrap')
    expect(shownSound('search', { is: 'begun' })).toBeNull()
    expect([storeSound('fridge', true), storeSound('dress', false), storeSound('forge', true)]).toEqual(['fridge-open', 'cupboard-shut', null])
    expect([restSound('sit'), restSound('sleep')]).toEqual(['sit-down', 'lie-down'])
  })
  it('hears only a blunt thing swung from above as a heavy blow', () => {
    expect(isHeavyBlow('bat', true)).toBe(true)
    expect(isHeavyBlow('bat', false)).toBe(false)
    expect(isHeavyBlow('p320', true)).toBe(false)
    expect(isHeavyBlow(null, true)).toBe(false)
  })
  it('has every sound it plays in the list of the files, made or wanted', () => {
    const list = { ...LIST.sounds, ...LIST.wanted } as Record<string, unknown>
    expect(Object.values(WAYS).map((w) => w.file).filter((f) => !list[f])).toEqual([])
  })
})
