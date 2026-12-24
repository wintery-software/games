// How whoever rides one on two wheels sits on it, or stands: where its saddle, its pedals and its grips are, for its
// model (bikeModel.ts) and its rider's body (motion.ts) alike. In its own place: from the ground under its middle, its
// front to +z, its left to +x (m).

import type { BikeKind } from './bikes'

export type Fit = {
  /** The top of the saddle; null: one stands. */
  seat: { y: number; z: number } | null
  /** Where the hands are, to either side. */
  hands: { x: number; y: number; z: number }
  /** How far the trunk is bent to the front (rad); of it so much at the hips. */
  lean: number
  /** What the pedals turn round, how long their cranks are, and how far out they are; or else where the feet are, the right one and the left one. */
  pedals: { y: number; z: number; crank: number; x: number } | null
  feet?: readonly [right: Foot, left: Foot]
  /** The line it is steered about: a point of it, and how far it leans back (rad). */
  steers: { y: number; z: number; back: number }
}
type Foot = { x: number; y: number; z: number }

const DEG = Math.PI / 180

export const FITS: Record<BikeKind, Fit> = {
  roadBike: {
    seat: { y: 0.84, z: -0.27 },
    hands: { x: 0.205, y: 0.905, z: 0.46 },
    lean: 0.82,
    pedals: { y: 0.268, z: -0.091, crank: 0.17, x: 0.115 },
    steers: { y: 0.677, z: 0.344, back: 17 * DEG },
  },
  mountainBike: {
    seat: { y: 0.868, z: -0.32 },
    hands: { x: 0.33, y: 1.0, z: 0.27 },
    lean: 0.5,
    pedals: { y: 0.33, z: -0.16, crank: 0.17, x: 0.125 },
    steers: { y: 0.836, z: 0.339, back: 24 * DEG },
  },
  electricBike: {
    seat: { y: 0.868, z: -0.335 },
    hands: { x: 0.335, y: 1.02, z: 0.265 },
    lean: 0.44,
    pedals: { y: 0.335, z: -0.175, crank: 0.165, x: 0.135 },
    steers: { y: 0.84, z: 0.355, back: 25 * DEG },
  },
  scooter: {
    seat: null,
    hands: { x: 0.2, y: 1.13, z: 0.245 },
    lean: 0.1,
    pedals: null,
    feet: [{ x: -0.035, y: 0.172, z: -0.2 }, { x: 0.02, y: 0.172, z: 0.09 }],
    steers: { y: 0.2, z: 0.395, back: 10 * DEG },
  },
  motorcycle: {
    seat: { y: 0.785, z: -0.24 },
    hands: { x: 0.34, y: 1.04, z: 0.33 },
    lean: 0.3,
    pedals: null,
    feet: [{ x: -0.19, y: 0.33, z: -0.16 }, { x: 0.19, y: 0.33, z: -0.16 }],
    steers: { y: 0.84, z: 0.44, back: 25 * DEG },
  },
}
