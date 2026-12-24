// What a player is told of where they are, and when (src/weat/whereabouts.ts).

import { expect, it } from 'vitest'

import { BIKE_LOOKS, bikeOf } from '@/weat/bikes'
import { TAXI_KINDS, TAXIS } from '@/weat/cars'
import { bikeName, taxiName, vehicleName } from '@/weat/say'
import { areaAt, DWELL_MS, FADE_MS, greatStreetAt, type Here, SHOWN_MS, Whereabouts } from '@/weat/whereabouts'

const TICK_MS = 250
/** Lands told by x alone. */
function walk(landAt: (x: number) => { area: string | null; street: string | null }) {
  const it = new Whereabouts(landAt)
  let now = 1000
  const seen: string[] = []
  let last = ''
  return {
    it,
    seen,
    /** So long like this: what there was to read, each time it changed. */
    stay(ms: number, here: Partial<Here> = {}) {
      const from = seen.length
      for (const end = now + ms; now < end; now += TICK_MS) {
        const { told, isShown } = it.turn(now, { x: 0, z: 0, place: null, isInside: false, vehicle: null, ...here })
        const text = isShown ? (['vehicle', 'place', 'area', 'street'] as const).flatMap((l) => told[l] ?? []).join(' / ') : ''
        if (text !== last) (last = text), text && seen.push(text)
      }
      return seen.slice(from)
    },
  }
}
const GONE_MS = SHOWN_MS + FADE_MS + TICK_MS
const land = (x: number) => ({ area: x < 10 ? 'A' : 'B', street: x === 5 || x === 15 ? 'Main' : null })

it('tells where they are as they come in, once, and then it goes', () => {
  const w = walk(land)
  expect(w.stay(SHOWN_MS + 60_000, { x: 5 })).toEqual(['A / Main'])
  expect(w.stay(300_000, { x: 5 })).toEqual([])
  w.it.again()
  expect(w.stay(1000, { x: 5 })).toEqual(['A / Main'])
})
it('tells of another part once they have been there a while, not of what they only cross, and not again to and fro', () => {
  const w = walk(land)
  w.stay(30_000)
  expect(w.stay(DWELL_MS - TICK_MS, { x: 5 })).toEqual([])
  expect(w.stay(20_000)).toEqual([])
  expect(w.stay(DWELL_MS + TICK_MS * 2, { x: 12 })).toEqual(['B'])
  w.stay(GONE_MS)
  for (let i = 0; i < 10; i++) expect([...w.stay(8000), ...w.stay(8000, { x: 12 })]).toEqual([])
  w.stay(130_000, { x: 12 })
  expect(w.stay(10_000)).toEqual(['A'])
})
it('leaves a while between one part and the next, however fast they go', () => {
  const w = walk((x) => ({ area: `${x}`, street: null }))
  w.stay(1000)
  let told = 0
  for (let x = 1; x <= 20; x++) told += w.stay(3000, { x }).length
  expect(told).toBeLessThanOrEqual(7)
  expect(told).toBeGreaterThan(2)
})
it('tells of the car they get into, with where they are if that was a while ago', () => {
  const w = walk(land)
  w.stay(20_000)
  expect(w.stay(GONE_MS, { vehicle: 'Volt' })).toEqual(['Volt'])
  w.stay(10_000)
  // (Out and in again.)
  expect(w.stay(10_000, { vehicle: 'Volt' })).toEqual([])
  w.stay(150_000)
  expect(w.stay(GONE_MS, { vehicle: 'Volt' })).toEqual(['Volt / A'])
})
it('tells of a place alone in it, and no longer once they are out', () => {
  const w = walk(land)
  w.stay(20_000)
  expect(w.stay(1000, { place: 'Shop', isInside: true })).toEqual(['Shop'])
  expect(w.stay(1000)).toEqual([])
  expect(w.stay(20_000, { place: 'Shop', isInside: true })).toEqual([])
  expect(w.stay(20_000, { place: '', isInside: true })).toEqual([])
  // (From one car into another: its name in place of the first.)
  expect(w.stay(1000, { vehicle: 'One' })).toEqual(['One'])
  expect(w.stay(GONE_MS, { vehicle: 'Two' })).toEqual(['Two'])
})
it('names the city by what anyone there knows, never by a street a zone goes by', () => {
  expect([areaAt(570, 700), areaAt(-40, 230), areaAt(-300, -560), areaAt(4800, 130), areaAt(740, 1500)]).toEqual(['Gateway Crossings', 'Santa Clara', 'San José Mineta International Airport', 'St. James Park', 'Santa Clara University'])
})
it('knows the great streets from the small ones', () => {
  expect(greatStreetAt(-132.7, 481.6)).toBe('De La Cruz Boulevard')
  expect(greatStreetAt(-1677, 1423)).toBeNull()
  expect(greatStreetAt(570, 700)).toBeNull()
})

it('calls a taxi, and what has two wheels, by what it is, never by the name of a car', () => {
  expect(TAXIS.map(vehicleName)).toEqual(TAXI_KINDS.map(taxiName))
  expect(BIKE_LOOKS.map(vehicleName)).toEqual(BIKE_LOOKS.map((look) => bikeName(bikeOf(look)!)))
})
