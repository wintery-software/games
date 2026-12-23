// Where the war went over the area, told by hand: how badly each part of it was struck, where soldiers and police held a
// line, and what is to be left as it is. All else that lies about follows from these, by chance (ruin.ts).

import type { SpillKind, StandKind } from './ruinModel'

/** Struck so badly (`k`, 0 to 1) at its middle, and less and less to `r` from it (m). */
export const STRUCK = [
  // The police station, the way into it, and what it was held for.
  { x: 312, z: 902, r: 105, k: 1 },
  { x: 386, z: 965, r: 60, k: 0.9 },
  // The aid station in the park.
  { x: 512, z: 552, r: 62, k: 0.8 },
  // The pumps, and the shop as large as a street.
  { x: 200, z: 680, r: 85, k: 1 },
  { x: 175, z: 620, r: 80, k: 0.9 },
  // Before the first door most people come to.
  { x: 588, z: 512, r: 46, k: 0.85 },
  { x: 433, z: 512, r: 45, k: 0.7 },
  // The great crossings.
  { x: 86, z: 965, r: 65, k: 0.9 },
  { x: 539, z: 1004, r: 65, k: 0.8 },
  { x: 632, z: 348, r: 55, k: 0.85 },
  { x: 705, z: 345, r: 50, k: 0.7 },
  { x: 493, z: 399, r: 45, k: 0.7 },
  { x: 204, z: 482, r: 50, k: 0.75 },
  { x: 560, z: 330, r: 45, k: 0.65 },
  // The airfield's gate.
  { x: 720, z: 250, r: 70, k: 0.6 },
  // West of the tracks: where the boulevard is crossed.
  { x: -292, z: 395, r: 60, k: 0.8 },
  { x: -637, z: -150, r: 65, k: 0.85 },
  { x: -1200, z: -692, r: 75, k: 0.8 },
  // And the expressway, and the way under the freeway.
  { x: -1762, z: -455, r: 60, k: 0.85 },
  { x: -1810, z: -900, r: 70, k: 0.8 },
  // The gun shop everyone went to.
  { x: -2205, z: -715, r: 60, k: 0.75 },
] as const
/** The wide streets everyone took to get out, and how badly they were struck all along, to so far from their middle (m). */
export const WIDE_STREETS = ['Coleman Avenue', 'El Camino Real', 'West Brokaw Road', 'The Alameda', 'De La Cruz Boulevard', 'Central Expressway', 'Lafayette Street', 'Bayshore Freeway'] as const
export const STREET_K = 0.5
export const STREET_R = 34
/** And everywhere. */
export const LEAST = 0.14

/** Nothing is put here: x and z, from and to. The way under the tracks with its ramps and steps, and Orlo's and Costco's own ways in. */
export const LEFT_ALONE = [
  [480, 790, 489, 860],
  [455, 850, 504, 867],
  [447, 820, 504, 832],
  [411, 778, 490, 803],
  [536, 500, 549, 512],
  [147, 587, 168, 608],
  [164, 628, 171, 662],
  [180, 653, 203, 695],
  // Before the gun shop's door.
  [-2206, -743, -2189, -728],
  // Where one drives in from the edge of the map.
  [-1022, 88, -996, 114],
] as const
/** These walls stay as they are too, up to so high over the ground (m). */
export const WALLS_ALONE = [
  [534, 498, 552, 506],
  [145, 580, 168, 612],
  [160, 628, 168, 662],
  [-2207, -740, -2188, -727],
] as const

/** What has become of these walls, told by hand: x and z, from and to; their glass, and what is sprayed on those with room for it. */
export const WALLS_TOLD = [
  // Costco's tire shop: its windows boarded up in good time.
  { at: [160, 632, 168, 641], glass: 'boarded' },
  { at: [160, 641, 168, 645.5], glass: 'boarded', text: 'NO TIRES' },
] as const satisfies readonly { at: readonly [number, number, number, number]; glass: 'boarded' | 'broken'; text?: string }[]

/** What was put before a store as it was shut, piece by piece: `turn` as `LINES` has it. */
export const PUT = [
  // Costco: a line of concrete before its shutter, wire before that, and what its people loaded last left at the side.
  { kind: 'barrier', x: 158.9, z: 590.9, turn: 2.36 }, { kind: 'barrier', x: 156.6, z: 588.7, turn: 2.3 }, { kind: 'barrier', x: 161.2, z: 593.2, turn: 2.42 },
  { kind: 'wire', x: 159.2, z: 588.4, turn: 2.36 }, { kind: 'wire', x: 161.6, z: 590.7, turn: 2.36 },
  { kind: 'sign', x: 162.4, z: 587.6, turn: 2.36 },
  // Marshalls: what came down as it burnt.
  { kind: 'rubble', x: 391.8, z: 507.6, turn: 0.1 }, { kind: 'bricks', x: 388.9, z: 507, turn: 0 }, { kind: 'ash', x: 392, z: 505.4, turn: 0 }, { kind: 'glass', x: 387, z: 507.8, turn: 0 },
] as const satisfies readonly { kind: StandKind | SpillKind; x: number; z: number; turn: number }[]

