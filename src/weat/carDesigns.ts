// The finely made cars, each by its lines (m): from the middle of its front, on the ground; its front to +z, `z` first
// where a line is seen from the side. As large as cars.ts says, so that what is struck is what is seen. No maker's mark
// is on any of them. carBody.ts puts them together.

import type { Flat } from './carShapes'
import { BODIES, isTaxi, TAXI } from './cars'

/** Laid on its side: from `u[0]` to `u[1]` round it from the middle of its nose, its lower and its upper edge over the ground at either end. */
export type Patch = { u: Flat; low: Flat; high: Flat }
type Trim = Patch & { c: string; off?: number }

export type CarDesign = {
  /** A body of its size (cars.ts). */
  look: number
  /** Its line from above, from the middle of its nose round its left side to the middle of its tail: across, along. */
  plan: readonly Flat[]
  /** The edge of its hood, its waist and its trunk: how high, from the tail (z) to the nose. */
  top: readonly Flat[]
  /** How far in from that line it lies at its sides, its nose and its tail: from its sill (0) to that edge (1). */
  side: readonly Flat[]
  nose: readonly Flat[]
  tail: readonly Flat[]
  /** How high its sides have their one bend as the game draws it (0: its sill, to 1), if not about their middle. */
  bendsAt?: number
  /** The corners of its cabin: the foot of its front window and the head, the head of its back window and the foot. */
  cabin: readonly [Flat, Flat, Flat, Flat]
  /** The edge of its roof, from the front back. */
  roof: readonly Flat[]
  /** Half as wide as it is, at its waist and at its roof. */
  cabinW: Flat
  /** Its roof and its hood are higher in the middle. */
  roofUp: number
  crown: number
  /** From where to where its doors are, the front one and the back one. */
  doorsAt: readonly [Flat, Flat]
  handleY: number
  /** (`flush`: only their edge is seen.) */
  handle: 'paint' | 'dark' | 'flush'
  /** The windows of a side, and the door each is in. */
  windows: readonly { edge: readonly Flat[]; door: 0 | 1 | null }[]
  /** Dark posts between them. */
  posts: readonly number[]
  spokes: { many: number; w: number; isTwin: boolean }
  /** Its wheels, if not bright. */
  alloy?: string
  lamp: Patch
  tailLamp: Patch
  /** Lines of light in them. */
  lampLines: readonly Trim[]
  tailLines: readonly Trim[]
  trims: readonly Trim[]
  plateY: number
  exhausts: readonly number[]
  /** What is tied to its roof lies from so high up, about so far from its middle. */
  loadAt: readonly [y: number, z: number]
  /** Its back opens whole, with the window. */
  isHatch: boolean
  /** Its roof is glass, from its front window to its back one. */
  isGlassRoof?: boolean
  hasRails: boolean
  rail: string
}

const DARK = '#121416'
const PLASTIC = '#2a2d30'
const CHROME = '#aeb5ba'
const WHITE = '#f6fafc'
const AMBER = '#c9772c'
const RED = '#c8352f'

