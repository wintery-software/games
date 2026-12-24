// The player's map (src/weat/map.ts): what it shows of the area, and how it is turned.

import { expect, test } from 'vitest'

import { altitudeOf, turned } from '@/weat/geo'
import { CHUNK, CHUNK_CELLS, cornerOf, inChunk, LAND_PARTS, PART_SIZE, PART_SQUARES } from '@/weat/grid'
import { cellOf, GRASS } from '@/weat/kinds'
import { nameOf } from '@/weat/brands'
import { HOMES } from '@/weat/rooms/home'
import { fromMap, headingOnMap, LandMap, mapTurnOf, NORTH_UP, northOnMap, scaleLine, toMap } from '@/weat/map'
import { BADGE_PX, namesOn as namesIn, sightOf } from '@/weat/mapNames'
import { namesAt } from '@/weat/places'
import { placesOnMap } from '@/weat/say'

/** A flat meadow, 9 deep, with `more` on it; and the map of it, as [red, green, blue] at a place. */
function meadow(more: [x: number, y: number, z: number, cell: number][] = [], isPictured = false) {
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
    (pixels, part, x0, z0) => {
      const [x, z] = LAND_PARTS[part]
      for (let i = 0; i < CHUNK * CHUNK; i++) drawn.set([x + x0 + (i % CHUNK), z + z0 + Math.floor(i / CHUNK)].join(), [...pixels.slice(i * 4, i * 4 + 3)])
    },
    () => isPictured,
  )
  map.touchAll(40, 40)
  map.renew(Infinity)
  return { map, built, at: (x: number, z: number) => drawn.get([x, z].join())!, drawn }
}

test('the parts about one are drawn, each square once, and no farther', () => {
  const { map, drawn } = meadow()
  expect(map.version).toBe(drawn.size / CHUNK ** 2)
  // (But for its last corner, which waits for a part farther off.)
  for (let x = 0; x < PART_SIZE; x += 9) for (let z = 0; z < PART_SIZE; z += 9) if (Math.min(x, z) < PART_SIZE - CHUNK && !drawn.has([x, z].join())) throw new Error(`${x},${z} is not drawn`)
  const about = LAND_PARTS.filter(([x, z]) => x >= -PART_SIZE && x <= PART_SIZE && z >= -PART_SIZE && z <= PART_SIZE)
  expect(map.version).toBeLessThanOrEqual(about.length * PART_SQUARES)
}, 30_000)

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