/** Where a line was held across a street: its middle, and the way the street goes there (rad, from +z towards +x). `kind`: who held it. */
export const LINES = [
  { x: 566, z: 516, turn: Math.PI / 2, kind: 'army' },
  { x: 588, z: 588, turn: 0, kind: 'police' },
  { x: 455, z: 516, turn: Math.PI / 2, kind: 'police' },
  { x: 360, z: 940, turn: 2.4, kind: 'police' },
  { x: 232, z: 482, turn: Math.PI / 2, kind: 'army' },
  { x: 600, z: 345, turn: Math.PI / 2, kind: 'army' },
  { x: 130, z: 965, turn: 2.1, kind: 'army' },
  { x: 500, z: 1000, turn: 2.1, kind: 'police' },
  { x: 493, z: 425, turn: 0, kind: 'army' },
  { x: 740, z: 345, turn: Math.PI / 2, kind: 'army' },
  { x: -297, z: 403, turn: 0.68, kind: 'police' },
  { x: -606, z: -106, turn: 0.57, kind: 'army' },
  { x: -1753, z: -430, turn: 0.59, kind: 'army' },
  { x: -2150, z: -765, turn: 1.87, kind: 'police' },
] as const satisfies readonly { x: number; z: number; turn: number; kind: 'army' | 'police' }[]

/** Shells came down here: how far each blew (m). */
export const SHELLS = [
  { x: 578.5, z: 508, r: 2.6 }, { x: 599, z: 505, r: 2.2 }, { x: 528, z: 522.5, r: 2 }, { x: 497, z: 541, r: 2.8 }, { x: 546, z: 552, r: 2.4 },
  { x: 480, z: 556, r: 3 }, { x: 572, z: 545, r: 2.6 }, { x: 330, z: 938, r: 3 }, { x: 301, z: 931, r: 2.4 }, { x: 255, z: 890, r: 2.6 },
  { x: 372, z: 905, r: 2.8 }, { x: 205, z: 640, r: 2.8 }, { x: 188, z: 706, r: 2.6 }, { x: 222, z: 672, r: 3 }, { x: 240, z: 610, r: 2.4 },
  { x: 212, z: 560, r: 2.8 }, { x: 95, z: 942, r: 3 }, { x: 70, z: 985, r: 2.4 }, { x: 402, z: 945, r: 2.6 }, { x: 556, z: 985, r: 3 },
  { x: 615, z: 330, r: 2.8 }, { x: 655, z: 366, r: 2.6 }, { x: 690, z: 325, r: 3 }, { x: 510, z: 380, r: 2.8 }, { x: 472, z: 410, r: 2.4 },
  { x: 725, z: 230, r: 3 }, { x: 760, z: 262, r: 2.6 }, { x: 560, z: 312, r: 2.4 }, { x: 436, z: 455, r: 2.6 }, { x: 186, z: 470, r: 2.6 },
  { x: -279, z: 381, r: 2.6 }, { x: -319, z: 351, r: 2.8 }, { x: -240, z: 356, r: 2.4 }, { x: -656, z: -152, r: 2.8 }, { x: -636, z: -198, r: 2.4 },
  { x: -699, z: -141, r: 3 }, { x: -1170, z: -687, r: 3 }, { x: -1182, z: -660, r: 2.6 }, { x: -1150, z: -721, r: 2.4 }, { x: -1782, z: -496, r: 2.8 },
  { x: -1779, z: -430, r: 3 }, { x: -1723, z: -428, r: 2.4 }, { x: -1740, z: -892, r: 2.8 }, { x: -1842, z: -805, r: 2.6 }, { x: -2265, z: -704, r: 2.8 },
  { x: -2192, z: -681, r: 2.6 },
] as const

/** Buildings that burnt, told by hand; others did by chance. A place at the wall, how far the fire went (m), and from how high over the building's foot to how much higher. */
export const BURNT = [
  { x: 572, z: 501.5, r: 12, from: 4, high: 16 }, { x: 611, z: 517, r: 13, from: 0, high: 15 }, { x: 604, z: 478, r: 11, from: 3, high: 12 }, { x: 505, z: 501.5, r: 10, from: 6, high: 10 },
  { x: 288, z: 905, r: 13, from: 0, high: 9 }, { x: 330, z: 920, r: 12, from: 0, high: 9 },
  // Marshalls.
  { x: 391.5, z: 509.6, r: 15, from: 0, high: 12 },
] as const

/** What still burns so that its smoke is seen streets away: a wreck, a store, a roof. */
export const COLUMNS = [
  { x: 606, z: 498, size: 1 }, { x: 236, z: 700, size: 1.3 }, { x: 345, z: 925, size: 1 }, { x: 120, z: 985, size: 1.1 }, { x: 655, z: 330, size: 1.2 },
  { x: 470, z: 700, size: 1.2 }, { x: 420, z: 460, size: 0.9 }, { x: 740, z: 215, size: 1.4 }, { x: 575, z: 975, size: 1 }, { x: 900, z: 600, size: 1.2 },
  { x: 90, z: 540, size: 1 }, { x: 850, z: 420, size: 1 }, { x: 150, z: 260, size: 1.1 }, { x: 330, z: 300, size: 1 },
  { x: -322, z: 399, size: 1 }, { x: -428, z: 860, size: 1.1 }, { x: -717, z: -165, size: 1.2 }, { x: -927, z: -329, size: 1 }, { x: -735, z: -578, size: 1.3 },
  { x: -1266, z: -772, size: 1.1 }, { x: -1815, z: -421, size: 1.2 }, { x: -1863, z: -834, size: 1 }, { x: -2310, z: -640, size: 1.1 }, { x: -2640, z: -380, size: 1.2 },
] as const