/** A middling saloon, as most from Japan are: a low nose, a falling roof, slim lamps. */
const SALOON: CarDesign = {
  look: 0,
  plan: [[0, 2.3], [0.34, 2.285], [0.6, 2.215], [0.77, 2.09], [0.85, 1.92], [0.885, 1.7], [0.9, 1.35], [0.9, 0.4], [0.9, -1.2], [0.892, -1.75], [0.86, -2.0], [0.77, -2.17], [0.6, -2.26], [0.32, -2.295], [0, -2.3]],
  top: [[-2.3, 0.965], [-2.1, 0.985], [-1.6, 0.975], [-0.4, 0.94], [0.95, 0.915], [1.5, 0.885], [1.95, 0.81], [2.3, 0.7]],
  side: [[0, 0.075], [0.12, 0.03], [0.3, 0.012], [0.55, 0.004], [0.76, 0], [0.82, 0.018], [0.95, 0.06], [1, 0.1]],
  nose: [[0, 0.13], [0.15, 0.03], [0.45, 0], [0.62, 0.02], [0.8, 0.07], [0.95, 0.16], [1, 0.24]],
  tail: [[0, 0.12], [0.2, 0.02], [0.45, 0], [0.6, 0.05], [0.9, 0.06], [0.97, 0.05], [1, 0.08]],
  cabin: [[0.95, 0.9], [0.2, 1.37], [-0.98, 1.36], [-1.66, 0.965]],
  roof: [[0.2, 1.37], [-0.1, 1.392], [-0.6, 1.39], [-0.98, 1.36]],
  cabinW: [0.775, 0.575],
  roofUp: 0.045,
  crown: 0.045,
  doorsAt: [[0.77, -0.3], [-0.3, -0.99]],
  handleY: 0.755,
  handle: 'paint',
  windows: [
    { edge: [[0.72, 0.955], [0.1, 1.33], [-0.27, 1.345], [-0.27, 0.955]], door: 0 },
    { edge: [[-0.36, 0.955], [-0.36, 1.345], [-0.88, 1.31], [-1.22, 1.075], [-1.2, 0.985]], door: 1 },
  ],
  posts: [-0.315],
  spokes: { many: 5, w: 0.05, isTwin: true },
  lamp: { u: [0.43, 1.12], low: [0.605, 0.665], high: [0.655, 0.765] },
  tailLamp: { u: [4.96, 5.6], low: [0.72, 0.755], high: [0.865, 0.865] },
  lampLines: [
    { c: WHITE, u: [0.47, 1.06], low: [0.612, 0.677], high: [0.63, 0.7] },
    { c: '#59636a', u: [0.6, 0.98], low: [0.642, 0.69], high: [0.665, 0.735] },
    { c: AMBER, u: [1.08, 1.16], low: [0.67, 0.68], high: [0.71, 0.715] },
  ],
  tailLines: [
    { c: RED, u: [5.0, 5.56], low: [0.735, 0.77], high: [0.765, 0.795] },
    { c: '#d9dee0', u: [5.36, 5.56], low: [0.81, 0.81], high: [0.85, 0.85] },
  ],
  trims: [
    // The great mouth under its nose, and a thin line over it from lamp to lamp.
    { c: DARK, u: [0, 0.52], low: [0.29, 0.33], high: [0.52, 0.47] },
    { c: DARK, u: [0, 0.44], low: [0.6, 0.605], high: [0.63, 0.635] },
    { c: PLASTIC, u: [0, 0.6], low: [0.335, 0.36], high: [0.35, 0.372], off: 0.012 },
    { c: PLASTIC, u: [0, 0.58], low: [0.4, 0.41], high: [0.414, 0.42], off: 0.012 },
    { c: PLASTIC, u: [0, 0.55], low: [0.46, 0.45], high: [0.474, 0.46], off: 0.012 },
    { c: DARK, u: [0.66, 0.86], low: [0.34, 0.33], high: [0.47, 0.5] },
    { c: WHITE, u: [0.7, 0.8], low: [0.39, 0.39], high: [0.425, 0.43], off: 0.014 },
    { c: PLASTIC, u: [5.02, 5.95], low: [0.25, 0.25], high: [0.37, 0.4] },
    { c: RED, u: [5.02, 5.2], low: [0.42, 0.42], high: [0.45, 0.45] },
    { c: CHROME, u: [5.62, 5.95], low: [0.845, 0.845], high: [0.862, 0.862], off: 0.012 },
    { c: PLASTIC, u: [1.75, 4.05], low: [0.205, 0.205], high: [0.245, 0.245] },
  ],
  plateY: 0.62,
  exhausts: [-0.52],
  loadAt: [1.42, -0.42],
  isHatch: false,
  hasRails: false,
  rail: PLASTIC,
}

