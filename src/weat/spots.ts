// Where one sits on the things in the rooms, or lies in them (rooms.ts), by the kind of thing.

import { type Fixture, originOf, type RoomPlan, type Side } from './rooms'

/** Asleep in a bed, sat on a seat, under the surgeon's hands, or awake in the bed one comes to in after it. */
export type Rest = 'sleep' | 'sit' | 'surgery' | 'lie'
type Point = { x: number; z: number }
/** The middle of them, and how high what they are on is (m); and the way they face, or, lying, their feet point (rad). */
export type Spot = { x: number; z: number; h: number; facing: number }

export const TURN: Record<Side, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 }

/** From the middle of the thing, its face to the south. */
const SPOTS: Record<string, readonly Spot[]> = {
  bed: [-0.4, 0.4].map((x) => ({ x, z: 0.03, h: 0.58, facing: 0 })),
  cot: [{ x: 0, z: 0.04, h: 0.5, facing: 0 }],
  surgery: [{ x: 0, z: 0.04, h: 0.88, facing: 0 }],
  sofa: [{ x: -0.1, z: 0.04, h: 0.46, facing: 0 }],
  armchair: [{ x: 0, z: 0.1, h: 0.46, facing: 0 }],
  chair: [{ x: 0, z: -0.24, h: 0.48, facing: -0.25 }],
  // The four chairs at it.
  table: [-0.36, 0.38].flatMap((x) => [{ x, z: 0.7, h: 0.48, facing: Math.PI }, { x, z: -0.7, h: 0.48, facing: 0 }]),
}

/** Those of a thing in a room whose corner is at `o`, in the world. */
export function spotsOf(f: Fixture, o: { x: number; z: number }): Spot[] {
  const turn = TURN[f.faces]
  const [s, c] = [Math.sin(turn), Math.cos(turn)]
  return (SPOTS[f.kind] ?? []).map(({ x, z, h, facing }) => ({ x: o.x + f.x + f.w / 2 + x * c + z * s, z: o.z + f.z + f.d / 2 - x * s + z * c, h, facing: facing + turn }))
}

/** So far before a bed one stands who gets up from it (m). */
const BEFORE_M = 0.4
/** The bed of a room the nearest to `at` that no one is at, and where one gets up from it. */
export function bedNear(plan: RoomPlan, slot: number, at: Point, others: readonly Point[]): { id: string; at: Point } | null {
  const o = originOf(slot)
  const beds = plan.fixtures.filter((f) => f.kind === 'cot').map((f) => ({ id: f.id, at: { x: o.x + f.x + f.w / 2, z: f.faces === 'north' ? o.z + f.z - BEFORE_M : o.z + f.z + f.d + BEFORE_M } }))
  const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
  const free = beds.filter((bed) => !others.some((p) => far(p, bed.at) < BEFORE_M))
  return (free.length ? free : beds).sort((a, b) => far(a.at, at) - far(b.at, at))[0] ?? null
}
