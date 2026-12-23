// The player's map (src/weat/map.ts): what it shows of the area, and how it is turned.

import { expect, test } from 'vitest'

import { altitudeOf, turned } from '@/weat/geo'
import { CHUNK, CHUNK_CELLS, cornerOf, inChunk } from '@/weat/grid'
import { cellOf, GRASS } from '@/weat/kinds'
import { fromMap, headingOnMap, LandMap, mapTurnOf, nameTurn, NORTH_UP, northOnMap, STREET_NAMES, toMap } from '@/weat/map'
import { namesAt } from '@/weat/places'

/** A flat meadow, 9 deep, with `more` on it; and the map of it, as [red, green, blue] at a place. */
function meadow(more: [x: number, y: number, z: number, cell: number][] = []) {
  const built = [...more]
  const drawn = new Map<string, number[]>()
  const map = new LandMap(
    (c) => {
      const cells = new Uint16Array(CHUNK_CELLS)
      for (let x = 0; x < CHUNK; x++) for (let z = 0; z < CHUNK; z++) cells.fill(GRASS, inChunk(x, 0, z), inChunk(x, 0, z) + 9)
      const [x0, z0] = cornerOf(c)
      for (const [x, y, z, cell] of built) if (x >= x0 && x < x0 + CHUNK && z >= z0 && z < z0 + CHUNK) cells[inChunk(x, y, z)] = cell
      return cells
    },
    () => [],
    (pixels, x0, z0) => {
      for (let i = 0; i < CHUNK * CHUNK; i++) drawn.set([x0 + (i % CHUNK), z0 + Math.floor(i / CHUNK)].join(), [...pixels.slice(i * 4, i * 4 + 3)])
    },
  )
  map.touchAll(40, 40)
  map.renew(Infinity)
  return { map, built, at: (x: number, z: number) => drawn.get([x, z].join())!, drawn }
}

test('all of the area is drawn, each square once', () => {
  const { map, drawn } = meadow()
  expect(drawn.size).toBe(1024 ** 2)
  expect(map.version).toBe(4096)
})

test('what is built is on it once it is told of, and what is high has an edge', () => {
  const { map, built, at } = meadow()
  const grass = at(40, 40)
  for (let x = 40; x < 45; x++) for (let z = 40; z < 45; z++) for (const y of [9, 10, 11]) built.push([x, y, z, cellOf('brick')])
  map.renew(Infinity)
  expect(at(42, 42)).toEqual(grass)
  map.touch(42, 42)
  map.renew(Infinity)
  expect(at(42, 42)).not.toEqual(grass)
  expect(at(40, 42)[0]).toBeLessThan(at(42, 42)[0])
  expect(at(39, 42)).toEqual(grass)
})

test("a tree's crown reaches over into the next square", () => {
  const { at } = meadow([[47, 9, 40, 50 | (4 << 6) | (10 << 11)]])
  expect(at(49, 40)).toEqual(at(46, 40))
  expect(at(49, 40)).not.toEqual(at(60, 40))
})

const near = (a: number, b: number) => expect(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))).toBeLessThan(1e-6)

test('up on the small map is up on the screen, and on the whole one north', () => {
  for (const camera of [0, 1, -2.5]) {
    const turn = mapTurnOf(camera)
    const [right, down] = toMap(-Math.sin(Math.PI / 4 + camera), -Math.cos(Math.PI / 4 + camera), turn)
    expect(right).toBeCloseTo(0)
    expect(down).toBeCloseTo(-1)
    const [x, z] = fromMap(...toMap(3, 8, turn), turn)
    expect([x, z].map((v) => +v.toFixed(6))).toEqual([3, 8])
  }
  const [right, down] = toMap(...turned(0, -1), NORTH_UP)
  expect(right).toBeCloseTo(0)
  expect(down).toBeCloseTo(-1)
  near(northOnMap(NORTH_UP), 0)
})

test('the arrow points where the player faces', () => {
  for (const [facing, turn] of [[0, 0], [1.2, 0.8], [-2, 2.4]]) {
    const [right, down] = toMap(Math.sin(facing), Math.cos(facing), turn)
    near(headingOnMap(facing, turn), Math.atan2(right, -down))
  }
})

test("a street's name is never upside down", () => {
  expect(STREET_NAMES.length).toBeGreaterThan(10)
  for (const { along } of STREET_NAMES) for (let turn = -4; turn < 4; turn += 0.3) expect(Math.abs(nameTurn(along, turn))).toBeLessThanOrEqual(Math.PI / 2)
})

test('a place is told by the smallest named thing it is in, and the street by it', () => {
  expect(namesAt(90, 660)).toMatchObject({ area: 'Costco' })
  // (Within a larger one, that has a name too.)
  expect(namesAt(780, 540).area).toBe('Parking Structure 4')
  expect(namesAt(833, 344).street).toBe('Coleman Avenue')
  expect(namesAt(560, 640).street).toBeNull()
  expect(altitudeOf(13.5)).toBe(17.5)
})