/** A sport utility of the American kind: upright, square at its shoulders, dark cladding round its wheels, rails on its roof. */
const UTILITY: CarDesign = {
  look: 12,
  plan: [[0, 2.35], [0.42, 2.335], [0.7, 2.28], [0.83, 2.17], [0.895, 1.98], [0.92, 1.7], [0.93, 1.35], [0.93, 0.4], [0.93, -1.2], [0.925, -1.8], [0.905, -2.1], [0.83, -2.27], [0.66, -2.335], [0.34, -2.35], [0, -2.35]],
  top: [[-2.35, 1.01], [-1.5, 1.0], [0.95, 0.975], [1.6, 0.955], [2.1, 0.92], [2.35, 0.88]],
  side: [[0, 0.06], [0.12, 0.012], [0.2, 0], [0.4, 0.014], [0.7, 0.006], [0.86, 0], [0.92, 0.02], [1, 0.07]],
  nose: [[0, 0.13], [0.14, 0.02], [0.4, 0], [0.48, 0.035], [0.86, 0.045], [0.95, 0.075], [1, 0.13]],
  tail: [[0, 0.1], [0.2, 0], [0.38, 0], [0.45, 0.05], [0.9, 0.055], [1, 0.07]],
  cabin: [[0.95, 0.97], [0.36, 1.6], [-2.02, 1.6], [-2.27, 1.02]],
  roof: [[0.36, 1.6], [-0.1, 1.625], [-1.3, 1.625], [-2.02, 1.6]],
  cabinW: [0.835, 0.685],
  roofUp: 0.035,
  crown: 0.035,
  doorsAt: [[0.77, -0.3], [-0.3, -0.99]],
  handleY: 0.83,
  handle: 'dark',
  windows: [
    { edge: [[0.72, 1.025], [0.25, 1.545], [-0.26, 1.56], [-0.26, 1.025]], door: 0 },
    { edge: [[-0.37, 1.025], [-0.37, 1.56], [-1.1, 1.56], [-1.1, 1.025]], door: 1 },
    { edge: [[-1.22, 1.035], [-1.22, 1.555], [-1.84, 1.54], [-1.98, 1.06]], door: null },
  ],
  posts: [-0.315, -1.16],
  spokes: { many: 6, w: 0.075, isTwin: false },
  lamp: { u: [0.5, 1.02], low: [0.69, 0.71], high: [0.82, 0.84] },
  tailLamp: { u: [5.17, 5.52], low: [0.62, 0.62], high: [0.965, 0.965] },
  lampLines: [
    { c: WHITE, u: [0.52, 0.98], low: [0.8, 0.815], high: [0.822, 0.835] },
    { c: '#59636a', u: [0.55, 0.66], low: [0.71, 0.71], high: [0.78, 0.785] },
    { c: '#59636a', u: [0.7, 0.8], low: [0.71, 0.715], high: [0.785, 0.79] },
    { c: AMBER, u: [0.88, 1.0], low: [0.715, 0.72], high: [0.785, 0.79] },
  ],
  tailLines: [
    { c: RED, u: [5.2, 5.5], low: [0.8, 0.8], high: [0.94, 0.94] },
    { c: '#d9dee0', u: [5.22, 5.48], low: [0.7, 0.7], high: [0.76, 0.76] },
  ],
  trims: [
    // Its grille, from lamp to lamp, with a bar across; and the guard under it.
    { c: DARK, u: [0, 0.48], low: [0.62, 0.64], high: [0.83, 0.83] },
    { c: CHROME, u: [0, 0.48], low: [0.71, 0.72], high: [0.745, 0.75], off: 0.016 },
    ...[0.65, 0.685, 0.775, 0.8].map((y): Trim => ({ c: PLASTIC, u: [0, 0.47], low: [y, y], high: [y + 0.012, y + 0.012], off: 0.013 })),
    { c: DARK, u: [0, 0.6], low: [0.3, 0.3], high: [0.47, 0.45] },
    { c: '#8b9195', u: [0, 0.42], low: [0.215, 0.23], high: [0.29, 0.29], off: 0.02 },
    { c: WHITE, u: [0.72, 0.84], low: [0.42, 0.42], high: [0.47, 0.47], off: 0.012 },
    // The cladding along its foot.
    { c: PLASTIC, u: [0.6, 1.3], low: [0.21, 0.21], high: [0.4, 0.42], off: 0.008 },
    { c: PLASTIC, u: [2.18, 4.12], low: [0.21, 0.21], high: [0.36, 0.36], off: 0.008 },
    { c: PLASTIC, u: [4.98, 6.2], low: [0.21, 0.21], high: [0.47, 0.47], off: 0.008 },
    { c: RED, u: [5.12, 5.3], low: [0.4, 0.4], high: [0.435, 0.435], off: 0.014 },
    { c: CHROME, u: [5.62, 6.2], low: [0.8, 0.8], high: [0.825, 0.825], off: 0.012 },
    { c: '#8b9195', u: [5.75, 6.2], low: [0.215, 0.215], high: [0.28, 0.28], off: 0.018 },
  ],
  plateY: 0.63,
  exhausts: [0.55, -0.55],
  loadAt: [1.68, -0.78],
  isHatch: true,
  hasRails: true,
  rail: PLASTIC,
}

