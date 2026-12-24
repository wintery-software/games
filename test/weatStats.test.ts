import { describe, expect, test } from 'vitest'
import type { Worn } from '@/weat/clothes'
import { newStack, type Pack } from '@/weat/gear'
import { healsIn } from '@/weat/rooms'
import { HOME } from '@/weat/rooms/home'
import { rested, STAMINA } from '@/weat/stamina'
import { cover, guard, healing, loadMost, loadOf, overload, pace, rest, runStops, stepEffort } from '@/weat/stats'
import { WALK } from '@/weat/walk'
import { robotOf } from '@/weat/robots'

const NOON = Date.UTC(2026, 11, 21, 20)
const self = (pack: Pack = [], worn: Worn = {}) => ({ pack, worn, effects: {}, health: 100, xp: 0 })

describe('what a survivor comes to', () => {
  test('of oneself, with nothing on and little carried, all is as it is', () => {
    const one = self([newStack('knife', NOON), null])
    expect(pace(one).value).toBeCloseTo(1, 3)
    expect(pace(one).parts).toEqual([])
    expect(loadMost(one)).toEqual({ value: 10, parts: [] })
    expect(guard(one)).toEqual({ value: 0, parts: [] })
    expect(cover(one)).toEqual({ value: 0, parts: [] })
    expect(rest(one)).toEqual({ value: 1, parts: [] })
  })
  test('a load slows one from the first of it on, and a pack on the back makes up for some of it', () => {
    const pack = [newStack('ram', NOON), newStack('shovel', NOON), newStack('shovel', NOON)]
    expect(loadOf({ pack })).toBeCloseTo(20.4)
    const slow = pace(self(pack))
    expect(slow.value).toBeCloseTo(1 / (1 + 0.1 * 2.04 ** 1.5))
    expect(slow.parts).toEqual([['weat.fact.load', slow.value - 1]])
    expect(overload(self(pack))).toBeCloseTo(10.4 / 15)
    expect(overload(self(Array(5).fill(newStack('ram', NOON))))).toBe(1)
    const eased = self(pack, { back: 'hikingPack' })
    expect(loadMost(eased)).toEqual({ value: 22, parts: [['weat.gear.hikingPack', 12]] })
    expect(pace(eased).value).toBeGreaterThan(slow.value)
    expect(pace(eased).value).toBeLessThan(1)
    const under = (kg: number) => pace({ ...self(), kg }).value
    expect(under(5.3)).toBeCloseTo(0.963, 3)
    expect(under(10)).toBeCloseTo(1 / 1.1)
    for (let kg = 0; kg < 60; kg += 0.5) expect(under(kg) - under(kg + 0.5)).toSatisfy((by: number) => by > 0 && by < 0.01)
    expect(overload(eased)).toBe(0)
  })
  test('wounds and weariness slow one, never to a standstill; numbed, one feels no wounds', () => {
    const one = { ...self(), kg: 10 }
    const hurt = { ...one, health: 25 }
    expect(pace(hurt).value / pace(one).value).toBeCloseTo(1 - 0.2 * 0.75 ** 2)
    expect(pace(one, 20).value / pace(one).value).toBeCloseTo(1 - 0.15 * 0.8 ** 2)
    expect(pace(hurt, 20).parts.map(([name]) => name)).toEqual(['weat.fact.load', 'weat.fact.health', 'weat.fact.stamina'])
    expect(pace({ ...hurt, effects: { numb: 9 } }).value).toBe(pace(one).value)
    expect(pace({ ...self(), health: 1 }, 0).value).toBeGreaterThan(0.65)
    // Worn all the way, but well and with a full load, one still outruns them all.
    expect(pace(one, STAMINA.mostMin).value * WALK.v * WALK.runTimes).toBeGreaterThan(robotOf('hound').v)
    // (More health than there is of oneself is a share of that.)
    expect(pace({ ...self(), points: { physique: 10 }, health: 200 }).value).toBe(1)
  })
  test('a step takes the more the more is carried, and with nothing carried no more or less', () => {
    const at = (kg: number) => stepEffort({ ...self(), kg }).value
    expect(at(0)).toBe(1)
    expect(at(5)).toBeCloseTo(75 / 70)
    expect(at(20)).toBeCloseTo(90 / 70)
    expect(stepEffort({ ...self(), kg: 7 }).parts).toEqual([['weat.fact.load', expect.closeTo(0.1)]])
    expect(stepEffort({ ...self(), kg: 20, effects: { tireless: 9 }, powers: { tireless: 0.3 } }).value).toBeCloseTo((90 / 70) * 0.7)
  })
  test('stamina comes back more slowly to who is hurt', () => {
    const one = rest({ xp: 0, health: 25, effects: {} })
    expect(one.value).toBeCloseTo(1 - 0.25 * 0.75 ** 2)
    expect(one.parts).toEqual([['weat.fact.health', one.value - 1]])
    expect(rest({ xp: 0, health: 100, effects: {} }).value).toBe(1)
  })
  test('clothes add up in pace, and each keeps off its share of what the others let through', () => {
    const one = self([], { feet: 'sneakers', vest: 'stabVest', body: 'leatherJacket' })
    expect(pace(one).value).toBeCloseTo(1.01)
    expect(guard(one).value).toBeCloseTo(1 - 0.84 * 0.91)
    expect(guard(one).parts).toEqual([['weat.gear.leatherJacket', 0.09], ['weat.gear.stabVest', 0.16]])
  })
  test('stamina comes back as what one is under and where one is have it', () => {
    const one = rest({ xp: 0, health: 100, effects: { infection: null, energized: 30, fed: 10 } }, 3)
    expect(one.value).toBeCloseTo(3)
    expect(one.parts).toEqual([['weat.effect.infection', -0.5], ['weat.effect.energized', 1], ['weat.fact.indoors', 2]])
  })
  test('all that slows or speeds one is told, and comes to the pace: the gains and what is worn added up, the rest one after another', () => {
    const one = { ...self([], { feet: 'sneakers', body: 'leatherJacket' }), kg: 51.7, health: 40, points: { agility: 4 }, effects: { wire: null } }
    const { value, parts } = pace(one, 30, [['weat.fact.crate', -0.2]])
    const added = parts.filter(([name]) => /gear|attribute/.test(name))
    const rest = parts.filter((p) => !added.includes(p))
    expect(rest.map(([name]) => name)).toEqual(['weat.fact.load', 'weat.fact.health', 'weat.fact.stamina', 'weat.effect.wire', 'weat.fact.crate'])
    expect(value).toBeCloseTo(rest.reduce((v, [, by]) => v * (1 + by), 1 + added.reduce((v, [, by]) => v + by, 0)))
  })
  test('health comes back by the room and what one is under, and is told as the sum of it', () => {
    const one = self()
    expect(healing(one)).toEqual({ value: 0, parts: [] })
    const home = HOME
    expect(healsIn(home, 'sit')).toBe(2 * healsIn(home))
    const hurt = healing({ ...one, effects: { bleeding: 20, fed: 60, infection: null } }, healsIn(home))
    expect(hurt.parts).toEqual([['weat.fact.indoors', home.heals], ['weat.effect.bleeding', -0.6], ['weat.effect.infection', -0.2], ['weat.effect.fed', 0.2]])
    expect(hurt.value).toBeCloseTo(home.heals! - 0.6)
    // (No lower than its least; and wire bites through what is worn.)
    expect(healing({ ...one, health: 25, effects: { infection: null } }).parts).toEqual([])
    expect(healing({ ...self([], { vest: 'stabVest' }), effects: { wire: null } }).value).toBeCloseTo(-6 * 0.84)
  })
  test('what keeps one from running is named', () => {
    expect(runStops({}, rested())).toEqual([])
    expect(runStops({ fracture: 60, wire: null }, { ...rested(), isTired: true })).toEqual(['weat.effect.fracture', 'weat.effect.wire', 'weat.fact.tired'])
    expect(runStops({ fracture: 60, numb: 10 })).toEqual([])
  })
})
