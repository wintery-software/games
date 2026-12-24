// The shops still open (shops.ts), inside: each boarded up and barred, with its shelves to buy from.

import { nameOf } from '../brands'
import type { Fixture, Place, RoomPlan, Side } from '../rooms'
import { SHELVES, type Shelf } from '../shops'

/** Something that only stands there. */
export const thing = (kind: string, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${kind}-${id}`, kind, x, z, w, d, faces })
/** A shelf to buy from: `of`, what is on it. (Its id begins with it: `shelfIn`.) */
export const shelf = (kind: string, of: Shelf, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${of}-${id}`, kind, x, z, w, d, faces, name: `weat.kind.${of}`, does: 'shop' })
/** A till, behind its bars: all the shop has. */
const till = (id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `till-${id}`, kind: 'till', x, z, w, d, faces, name: 'weat.thing.till', does: 'shop' })
/** Where what is asked for is written up (errands.ts). */
export const errandBoard = (x: number, z: number, faces: 'east' | 'west'): Fixture => ({ id: 'errands', kind: 'errandBoard', x, z, w: 1, d: 2, faces, name: 'weat.thing.errands', does: 'errand' })
/** What is to be moved (work.ts), and where to. */
export const crates = (x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: 'crates', kind: 'crates', x, z, w, d, faces, name: 'weat.thing.crates', does: 'haul' })
export const pallet = (x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: 'pallet', kind: 'pallet', x, z, w, d, faces, name: 'weat.thing.pallet', does: 'stow' })
/** What is on a shelf, by its id; null: a till. */
export const shelfIn = (id: string): Shelf | null => {
  const of = id.split('-')[0]
  return (SHELVES as readonly string[]).includes(of) ? (of as Shelf) : null
}

/** The booth of the petrol station's keepers, among its pumps: glass on every side, what works the pumps under it; now it sells what they had. */
const STATION: RoomPlan = {
  look: 'station',
  w: 11,
  d: 8,
  h: 2.8,
  door: { side: 'south', at: 5, w: 2 },
  walls: [],
  fixtures: [
    shelf('cooler', 'drink', 'cold', 0, 0, 3, 1, 'south'),
    shelf('cooler', 'fresh', 'cold', 3, 0, 2, 1, 'south'),
    thing('pumpDesk', 'one', 6, 0, 4, 1, 'south'),
    shelf('shelf', 'food', 'one', 2, 2, 4, 1, 'south'),
    shelf('shelf', 'food', 'two', 2, 4, 4, 1, 'south'),
    till('one', 9, 2, 1, 3, 'west'),
    shelf('stand', 'medicine', 'stand', 0, 2, 1, 1, 'east'),
    thing('extinguishers', 'one', 0, 4, 1, 1, 'east'),
    errandBoard(0, 5, 'east'),
    crates(8, 7, 2, 1, 'north'),
    pallet(0, 3, 1, 1, 'east'),
    thing('cones', 'one', 10, 7, 1, 1, 'north'),
    thing('sandbags', 'south', 0, 7, 3, 1, 'north'),
  ],
  isSafe: true,
  isPrivate: false,
  light: 'bright',
}

/** So many cells of the gun shop's room, from the north, are its range: 25 yards, and the lanes' booths. */
export const RANGE_D = 23
/**
 * Reed's: its shop, the long guns stood along one wall over lit trays of pistols with the glass counters before them;
 * and, through the wall, its range of twenty lanes of 25 yards.
 */
const GUNS: RoomPlan = {
  look: 'guns',
  w: 30,
  d: 38,
  h: 3.2,
  door: { side: 'east', at: 31, w: 2 },
  walls: [
    { x: 0, z: 27, w: 25, d: 1 },
    { x: 27, z: 27, w: 3, d: 1 },
  ],
  fixtures: [
    // The range: two lanes to each.
    ...Array.from({ length: 10 }, (_, i) => thing('lanes', `${i * 2 + 1}`, i * 3, RANGE_D, 3, 1, 'south')),
    ...[3, 13].map((x) => thing('gunBench', `${x}`, x, 26, 5, 1, 'north')),
    thing('brass', 'one', 21, 26, 1, 1, 'north'),
    // The counter, and the wall behind it.
    ...[2, 5, 8, 11].map((x) => shelf('gunwall', 'gun', `wall${x}`, x, 28, 3, 1, 'south')),
    shelf('gunwall', 'weapon', 'wall14', 14, 28, 3, 1, 'south'),
    shelf('showcase', 'gun', 'case', 3, 30, 4, 1, 'south'),
    shelf('showcase', 'gun', 'case7', 7, 30, 4, 1, 'south'),
    shelf('showcase', 'ammo', 'case', 11, 30, 4, 1, 'south'),
    till('one', 15, 30, 2, 1, 'south'),
    // What else is sold, and what is mended.
    thing('gridwall', 'one', 18, 28, 3, 1, 'south'),
    thing('gridwall', 'two', 21, 28, 3, 1, 'south'),
    shelf('stand', 'clothing', 'vests', 21, 31, 2, 1, 'south'),
    thing('rounds', 'one', 13, 33, 3, 1, 'south'),
    thing('rounds', 'two', 8, 33, 3, 1, 'south'),
    ...[4, 5, 6].map((x) => thing('safe', `${x}`, x, 37, 1, 1, 'north')),
    thing('workbench', 'one', 0, 33, 1, 3, 'east'),
    thing('boards', 'south', 11, 37, 2, 1, 'north'),
    thing('boards', 'south2', 16, 37, 2, 1, 'north'),
    errandBoard(29, 28, 'west'),
    thing('sandbags', 'door', 29, 34, 1, 2, 'west'),
  ],
  isSafe: true,
  isPrivate: false,
  light: 'warm',
}

export const SHOP_ROOMS: Record<string, RoomPlan> = { station: STATION, guns: GUNS }
// (Each is where it really is: Reed’s Indoor Range at 1100 Duane Avenue. The large stores no longer trade: signs.ts
// SHUT_SIGNS.)
export const SHOP_PLACES: Place[] = [
  { id: 'costco', room: null, name: nameOf('Costco'), area: 'Costco', isKnown: true, isShut: true, doors: [{ x: 154.4, z: 594.5, faces: [Math.SQRT1_2, -Math.SQRT1_2], w: 5.2 }] },
  { id: 'costco-gas', room: 'station', name: nameOf('Costco Gasoline'), doors: [{ x: 192, z: 697.5, faces: 'east', w: 2 }] },
  { id: 'reeds', room: 'guns', name: nameOf('Reeds Indoor Shooting Range'), doors: [{ x: -2197.7, z: -734, faces: [-0.535, -0.845], w: 3.3 }] },
  // (Nothing: a place in this list that was given up, kept so that those after it keep theirs, and what lies in their rooms.)
  { id: 'none', room: null, name: '', isShut: true },
]
