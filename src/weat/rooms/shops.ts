// The shops still open (shops.ts), inside: each boarded up and barred, with its shelves to buy from.

import type { Fixture, Place, RoomPlan, Side } from '../rooms'
import { SHELF_NAMES, type Shelf } from '../shops'

/** Something that only stands there. */
const thing = (kind: string, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${kind}-${id}`, kind, x, z, w, d, faces })
/** A shelf to buy from: `of`, what is on it. (Its id begins with it: `shelfIn`.) */
const shelf = (kind: string, of: Shelf, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${of}-${id}`, kind, x, z, w, d, faces, name: SHELF_NAMES[of], does: 'shop' })
/** A till, behind its bars: all the shop has. */
const till = (id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `till-${id}`, kind: 'till', x, z, w, d, faces, name: '收银台', does: 'shop' })
/** What is on a shelf, by its id; null: a till. */
export const shelfIn = (id: string): Shelf | null => {
  const of = id.split('-')[0]
  return Object.hasOwn(SHELF_NAMES, of) ? (of as Shelf) : null
}

/** A warehouse: steel racks in long aisles, the cold rooms at the back, the tills and the way out in front. */
const WAREHOUSE: RoomPlan = {
  look: 'market',
  w: 38,
  d: 26,
  h: 6,
  door: { side: 'south', at: 17, w: 4 },
  walls: [],
  fixtures: [
    // Along the back wall, all cold.
    ...[2, 8, 14].map((x, i) => shelf('cooler', 'fresh', `cold${i}`, x, 0, 5, 1, 'south')),
    ...[20, 26].map((x, i) => shelf('cooler', 'drink', `cold${i}`, x, 0, 5, 1, 'south')),
    shelf('cooler', 'fresh', 'cold3', 32, 0, 4, 1, 'south'),
    // The racks, back to back.
    ...(
      [
        ['food', 4, 4],
        ['food', 4, 8],
        ['drink', 4, 12],
        ['food', 14, 4],
        ['food', 14, 8],
        ['clothing', 14, 12],
        ['medicine', 24, 4],
        ['weapon', 24, 8],
        ['clothing', 24, 12],
      ] as const
    ).map(([of, x, z]) => shelf('rack', of, `rack${x}-${z}`, x, z, 7, 2, 'south')),
    // Bins of fruit and greens, on pallets.
    ...[3, 6, 9].map((x) => shelf('bin', 'fresh', `bin${x}`, x, 16, 2, 2, 'south')),
    ...[26, 29].map((x) => thing('pallet', `${x}`, x, 16, 2, 2, 'south')),
    // The tyres.
    ...[5, 8, 11].map((z) => thing('tires', `${z}`, 37, z, 1, 2, 'west')),
    thing('lift', 'car', 33, 5, 2, 4, 'west'),
    // The tills, and what is piled up round the way in.
    ...[7, 11, 23, 27].map((x) => till(`${x}`, x, 20, 1, 3, 'east')),
    thing('carts', 'west', 13, 25, 3, 1, 'north'),
    thing('barricade', 'west', 14, 23, 2, 1, 'south'),
    thing('barricade', 'east', 22, 24, 2, 1, 'south'),
    thing('sandbags', 'east', 22, 25, 3, 1, 'north'),
    thing('bench', 'court', 31, 21, 2, 2, 'south'),
    thing('bench', 'court2', 34, 21, 2, 2, 'south'),
    thing('grill', 'court', 31, 25, 5, 1, 'north'),
    thing('boards', 'west', 0, 20, 1, 3, 'east'),
    thing('generator', 'west', 0, 23, 2, 2, 'east'),
  ],
  isSafe: true,
  isPrivate: false,
  light: 'bright',
}

/** A petrol station's shop: one room, the till caged. */
const STATION: RoomPlan = {
  look: 'station',
  w: 12,
  d: 9,
  h: 3,
  door: { side: 'south', at: 5, w: 2 },
  walls: [],
  fixtures: [
    ...[1, 4].map((x, i) => shelf('cooler', 'drink', `cold${i}`, x, 0, 3, 1, 'south')),
    shelf('cooler', 'fresh', 'cold', 7, 0, 3, 1, 'south'),
    shelf('shelf', 'food', 'one', 2, 3, 4, 1, 'south'),
    shelf('shelf', 'food', 'two', 2, 5, 4, 1, 'south'),
    till('one', 9, 3, 1, 4, 'west'),
    thing('coffee', 'bar', 0, 2, 1, 2, 'east'),
    shelf('stand', 'medicine', 'stand', 0, 5, 1, 1, 'east'),
    thing('ice', 'chest', 0, 7, 1, 2, 'east'),
    thing('boards', 'south', 2, 8, 2, 1, 'north'),
    thing('sandbags', 'south', 8, 8, 2, 1, 'north'),
  ],
  isSafe: true,
  isPrivate: false,
  light: 'bright',
}

