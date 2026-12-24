// Where the machines of The Creator hold the land's end: a wall that goes round all of the land, so far in from where
// it ends that its end is never in the picture. What is beyond the wall is the same town, and no one gets there.

import { isLand, LAND_PARTS, PART_SIZE, PART_STEP } from './grid'

type Point = readonly [x: number, z: number]

/** So far in from the land's end it stands (m). Less than PART_STEP / 2: `isHeld` looks no nearer. */
export const CORDON_IN = 64

const SIDES = [-CORDON_IN, 0, CORDON_IN]
/** Whether a place lies within the wall, and so far from it (m). */
export const isWithinCordon = (x: number, z: number, by = 0) => SIDES.every((dx) => SIDES.every((dz) => isLand(x + dx + Math.sign(dx) * by, z + dz + Math.sign(dz) * by)))

/** The wall's lines, each closed, the land to their right, going along. */
export const CORDON_LINES: readonly (readonly Point[])[] = (() => {
  // (Each side of a step of the land that has none beyond it, by where it begins.)
  const sides = new Map<string, { from: Point; to: Point }[]>()
  for (const [x0, z0] of LAND_PARTS)
    for (let x = x0; x < x0 + PART_SIZE; x += PART_STEP)
      for (let z = z0; z < z0 + PART_SIZE; z += PART_STEP) {
        const [a, b, c, d]: Point[] = [[x, z], [x + PART_STEP, z], [x + PART_STEP, z + PART_STEP], [x, z + PART_STEP]]
        for (const [from, to, ox, oz] of [[a, b, 0, -1], [b, c, 1, 0], [c, d, 0, 1], [d, a, -1, 0]] as const)
          if (!isLand(x + ox * PART_STEP, z + oz * PART_STEP)) (sides.get(`${from}`) ?? sides.set(`${from}`, []).get(`${from}`)!).push({ from, to })
      }
  const lines: Point[][] = []
  const wayOf = ({ from, to }: { from: Point; to: Point }): Point => [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])]
  for (const all of sides.values())
    while (all.length) {
      const first = all.pop()!
      const line = [first]
      for (let at = first; `${at.to}` !== `${first.from}`; line.push(at)) {
        // (Two begin where two lands touch at a corner: on round its own.)
        const next = sides.get(`${at.to}`)!
        const [ux, uz] = wayOf(at)
        const i = Math.max(0, next.findIndex((s) => { const [vx, vz] = wayOf(s); return ux * vz - uz * vx > 0 }))
        at = next.splice(i, 1)[0]
      }
      const corners: Point[] = []
      for (const [i, side] of line.entries()) {
        const [[ux, uz], [vx, vz]] = [wayOf(line.at(i - 1)!), wayOf(side)]
        // (In, by both of its sides: to the right of each.)
        if (ux !== vx || uz !== vz) corners.push([side.from[0] - (uz + vz) * CORDON_IN, side.from[1] + (ux + vx) * CORDON_IN])
      }
      lines.push([...corners, corners[0]])
    }
  return lines
})()

/** The lines stand at every so many (m), and nowhere between: so much of the land is told at once to be far from any. */
const EVERY = PART_STEP / 2
const isNearOne = (v: number, by: number) => Math.abs((((v - CORDON_IN) % EVERY) + EVERY * 1.5) % EVERY - EVERY / 2) <= by
/** Each straight stretch of the wall, the land to its right, going along: from where, which way (one of the four), and how long (m). */
export type Side = { x: number; z: number; ux: number; uz: number; l: number }
export const CORDON_SIDES: readonly Side[] = CORDON_LINES.flatMap((line) =>
  line.slice(1).map(([bx, bz], i) => {
    const [ax, az] = line[i]
    const l = Math.abs(bx - ax) + Math.abs(bz - az)
    return { x: ax, z: az, ux: (bx - ax) / l, uz: (bz - az) / l, l }
  }),
)
/** Those that come nearer to a place than `by` (m), how far along each it is, and how far to the right of it: in, where one gets. */
export function sidesNear(x: number, z: number, by: number): { side: Side; along: number; within: number }[] {
  if (by < EVERY / 2 && !isNearOne(x, by) && !isNearOne(z, by)) return []
  return CORDON_SIDES.flatMap((side) => {
    const [dx, dz] = [x - side.x, z - side.z]
    const [along, within] = [dx * side.ux + dz * side.uz, dz * side.ux - dx * side.uz]
    return Math.hypot(Math.max(0, -along, along - side.l), within) < by ? [{ side, along, within }] : []
  })
}
/** Whether the wall is nearer to a place than `by` (m). */
export const isByCordon = (x: number, z: number, by: number) => sidesNear(x, z, by).length > 0
/** The place so far along a side, and so far to the right of it. */
export const placeBy = ({ x, z, ux, uz }: Side, along: number, within = 0) => ({ x: x + ux * along - uz * within, z: z + uz * along + ux * within })