/** An electric saloon, as half the streets here have: one arch from its low, closed nose over a roof of glass to a short, high tail with a lip; slim lamps, flush handles. */
const ELECTRIC: CarDesign = {
  look: 6,
  plan: [[0, 2.3], [0.3, 2.28], [0.55, 2.2], [0.73, 2.06], [0.83, 1.87], [0.875, 1.62], [0.9, 1.25], [0.9, 0.4], [0.9, -1.25], [0.885, -1.68], [0.845, -1.96], [0.755, -2.14], [0.57, -2.245], [0.3, -2.29], [0, -2.3]],
  top: [[-2.3, 1.07], [-2.08, 1.08], [-1.8, 1.07], [-1.3, 1.03], [-0.4, 0.97], [0.6, 0.94], [1.1, 0.92], [1.5, 0.885], [1.85, 0.82], [2.1, 0.755], [2.3, 0.69]],
  side: [[0, 0.07], [0.1, 0.035], [0.24, 0.022], [0.42, 0.012], [0.62, 0], [0.76, 0.004], [0.88, 0.035], [1, 0.1]],
  nose: [[0, 0.1], [0.14, 0.02], [0.3, 0.012], [0.55, 0], [0.72, 0.01], [0.88, 0.07], [1, 0.17]],
  tail: [[0, 0.16], [0.18, 0.06], [0.38, 0], [0.55, 0.01], [0.68, 0.04], [0.85, 0.1], [0.95, 0.085], [1, 0.1]],
  bendsAt: 0.7,
  cabin: [[1.08, 0.93], [0.2, 1.345], [-1.28, 1.325], [-1.88, 1.075]],
  roof: [[0.2, 1.345], [-0.05, 1.385], [-0.42, 1.4], [-0.78, 1.395], [-1.05, 1.368], [-1.28, 1.325]],
  cabinW: [0.785, 0.555],
  roofUp: 0.04,
  crown: 0.04,
  doorsAt: [[0.84, -0.3], [-0.3, -1.05]],
  handleY: 0.835,
  handle: 'flush',
  windows: [
    { edge: [[0.83, 0.985], [0.5, 1.165], [0.2, 1.293], [-0.02, 1.345], [-0.27, 1.366], [-0.27, 1.0]], door: 0 },
    { edge: [[-0.36, 1.003], [-0.36, 1.37], [-0.75, 1.362], [-1.05, 1.325], [-1.3, 1.235], [-1.5, 1.155], [-1.42, 1.105], [-1.15, 1.055]], door: 1 },
  ],
  posts: [-0.315],
  spokes: { many: 5, w: 0.06, isTwin: true },
  lamp: { u: [0.47, 1.14], low: [0.61, 0.735], high: [0.665, 0.8] },
  tailLamp: { u: [4.93, 5.52], low: [0.86, 0.83], high: [0.975, 0.965] },
  lampLines: [
    // (Dark, all but a line of light along its foot.)
    { c: '#2b3338', u: [0.47, 1.14], low: [0.61, 0.735], high: [0.665, 0.8] },
    { c: WHITE, u: [0.48, 1.1], low: [0.612, 0.735], high: [0.634, 0.757], off: 0.022 },
  ],
  tailLines: [
    { c: DARK, u: [4.93, 5.1], low: [0.88, 0.86], high: [0.965, 0.975] },
    { c: '#e0483c', u: [5.1, 5.5], low: [0.93, 0.925], high: [0.965, 0.955] },
    { c: RED, u: [5.1, 5.16], low: [0.865, 0.865], high: [0.965, 0.965] },
    { c: RED, u: [5.1, 5.34], low: [0.865, 0.855], high: [0.888, 0.875] },
  ],
  trims: [
    // Only a low slit for air, and the dark foot of its tail.
    { c: DARK, u: [0, 0.56], low: [0.262, 0.285], high: [0.325, 0.31] },
    { c: PLASTIC, u: [5.0, 5.95], low: [0.21, 0.21], high: [0.34, 0.4] },
    { c: RED, u: [5.2, 5.4], low: [0.4, 0.41], high: [0.42, 0.43] },
    { c: PLASTIC, u: [1.75, 4.05], low: [0.2, 0.2], high: [0.222, 0.222] },
  ],
  plateY: 0.7,
  exhausts: [],
  loadAt: [1.42, -0.42],
  isHatch: false,
  isGlassRoof: true,
  hasRails: false,
  rail: PLASTIC,
}

