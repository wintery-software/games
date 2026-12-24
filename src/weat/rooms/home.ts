// A player's home: a flat with one bedroom, the same for everyone, reached from any building of flats.

import { nameOf } from '../brands'
import type { Place, RoomPlan } from '../rooms'
import { numbersAt, presetOf } from '../numbers'

export const INNER_WALL_T = 0.16

// One large room, the kitchen along its north wall and the way out in the south; east of it the bedroom, and the bathroom
// south of that. The walls between them are thin and share their cells with what stands against them (homeModel.ts
// draws them): the column x = 5 and the row z = 6. They are open where a door is, at (5, 3) and (5, 7).
export const HOME: RoomPlan = {
  look: 'home',
  w: 10,
  d: 9,
  h: 2.7,
  door: { side: 'south', at: 3, w: 1 },
  walls: [],
  // (With a gap for each door.)
  thinWalls: [
    { x: 6 - INNER_WALL_T, z: 0, w: INNER_WALL_T, d: 3 },
    { x: 6 - INNER_WALL_T, z: 4, w: INNER_WALL_T, d: 3 },
    { x: 6 - INNER_WALL_T, z: 8, w: INNER_WALL_T, d: 1 },
    { x: 6, z: 6, w: 4, d: INNER_WALL_T },
  ],
  fixtures: [
    // The kitchen, and the table before it. (Each cupboard in it opens on the same store, those under a worktop too.)
    { id: 'cupboard', kind: 'cupboard', x: 0, z: 0, w: 1, d: 1, faces: 'south', name: 'weat.thing.cupboard', does: 'cupboard' },
    { id: 'fridge', kind: 'fridge', x: 1, z: 0, w: 1, d: 1, faces: 'south', name: 'weat.thing.fridge', does: 'fridge' },
    { id: 'counter', kind: 'counter', x: 2, z: 0, w: 1, d: 1, faces: 'south', name: 'weat.thing.cupboard', does: 'cupboard' },
    { id: 'stove', kind: 'stove', x: 3, z: 0, w: 1, d: 1, faces: 'south', name: 'weat.thing.stove', does: 'cook' },
    { id: 'sink', kind: 'sink', x: 4, z: 0, w: 1, d: 1, faces: 'south', name: 'weat.thing.cupboard', does: 'cupboard' },
    { id: 'water', kind: 'water', x: 5, z: 0, w: 1, d: 1, faces: 'south' },
    { id: 'table', kind: 'table', x: 1, z: 3, w: 2, d: 2, faces: 'south', name: 'weat.thing.diningChair', does: 'sit' },
    // The living room.
    { id: 'bookcase', kind: 'bookcase', x: 5, z: 1, w: 1, d: 1, faces: 'west' },
    { id: 'workbench', kind: 'workbench', x: 5, z: 2, w: 1, d: 1, faces: 'west', name: 'weat.thing.workbench', does: 'forge' },
    { id: 'plant', kind: 'plant', x: 5, z: 4, w: 1, d: 1, faces: 'west' },
    { id: 'television', kind: 'television', x: 5, z: 5, w: 1, d: 2, faces: 'west' },
    { id: 'sofa', kind: 'sofa', x: 0, z: 5, w: 1, d: 2, faces: 'east', name: 'weat.thing.sofa', does: 'sit' },
    { id: 'coffeeTable', kind: 'coffeeTable', x: 2, z: 5, w: 1, d: 2, faces: 'east' },
    { id: 'lamp', kind: 'lamp', x: 0, z: 7, w: 1, d: 1, faces: 'east' },
    { id: 'boxes', kind: 'boxes', x: 0, z: 8, w: 1, d: 1, faces: 'north' },
    { id: 'armchair', kind: 'armchair', x: 1, z: 8, w: 1, d: 1, faces: 'north', name: 'weat.thing.sofa', does: 'sit' },
    { id: 'bench', kind: 'bench', x: 5, z: 8, w: 1, d: 1, faces: 'west' },
    // The bedroom.
    { id: 'wardrobe', kind: 'wardrobe', x: 6, z: 0, w: 1, d: 1, faces: 'south', name: 'weat.thing.wardrobe', does: 'dress' },
    { id: 'bed', kind: 'bed', x: 7, z: 0, w: 2, d: 2, faces: 'south', name: 'weat.thing.bed', does: 'sleep' },
    { id: 'nightstand', kind: 'nightstand', x: 9, z: 0, w: 1, d: 1, faces: 'south' },
    { id: 'chair', kind: 'chair', x: 9, z: 3, w: 1, d: 1, faces: 'west', name: 'weat.thing.chair', does: 'sit' },
    { id: 'dresser', kind: 'dresser', x: 8, z: 5, w: 2, d: 1, faces: 'north' },
    // The bathroom.
    { id: 'hamper', kind: 'hamper', x: 6, z: 6, w: 1, d: 1, faces: 'south' },
    { id: 'basin', kind: 'basin', x: 7, z: 6, w: 1, d: 1, faces: 'south' },
    { id: 'toilet', kind: 'toilet', x: 8, z: 6, w: 1, d: 1, faces: 'south' },
    { id: 'towels', kind: 'towels', x: 9, z: 6, w: 1, d: 1, faces: 'south' },
    { id: 'shower', kind: 'shower', x: 9, z: 7, w: 1, d: 2, faces: 'west', name: 'weat.thing.bathtub', does: 'bathe' },
  ],
  isSafe: true,
  isPrivate: true,
  heals: presetOf('home').heals,
  sitHeals: presetOf('home').sit,
  rests: presetOf('home').rests,
  light: 'warm',
}
numbersAt('home', { heals: [HOME, 'heals', 0, 10], sit: [HOME, 'sitHeals', 0, 20], rests: [HOME, 'rests', 0, 20] })

/** The buildings with flats. */
export const HOMES: Place[] = [
  { id: 'orlo', room: 'home', name: nameOf('ORLO Apartments'), area: 'ORLO Apartments', by: ['door', 'gate', 'garage'] },
  { id: 'alba', room: 'home', name: nameOf('ALBA Apartments'), area: 'ALBA Apartments', by: ['door', 'gate', 'garage'] },
]
