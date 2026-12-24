// The finely made cars, each by its lines (m): from the middle of its front, on the ground; its front to +z, `z` first
// where a line is seen from the side. As large as cars.ts says, so that what is struck is what is seen. No maker's mark
// is on any of them. carBody.ts puts them together.

import type { Flat } from './carShapes'
import { BODIES } from './cars'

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
  lamp: Patch
  tailLamp: Patch
  /** Lines of light in them. */
  lampLines: readonly (Patch & { c: string })[]
  tailLines: readonly (Patch & { c: string })[]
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

/** An electric saloon, as half the streets here have: a closed nose, a cabin far forward under one arch of glass, flush handles, covered wheels. */
const ELECTRIC: CarDesign = {
  look: 6,
  plan: [[0, 2.3], [0.36, 2.27], [0.62, 2.175], [0.79, 2.02], [0.865, 1.82], [0.89, 1.55], [0.9, 1.2], [0.9, 0.4], [0.9, -1.2], [0.892, -1.75], [0.855, -2.02], [0.76, -2.18], [0.58, -2.265], [0.3, -2.298], [0, -2.3]],
  top: [[-2.3, 1.005], [-2.05, 1.01], [-1.7, 0.99], [-0.4, 0.935], [1.08, 0.885], [1.6, 0.835], [2.0, 0.745], [2.3, 0.615]],
  side: [[0, 0.07], [0.12, 0.025], [0.3, 0.008], [0.55, 0], [0.78, 0.004], [0.9, 0.035], [1, 0.1]],
  nose: [[0, 0.15], [0.18, 0.04], [0.42, 0], [0.62, 0.012], [0.82, 0.07], [0.94, 0.15], [1, 0.23]],
  tail: [[0, 0.13], [0.2, 0.03], [0.42, 0], [0.62, 0.035], [0.9, 0.05], [0.97, 0.03], [1, 0.05]],
  cabin: [[1.08, 0.87], [0.18, 1.355], [-0.95, 1.35], [-1.74, 0.985]],
  roof: [[0.18, 1.355], [-0.12, 1.39], [-0.55, 1.392], [-0.95, 1.35]],
  cabinW: [0.775, 0.56],
  roofUp: 0.045,
  crown: 0.04,
  doorsAt: [[0.8, -0.3], [-0.3, -1.03]],
  handleY: 0.77,
  handle: 'flush',
  windows: [
    { edge: [[0.82, 0.945], [0.12, 1.318], [-0.27, 1.348], [-0.27, 0.955]], door: 0 },
    { edge: [[-0.35, 0.955], [-0.35, 1.348], [-0.86, 1.305], [-1.32, 1.075], [-1.26, 0.985]], door: 1 },
  ],
  posts: [-0.31],
  spokes: { many: 5, w: 0.11, isTwin: false },
  lamp: { u: [0.46, 1.08], low: [0.565, 0.64], high: [0.62, 0.725] },
  tailLamp: { u: [4.98, 5.56], low: [0.745, 0.76], high: [0.875, 0.87] },
  lampLines: [
    { c: WHITE, u: [0.48, 1.04], low: [0.6, 0.692], high: [0.618, 0.714] },
    { c: '#59636a', u: [0.6, 0.9], low: [0.592, 0.632], high: [0.606, 0.668] },
  ],
  tailLines: [
    { c: RED, u: [5.0, 5.08], low: [0.755, 0.755], high: [0.865, 0.865] },
    { c: RED, u: [5.0, 5.52], low: [0.84, 0.838], high: [0.865, 0.86] },
    { c: '#d9dee0', u: [5.3, 5.5], low: [0.77, 0.775], high: [0.8, 0.805] },
  ],
  trims: [
    // Only a low slit for air, and its dark foot.
    { c: DARK, u: [0, 0.5], low: [0.265, 0.275], high: [0.355, 0.34] },
    { c: PLASTIC, u: [0, 0.66], low: [0.205, 0.21], high: [0.25, 0.255] },
    { c: DARK, u: [0.76, 0.86], low: [0.36, 0.36], high: [0.46, 0.47] },
    { c: PLASTIC, u: [5.0, 5.95], low: [0.21, 0.21], high: [0.4, 0.42] },
    { c: RED, u: [5.04, 5.18], low: [0.45, 0.45], high: [0.475, 0.475] },
    { c: PLASTIC, u: [1.75, 4.05], low: [0.205, 0.205], high: [0.235, 0.235] },
  ],
  plateY: 0.62,
  exhausts: [],
  loadAt: [1.42, -0.42],
  isHatch: false,
  isGlassRoof: true,
  hasRails: false,
  rail: PLASTIC,
}

/** Which of them each body is (cars.ts, by its size and its make); those not told are still the plain ones. */
const DESIGN_OF: readonly (CarDesign | null)[] = [SALOON, null, SALOON, null, null, SALOON, ELECTRIC, null, SALOON, null, SALOON, null, UTILITY, null, UTILITY, null]
/** All there are, in the order their pictures lie in (carSkin.ts). */
export const designs: readonly CarDesign[] = [SALOON, UTILITY, ELECTRIC]
export const designOf = (look: number) => DESIGN_OF[look % BODIES]