/** A gun shop with a range of three lanes beside it. */
const GUNS: RoomPlan = {
  look: 'guns',
  w: 20,
  d: 12,
  h: 3.2,
  door: { side: 'east', at: 8, w: 2 },
  walls: [
    // Between the shop and the range; open at its end.
    { x: 9, z: 0, w: 1, d: 8 },
  ],
  fixtures: [
    ...[11, 14].map((x) => shelf('gunwall', 'gun', `wall${x}`, x, 0, 3, 1, 'south')),
    shelf('gunwall', 'weapon', 'wall17', 17, 0, 2, 1, 'south'),
    shelf('showcase', 'gun', 'case', 11, 2, 3, 1, 'south'),
    shelf('showcase', 'ammo', 'case', 14, 2, 3, 1, 'south'),
    till('one', 17, 2, 2, 1, 'south'),
    shelf('stand', 'clothing', 'vests', 11, 6, 2, 1, 'south'),
    thing('safe', 'one', 19, 4, 1, 1, 'west'),
    thing('safe', 'two', 19, 5, 1, 1, 'west'),
    thing('workbench', 'one', 13, 11, 3, 1, 'north'),
    thing('sandbags', 'door', 17, 11, 2, 1, 'north'),
    // The range: its lanes run north.
    ...[1, 4, 7].map((x) => thing('target', `${x}`, x, 0, 1, 1, 'south')),
    // (A way round them, to the targets.)
    ...[0, 3].map((x) => thing('booth', `${x}`, x, 8, 3, 1, 'south')),
    thing('booth', '6', 6, 8, 2, 1, 'south'),
    thing('boards', 'west', 0, 10, 1, 2, 'east'),
  ],
  isSafe: true,
  isPrivate: false,
  light: 'warm',
}

/** A clothes shop, with rooms to change in. */
const CLOTHES: RoomPlan = {
  look: 'clothes',
  w: 16,
  d: 11,
  h: 3.4,
  door: { side: 'north', at: 7, w: 2 },
  walls: [],
  fixtures: [
    ...[1, 1, 11, 11].map((x, i) => shelf('rail', 'clothing', `rail${i}`, x, 2 + (i % 2) * 3, 4, 1, 'south')),
    shelf('folded', 'clothing', 'table', 7, 4, 2, 2, 'north'),
    shelf('shoes', 'clothing', 'shoes', 15, 7, 1, 3, 'west'),
    till('one', 6, 8, 4, 1, 'north'),
    ...[1, 3].map((x): Fixture => ({ ...thing('fitting', `${x}`, x, 9, 2, 2, 'north'), name: '试衣间', does: 'dress' })),
    thing('mirror', 'one', 0, 7, 1, 1, 'east'),
    thing('mannequin', 'west', 5, 0, 1, 1, 'north'),
    thing('mannequin', 'east', 10, 0, 1, 1, 'north'),
    thing('boards', 'west', 1, 0, 3, 1, 'south'),
    thing('boards', 'east', 12, 0, 3, 1, 'south'),
  ],
  isSafe: true,
  isPrivate: false,
  light: 'bright',
}

export const SHOP_ROOMS: Record<string, RoomPlan> = { market: WAREHOUSE, station: STATION, guns: GUNS, clothes: CLOTHES }
// (No shop on this land sells guns or clothes, so two real ones of the town have moved into empty units: Reed’s Indoor
// Range, of 1100 Duane Avenue, and Marshalls, of 535 Coleman Avenue.)
export const SHOP_PLACES: Place[] = [
  { id: 'costco', room: 'market', name: 'Costco', area: 'Costco', /** (Open all across as long as it is open, with a shutter for the night.) */ doors: [{ x: 154.4, z: 594.5, faces: [Math.SQRT1_2, -Math.SQRT1_2], w: 5.2, kind: 'shutter' }] },
  { id: 'costco-gas', room: 'station', name: 'Costco Gasoline', doors: [{ x: 192, z: 697.5, faces: 'east', w: 2 }] },
  { id: 'coleman-guns', room: 'guns', name: 'Reed’s Indoor Range', doors: [{ x: 554.1, z: 332, faces: 'east', w: 3.3 }] },
  { id: 'coleman-clothes', room: 'clothes', name: 'Marshalls', doors: [{ x: 391.5, z: 509.6, faces: 'north', w: 3.7 }] },
]