test('over a picture of it as it was made, only what has changed is drawn, whole, with what lies round it', () => {
  const { map, built, at, drawn } = meadow([], true)
  expect(drawn.size).toBe(0)
  for (let x = 200; x < 205; x++) for (let z = 200; z < 205; z++) for (const y of [9, 10, 11]) built.push([x, y, z, cellOf('brick')])
  map.touch(202, 202)
  map.renew(Infinity)
  expect(drawn.size).toBe(9 * CHUNK ** 2)
  expect(at(202, 202)).not.toEqual(at(198, 202))
  expect(at(200, 202)[0]).toBeLessThan(at(202, 202)[0])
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

test('what is written on the map lies over nothing else, however large it is and however turned', () => {
  const all = placesOnMap('orlo')
  const writing = { widthOf: (text: string) => text.length * 7, namePx: 12, linePx: 14 }
  // (As much of the city as is on a screen, as in the game.)
  const namesOn = (of: typeof all, scale: number, turn: number, w: typeof writing, overs: Parameters<typeof namesIn>[4] = []) => namesIn(of, scale, turn, w, overs, {}, sightOf(500, 500, scale, turn, 1440, 900))
  const corners = ({ x, y, w, h, turn = 0 }: { x: number; y: number; w: number; h: number; turn?: number }) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [x + ((i * w) / 2) * Math.cos(turn) - ((k * h) / 2) * Math.sin(turn), y + ((i * w) / 2) * Math.sin(turn) + ((k * h) / 2) * Math.cos(turn)])
  /** Points all over a box. */
  const dots = (b: Parameters<typeof corners>[0]) => {
    const [a, c, , d] = corners(b)
    return Array.from({ length: 21 }, (_, i) => [0, 0.5, 1].map((k) => [a[0] + ((c[0] - a[0]) * i) / 20 + (d[0] - a[0]) * k, a[1] + ((c[1] - a[1]) * i) / 20 + (d[1] - a[1]) * k])).flat()
  }
  const isIn = (b: Parameters<typeof corners>[0], [px, py]: number[]) => {
    const [right, down] = toMap(px - b.x, py - b.y, -(b.turn ?? 0))
    return Math.abs(right) < b.w / 2 && Math.abs(down) < b.h / 2
  }
  for (const scale of [0.3, 0.92, 1.66, 4])
    for (const turn of [NORTH_UP, 0.4, 2, -1.1]) {
      const { places, streets } = namesOn(all, scale, turn, writing)
      const boxes = [...places.map(({ x, y }) => ({ x, y, w: BADGE_PX, h: BADGE_PX })), ...places.flatMap(({ text: t }) => (t ? [{ x: t.x, y: t.y, w: t.w, h: t.lines.length * writing.linePx }] : [])), ...streets.map(({ x, y, w, turn }) => ({ x, y, w, h: writing.namePx, turn }))]
      boxes.forEach((a, i) => boxes.forEach((b, k) => i !== k && Math.hypot(a.x - b.x, a.y - b.y) < a.w + a.h + b.w + b.h && expect(dots(a).some((d) => isIn(b, d))).toBe(false)))
      // Their home is always there, and with its name; no street's name is upside down.
      expect(places[0]).toMatchObject({ of: { id: 'orlo', kind: 'home' }, text: { lines: expect.anything() } })
      for (const s of streets) expect(Math.abs(s.turn)).toBeLessThanOrEqual(Math.PI / 2)
      expect(new Set(streets.map((s) => s.name)).size).toBeGreaterThan(scale > 0.5 ? 4 : 0)
    }
  // Who stands beside a place hides nothing of its name: it goes to another side of the icon.
  const aid = () => namesOn(all, 1.66, NORTH_UP, writing).places.find((p) => p.of.id === 'aid')!
  const at = { x: aid().text!.x, y: aid().text!.y, r: 10 }
  const { text, x, y } = namesOn(all, 1.66, NORTH_UP, writing, [at]).places.find((p) => p.of.id === 'aid')!
  expect([x, y]).toEqual([aid().x, aid().y])
  expect(Math.abs(text!.x - at.x) > text!.w / 2 + at.r || Math.abs(text!.y - at.y) > writing.linePx / 2 + at.r).toBe(true)
  // Larger, more of it; and all of the places in the end.
  const shown = [0.3, 0.92, 1.66, 6].map((scale) => namesOn(all, scale, NORTH_UP, writing).places.length)
  expect(shown).toEqual([...shown].sort((a, b) => a - b))
  expect(shown[3]).toBe(all.length)
})

test('on the map are the places of use and those of a name anyone knows, and no small business besides', () => {
  const named = placesOnMap('orlo').flatMap((l) => l.name ?? [])
  const known = ['ALBA Apartments', 'Bank of America', 'Chase', 'Chase', 'Chase', 'Costco', 'Costco Gasoline', "McDonald's", 'ORLO Apartments', 'Reeds Indoor Shooting Range'] as const
  expect(named.sort()).toEqual([...known.map(nameOf), 'Saint James Park WEAT 救护站', 'Santa Clara Caltrain Station', 'Santa Clara Police Department', 'WEAT 作战中心', 'WEAT 救护站'].sort())
})

test('who has no home yet sees one wherever they may have one; who has, theirs alone', () => {
  const homes = (flat: string | null) => placesOnMap(flat).filter((l) => l.kind === 'home').map((l) => l.id)
  expect(homes(null).sort()).toEqual(HOMES.map((h) => h.id).sort())
  expect(homes('alba')).toEqual(['alba'])
})

test('a place is told by the smallest named thing it is in, and the street by it', () => {
  expect(namesAt(90, 660)).toMatchObject({ area: 'Costco' })
  // (Within a larger one, that has a name too.)
  expect(namesAt(780, 540).area).toBe('Parking Structure 4')
  expect(namesAt(833, 344).street).toBe('Coleman Avenue')
  expect(namesAt(560, 640).street).toBeNull()
  expect([altitudeOf(560, 13.5, 640), altitudeOf(5000, 7, 100)]).toEqual([17.5, 27])
})

test('the line of the scale is a round number of metres, as long as it is on the screen', () => {
  for (const [pxPerMetre, metres] of [[134, 1], [40, 2], [39, 2], [16, 5], [6, 10], [0.8, 100], [0.2, 200], [0.08, 1000], [0.03, 2000]]) expect(scaleLine(pxPerMetre, 80)).toEqual({ metres, px: metres * pxPerMetre })
})
