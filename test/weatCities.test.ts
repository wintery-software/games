import { expect, test } from 'vitest'
import { cityOf } from '@/weat/cities'
import { toWorld } from '@/weat/geo'
import { PART_SIZE } from '@/weat/grid'

const at = (lat: number, lon: number) => {
  const { x, z } = toWorld({ lat, lon })
  return cityOf(x, z)
}

test('a place is in the city it is really in, on the land and off it', () => {
  expect(cityOf(PART_SIZE / 2, PART_SIZE / 2)).toBe('Santa Clara')
  // The city halls, and the airport.
  expect(at(37.3541, -121.9552)).toBe('Santa Clara')
  expect(at(37.3377, -121.8863)).toBe('San Jose')
  expect(at(37.3639, -121.9289)).toBe('San Jose')
  expect(at(37.3713, -122.0379)).toBe('Sunnyvale')
  expect(at(37.3894, -122.0819)).toBe('Mountain View')
  expect(at(37.4323, -121.8996)).toBe('Milpitas')
  // The bay, off every one of them that is told.
  expect(at(37.6, -122.2)).toBe(null)
})
