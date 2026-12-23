// The shops still open (shops.ts), inside: each boarded up and barred, with its shelves to buy from.

import type { Fixture, Place, RoomPlan, Side } from '../rooms'
import { SHELF_NAMES, type Shelf } from '../shops'

/** Something that only stands there. */
export const thing = (kind: string, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${kind}-${id}`, kind, x, z, w, d, faces })
/** A shelf to buy from: `of`, what is on it. (Its id begins with it: `shelfIn`.) */
export const shelf = (kind: string, of: Shelf, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${of}-${id}`, kind, x, z, w, d, faces, name: SHELF_NAMES[of], does: 'shop' })
/** A till, behind its bars: all the shop has. */
const till = (id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `till-${id}`, kind: 'till', x, z, w, d, faces, name: '收银台', does: 'shop' })
/** What is on a shelf, by its id; null: a till. */
export const shelfIn = (id: string): Shelf | null => {
  const of = id.split('-')[0]
  return Object.hasOwn(SHELF_NAMES, of) ? (of as Shelf) : null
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

export const SHOP_ROOMS: Record<string, RoomPlan> = { station: STATION, guns: GUNS }
// (No shop on this land sells guns or clothes, so two real ones of the town have moved into empty units: Reed’s Indoor
// Range, of 1100 Duane Avenue, and Marshalls, of 535 Coleman Avenue. The large stores no longer trade, each for its own
// reason: signs.ts SHUT_SIGNS.)
export const SHOP_PLACES: Place[] = [
  { id: 'costco', room: null, name: 'Costco', area: 'Costco', isShut: true, doors: [{ x: 154.4, z: 594.5, faces: [Math.SQRT1_2, -Math.SQRT1_2], w: 5.2 }] },
  { id: 'costco-gas', room: 'station', name: 'Costco Gasoline', doors: [{ x: 192, z: 697.5, faces: 'east', w: 2 }] },
  { id: 'coleman-guns', room: 'guns', name: 'Reed’s Indoor Range', doors: [{ x: 554.1, z: 332, faces: 'east', w: 3.3 }] },
  { id: 'coleman-clothes', room: null, name: 'Marshalls', isShut: true, doors: [{ x: 391.5, z: 509.6, faces: 'north', w: 3.7 }] },
]
