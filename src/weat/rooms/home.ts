// A player's home: a flat with one bedroom, the same for everyone, reached from any building of flats.

import type { Place, RoomPlan } from '../rooms'

export const HOME: RoomPlan = {
  look: 'home',
  w: 11,
  d: 9,
  h: 2.7,
  door: { side: 'south', at: 3, w: 1 },
  walls: [
    // Between the living room and the bedroom, and round the bathroom; a gap for each door.
    { x: 6, z: 0, w: 1, d: 1 },
    { x: 6, z: 2, w: 1, d: 4 },
    { x: 7, z: 5, w: 1, d: 1 },
    { x: 9, z: 5, w: 2, d: 1 },
    { x: 6, z: 6, w: 1, d: 3 },
  ],
  fixtures: [
    { id: 'fridge', kind: 'fridge', x: 0, z: 0, w: 1, d: 1, faces: 'south', name: '冰箱', does: 'fridge' },
    { id: 'counter', kind: 'counter', x: 1, z: 0, w: 1, d: 1, faces: 'south' },
    { id: 'stove', kind: 'stove', x: 2, z: 0, w: 1, d: 1, faces: 'south', name: '灶台', does: 'cook' },
    { id: 'sink', kind: 'sink', x: 3, z: 0, w: 1, d: 1, faces: 'south' },
    { id: 'cupboard', kind: 'cupboard', x: 4, z: 0, w: 1, d: 1, faces: 'south', name: '橱柜', does: 'cupboard' },
    { id: 'table', kind: 'table', x: 1, z: 3, w: 2, d: 1, faces: 'south' },
    { id: 'sofa', kind: 'sofa', x: 0, z: 5, w: 1, d: 2, faces: 'east' },
    { id: 'television', kind: 'television', x: 5, z: 5, w: 1, d: 2, faces: 'west' },
    { id: 'rug', kind: 'rug', x: 2, z: 5, w: 2, d: 2, faces: 'south', isFlat: true },
    { id: 'bed', kind: 'bed', x: 9, z: 1, w: 2, d: 2, faces: 'west', name: '床', does: 'sleep' },
    { id: 'wardrobe', kind: 'wardrobe', x: 8, z: 4, w: 2, d: 1, faces: 'north', name: '衣柜', does: 'dress' },
    { id: 'toilet', kind: 'toilet', x: 10, z: 8, w: 1, d: 1, faces: 'north' },
    { id: 'basin', kind: 'basin', x: 10, z: 6, w: 1, d: 1, faces: 'west' },
    { id: 'shower', kind: 'shower', x: 7, z: 8, w: 1, d: 1, faces: 'east' },
  ],
  isSafe: true,
  isPrivate: true,
  heals: 0.4,
  light: 'warm',
}

/** The buildings with flats. */
export const HOMES: Place[] = [
  { id: 'orlo', room: 'home', name: 'ORLO Apartments', area: 'ORLO Apartments', by: ['door', 'gate', 'garage'] },
  { id: 'alba', room: 'home', name: 'ALBA Apartments', area: 'ALBA Apartments', by: ['door', 'gate', 'garage'] },
]
