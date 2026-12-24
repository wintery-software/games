// How dear the machine crisis has made things (weat/priceRates.ts): what is asked and given for them by it, and whether
// one who has nothing still lives on what they earn.

import { afterEach, expect, test } from 'vitest'

import { type Economy, RATES, setEconomy } from '@/weat/economy'
import { GIVER_IDS, offersOf } from '@/weat/errands'
import { GEAR_KINDS, type GearKind, newStack } from '@/weat/gear'
import { classOf } from '@/weat/priceRates'
import { boxOf, cashOf, goodsOf, offerFor, priceAt, SHOPS } from '@/weat/shops'
import { cratePay, CRATES_MOST } from '@/weat/work'
import { ECONOMY } from './weatEconomy'

const NOW = Date.UTC(2026, 11, 24, 20)
const [AID, , REEDS] = SHOPS
const withRates = (rates: Record<string, number>): Economy => ({ ...ECONOMY, '': { ...ECONOMY[''], ...rates } })
afterEach(() => setEconomy(ECONOMY))

test('every class has something of it, and every thing its class', () => {
  const classes = new Set(GEAR_KINDS.map(classOf))
  expect([...classes].sort()).toEqual(RATES.filter((r) => r !== 'rate/all' && r !== 'rate/income').sort())
})

test('a price is what it was, times the rate of its class and the one for all; a shop’s own too', () => {
  expect([priceAt(AID, 'antibiotics'), priceAt(AID, 'steak'), priceAt(REEDS, 'pistol')]).toEqual([1200, 360, 2400])
  setEconomy({ ...withRates({ 'rate/drugs': 10, 'rate/all': 2 }), aid: { ...ECONOMY.aid, antibiotics: 50 } })
  expect([priceAt(AID, 'antibiotics'), priceAt(AID, 'steak')]).toEqual([1000, 720])
})

test('nothing sold brings in what it costs, whatever the rates are', () => {
  for (const rate of [0.01, 0.2, 1, 7, 1000]) {
    setEconomy(withRates(Object.fromEntries(RATES.map((r) => [r, rate]))))
    for (const shop of SHOPS)
      for (const k of GEAR_KINDS) {
        const least = Math.min(...SHOPS.filter((s) => goodsOf(s).includes(k)).map((s) => priceAt(s, k) / boxOf(k)))
        expect(offerFor(shop, newStack(k, NOW, 10), 10, NOW), `${k} at ${shop.id}, ${rate}`).toBeLessThanOrEqual(least * 10)
      }
  }
})

test('what is paid, and what shops pay with, goes by a rate of its own', () => {
  const [crate, cash] = [cratePay(), cashOf(AID)]
  setEconomy(withRates({ 'rate/income': 6 }))
  expect([cratePay(), cashOf(AID)]).toEqual([crate * 2, cash * 2])
})

test('one who has nothing lives on their work, no worse than before; an errand of any place keeps them for a while', () => {
  const needs: GearKind[] = ['water', 'cannedBeans', 'bandage']
  const cost = () => needs.reduce((sum, k) => sum + priceAt(AID, k), 0)
  const work = () => CRATES_MOST * cratePay()
  const errands = () => {
    const half = GIVER_IDS.flatMap((g) => Array.from({ length: 48 }, (_, i) => offersOf(g, `${i}`, i).filter((o) => o.is !== 'gather').reduce((sum, o) => sum + o.pay, 0)))
    return half.reduce((a, b) => a + b, 0) / half.length
  }
  const now = [work() / cost(), errands() / cost()]
  setEconomy(withRates(Object.fromEntries(RATES.map((r) => [r, 1]))))
  const before = [work() / cost(), errands() / cost()]
  expect(now[0]).toBeGreaterThanOrEqual(before[0])
  expect(now[1]).toBeGreaterThanOrEqual(before[1])
  expect(now[1]).toBeGreaterThan(1)
})