/** The taxi that drives itself: high for its length, its cabin far forward, a falling roof, its foot and its wheels dark. What it sees with stands on it (carModel.ts `sensors`). */
const DRIVERLESS: CarDesign = {
  look: TAXI,
  plan: [[0, 2.25], [0.35, 2.235], [0.62, 2.17], [0.79, 2.04], [0.875, 1.86], [0.915, 1.6], [0.93, 1.2], [0.93, 0.3], [0.93, -1.2], [0.92, -1.65], [0.875, -1.93], [0.77, -2.11], [0.58, -2.205], [0.3, -2.243], [0, -2.25]],
  top: [[-2.25, 1.1], [-2.1, 1.15], [-1.8, 1.19], [-1.3, 1.185], [-0.6, 1.13], [0.3, 1.09], [1.2, 1.065], [1.55, 1.02], [1.85, 0.95], [2.1, 0.86], [2.25, 0.79]],
  side: [[0, 0.075], [0.12, 0.02], [0.25, 0.03], [0.42, 0.012], [0.64, 0], [0.76, 0.004], [0.9, 0.03], [1, 0.085]],
  nose: [[0, 0.12], [0.14, 0.03], [0.4, 0], [0.7, 0.01], [0.9, 0.07], [1, 0.15]],
  tail: [[0, 0.14], [0.16, 0.03], [0.36, 0], [0.5, 0.03], [0.78, 0.045], [0.92, 0.03], [1, 0.08]],
  bendsAt: 0.7,
  cabin: [[1.2, 1.075], [0.38, 1.49], [-1.5, 1.44], [-2.06, 1.155]],
  roof: [[0.38, 1.49], [0.08, 1.535], [-0.3, 1.55], [-1.0, 1.51], [-1.5, 1.44]],
  cabinW: [0.82, 0.62],
  roofUp: 0.03,
  crown: 0.045,
  doorsAt: [[0.86, -0.18], [-0.18, -1.05]],
  handleY: 0.93,
  handle: 'flush',
  windows: [
    { edge: [[0.9, 1.115], [0.5, 1.34], [0.05, 1.462], [-0.16, 1.477], [-0.16, 1.135]], door: 0 },
    { edge: [[-0.26, 1.14], [-0.26, 1.48], [-0.72, 1.452], [-1.05, 1.395], [-1.35, 1.28], [-1.3, 1.205]], door: 1 },
  ],
  posts: [-0.21],
  spokes: { many: 9, w: 0.035, isTwin: false },
  alloy: '#33373a',
  lamp: { u: [0.5, 1.16], low: [0.7, 0.76], high: [0.775, 0.865] },
  tailLamp: { u: [4.72, 5.6], low: [1.0, 0.965], high: [1.055, 1.06] },
  lampLines: [
    { c: '#2b3338', u: [0.5, 1.16], low: [0.7, 0.76], high: [0.775, 0.865] },
    { c: WHITE, u: [0.53, 1.1], low: [0.735, 0.79], high: [0.757, 0.815], off: 0.022 },
  ],
  tailLines: [
    { c: '#e0483c', u: [4.78, 5.55], low: [1.012, 0.985], high: [1.03, 1.005] },
    { c: DARK, u: [5.05, 5.56], low: [1.035, 1.025], high: [1.05, 1.045] },
  ],
  trims: [
    // A shut face of thin bars, a slit for air under it, and one at either corner.
    { c: DARK, u: [0, 0.44], low: [0.53, 0.56], high: [0.79, 0.77] },
    ...[0.58, 0.63, 0.68, 0.73].map((y): Trim => ({ c: '#3b4044', u: [0, 0.42], low: [y, y], high: [y + 0.014, y + 0.012], off: 0.014 })),
    { c: DARK, u: [0, 0.62], low: [0.33, 0.35], high: [0.43, 0.4] },
    { c: DARK, u: [0.86, 1.0], low: [0.44, 0.46], high: [0.65, 0.68] },
    // Its dark foot, all round.
    { c: PLASTIC, u: [0, 1.32], low: [0.2, 0.2], high: [0.27, 0.27], off: 0.008 },
    { c: PLASTIC, u: [1.86, 4.06], low: [0.2, 0.2], high: [0.31, 0.31], off: 0.008 },
    { c: PLASTIC, u: [4.66, 5.95], low: [0.2, 0.2], high: [0.4, 0.5], off: 0.008 },
    { c: '#8b9195', u: [5.35, 5.95], low: [0.23, 0.23], high: [0.31, 0.32], off: 0.018 },
    { c: RED, u: [5.2, 5.38], low: [0.42, 0.42], high: [0.45, 0.45], off: 0.014 },
    { c: DARK, u: [5.6, 5.95], low: [0.56, 0.56], high: [0.74, 0.74] },
  ],
  plateY: 0.59,
  exhausts: [],
  loadAt: [1.58, -0.12],
  isHatch: true,
  hasRails: false,
  rail: PLASTIC,
}

/** Which of them each body is (cars.ts, by its size and its make); those not told are still the plain ones. */
const DESIGN_OF: readonly (CarDesign | null)[] = [SALOON, null, SALOON, null, null, SALOON, ELECTRIC, null, SALOON, null, SALOON, null, UTILITY, null, UTILITY, null]
/** All there are, in the order their pictures lie in (carSkin.ts). */
export const designs: readonly CarDesign[] = [SALOON, UTILITY, ELECTRIC, DRIVERLESS]
export const designOf = (look: number) => (isTaxi(look) ? DRIVERLESS : DESIGN_OF[look % BODIES])
