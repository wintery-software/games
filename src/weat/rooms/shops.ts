// The shops still open (shops.ts), inside: each boarded up and barred, with its shelves to buy from.

import { nameOf } from '../brands'
import { wholeOf, type Fixture, type Place, type RoomPlan, type Side } from '../rooms'
import { RANGE_D } from '../range'
import { SHELVES, type Shelf } from '../shops'

/** Something that only stands there. */
export const thing = (kind: string, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${kind}-${id}`, kind, x, z, w, d, faces })
/** A shelf to buy from: `of`, what is on it. (Its id begins with it: `shelfIn`.) */
export const shelf = (kind: string, of: Shelf, id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `${of}-${id}`, kind, x, z, w, d, faces, name: `weat.kind.${of}`, does: 'shop' })
/** A till: all the shop has. */
const till = (id: string, x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: `till-${id}`, kind: 'till', x, z, w, d, faces, name: 'weat.thing.till', does: 'shop' })
/** Where whoever serves gives out errands and work, too. */
const served = (f: Fixture): Fixture => ({ ...f, giver: 'weat.thing.clerk' })
/** What is to be moved (work.ts), and where to: they only stand there until the work is taken. */
export const crates = (x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: 'crates', kind: 'crates', x, z, w, d, faces, name: 'weat.thing.crates', does: 'haul' })
export const pallet = (x: number, z: number, w: number, d: number, faces: Side): Fixture => ({ id: 'pallet', kind: 'pallet', x, z, w, d, faces, name: 'weat.thing.pallet', does: 'stow' })
/** One no higher than the waist: shots go over it. */
const low = (f: Fixture): Fixture => ({ ...f, isLow: true })
/** What is on a shelf, by its id; null: a till, or a counter of several shelves (all of a shop's goods are to be had at each). */
export const shelfIn = (id: string): Shelf | null => {
  const of = id.split('-')[0]
  return (SHELVES as readonly string[]).includes(of) ? (of as Shelf) : null
}

/**
 * The booth of the petrol station's keepers, among its pumps: it sells what they had. Whoever keeps it stays in a cage of
 * steel and thick glass, shut on every side and overhead, with the till and what works the pumps; its door is locked, and
 * leads outside. All of it is solid: no one comes in, and no shot. They serve through the till in its front.
 */
const STATION: RoomPlan = {
  look: 'station',
  w: 13,
  d: 8,
  h: 2.8,
  door: { side: 'south', at: 5, w: 2 },
  walls: [],
  fixtures: [
    wholeOf('coolers', 'weat.thing.coolers', [shelf('cooler', 'drink', 'cold', 0, 0, 3, 1, 'south'), shelf('cooler', 'fresh', 'cold', 3, 0, 2, 1, 'south')]),
    { ...thing('cage', 'one', 8, 0, 5, 4, 'south'), isAround: true },
    thing('pumpDesk', 'one', 8, 0, 4, 1, 'south'),
    served(till('one', 9, 3, 3, 1, 'south')),
    wholeOf('food-shelves', 'weat.kind.food', [shelf('shelf', 'food', 'one', 2, 2, 4, 1, 'south'), shelf('shelf', 'food', 'two', 2, 4, 4, 1, 'south')]),
    shelf('stand', 'medicine', 'stand', 0, 2, 1, 1, 'east'),
    thing('extinguishers', 'one', 0, 4, 1, 1, 'east'),
    crates(9, 7, 2, 1, 'north'),
    pallet(0, 3, 1, 1, 'east'),
    thing('cones', 'one', 12, 7, 1, 1, 'north'),
    thing('sandbags', 'south', 0, 7, 3, 1, 'north'),
  ],
  isSafe: true,
  isPrivate: false,
  light: 'bright',
}

/**
 * Reed's: its shop, the long guns stood along one wall over lit trays of pistols with the glass counters before them;
 * and, through the wall, its range of twenty lanes (range.ts). Between the two lies a small room with a door at each
 * end, neither before the other: with both shut, little of one is heard in the other.
 */
const GUNS: RoomPlan = {
  look: 'guns',
  w: 30,
  d: 40,
  h: 3.2,
  door: { side: 'east', at: 33, w: 2 },
  walls: [
    { x: 0, z: 27, w: 27, d: 1 },
    { x: 29, z: 27, w: 1, d: 5 },
    { x: 24, z: 28, w: 1, d: 4 },
    { x: 27, z: 31, w: 2, d: 1 },
  ],
  swings: [
    { id: 'range', x: 27, z: 27, w: 2, d: 1, joins: ['range', 'lock'], signs: ['STORE', 'RANGE'] },
    { id: 'shop', x: 25, z: 31, w: 2, d: 1, joins: ['lock', 'shop'], signs: ['STORE', 'RANGE'] },
  ],
  zones: [
    { id: 'shop', at: { x: 0, z: 32, w: 30, d: 8 } },
    { id: 'shop', at: { x: 0, z: 28, w: 24, d: 4 } },
    { id: 'lock', at: { x: 25, z: 28, w: 4, d: 3 } },
    { id: 'range', at: { x: 0, z: 0, w: 30, d: 27 }, echoes: true },
  ],
  fixtures: [
    // The range: two lanes to each.
    ...Array.from({ length: 10 }, (_, i) => low({ ...thing('lanes', `${i * 2 + 1}`, i * 3, RANGE_D, 3, 1, 'south'), name: 'weat.thing.lane', does: 'lane' })),
    ...[3, 13].map((x) => low(thing('gunBench', `${x}`, x, 26, 5, 1, 'north'))),
    low(thing('brass', 'one', 21, 26, 1, 1, 'north')),
    // The counter, and the wall behind it: one thing to who buys there.
    served(wholeOf('counter', 'weat.thing.counter', [
      low(shelf('showcase', 'gun', 'case', 3, 30, 4, 1, 'south')),
      low(shelf('showcase', 'gun', 'case7', 7, 30, 4, 1, 'south')),
      low(shelf('showcase', 'ammo', 'case', 11, 30, 4, 1, 'south')),
      low(till('one', 15, 30, 2, 1, 'south')),
      ...[2, 5, 8, 11].map((x) => shelf('gunwall', 'gun', `wall${x}`, x, 28, 3, 1, 'south')),
      shelf('gunwall', 'weapon', 'wall14', 14, 28, 3, 1, 'south'),
    ])),
    // What else is sold, and what is mended.
    thing('gridwall', 'one', 18, 28, 3, 1, 'south'),
    thing('gridwall', 'two', 21, 28, 3, 1, 'south'),
    shelf('stand', 'clothing', 'vests', 21, 31, 2, 1, 'south'),
    low(thing('rounds', 'one', 13, 33, 3, 1, 'south')),
    low(thing('rounds', 'two', 8, 33, 3, 1, 'south')),
    ...[4, 5, 6].map((x) => thing('safe', `${x}`, x, 39, 1, 1, 'north')),
    low(thing('workbench', 'one', 0, 33, 1, 3, 'east')),
    thing('boards', 'south', 11, 39, 2, 1, 'north'),
    thing('boards', 'south2', 16, 39, 2, 1, 'north'),
    low(thing('sandbags', 'door', 29, 38, 1, 2, 'west')),
  ],
  staff: {
    n: [3, 5],
    zone: 'shop',
    posts: [
      ...[4.5, 8, 11.5, 15.4].map((x) => ({ x, z: 29.5, faces: 'south' as const, isAtCounter: true })),
      { x: 1.6, z: 34.5, faces: 'west' },
      { x: 20.4, z: 29.7, faces: 'north' },
      { x: 23.5, z: 33.2, faces: 'south' },
      { x: 26.6, z: 36.8, faces: 'east' },
      { x: 5.6, z: 37.8, faces: 'south' },
      { x: 13.5, z: 36.4, faces: 'north' },
    ],
  },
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
