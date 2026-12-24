// What the tyres of the cars near are heard to do (src/weat/tyres.ts).

import { describe, expect, test } from 'vitest'
import { STILL, tyresOf, type Rolling } from '@/weat/tyres'

const car = (c: Partial<Rolling>): Rolling => ({ v: 0, far: 0, on: 'asphalt', isBraking: false, steer: 0, ...c })

describe('tyres', () => {
  test('are not heard while a car stands or creeps', () => {
    expect(tyresOf([])).toEqual(STILL)
    expect(tyresOf([car({}), car({ v: 1.5, isBraking: true, steer: 0.6 })])).toEqual(STILL)
  })
  test('roll louder the faster and the nearer, backwards as forwards', () => {
    expect(tyresOf([car({ v: 12 })]).roll).toBeGreaterThan(tyresOf([car({ v: 6 })]).roll)
    expect(tyresOf([car({ v: 12 })]).roll).toBeGreaterThan(tyresOf([car({ v: 12, far: 10 })]).roll)
    expect(tyresOf([car({ v: -4 })])).toEqual(tyresOf([car({ v: 4 })]))
    expect(tyresOf([car({ v: 17, far: 60 })])).toEqual(STILL)
  })
  test('skid when braked hard, and too fast round a corner, not at a gentle one', () => {
    expect(tyresOf([car({ v: 14, isBraking: true })]).skid).toBe(1)
    expect(tyresOf([car({ v: 4, isBraking: true })]).skid).toBe(0)
    expect(tyresOf([car({ v: 15, steer: 0.2 })]).skid).toBeGreaterThan(0.3)
    expect(tyresOf([car({ v: 7, steer: 0.3 })]).skid).toBe(0)
    expect(tyresOf([car({ v: 12, steer: 0.03 })]).skid).toBe(0)
  })
  test('sound of what they are on', () => {
    const at = tyresOf([car({ v: 14, isBraking: true, on: 'plant' })])
    expect([at.roll, at.skid]).toEqual([0, 0])
    expect(Math.min(at.rollRough, at.skidRough)).toBeGreaterThan(0.5)
    expect(tyresOf([car({ v: 14, isBraking: true, on: 'wet' })]).skid).toBeLessThan(0.5)
    expect(tyresOf([car({ v: 14, on: 'water' })])).toEqual(STILL)
  })
  test('of many cars, the loudest is heard, not all of them together', () => {
    expect(tyresOf([car({ v: 10 }), car({ v: 10 }), car({ v: 5 })]).roll).toBe(tyresOf([car({ v: 10 })]).roll)
  })
})
