// What stands about with room to stand in it and a roof over that, a tent or the like. Whether someone is under it is
// asked of its shape as it is drawn, so that whatever is built is known by what it is, and nothing is told of it by hand.

import { PLAYER_H, PLAYER_R } from './walk'

type Place = { x: number; y: number; z: number }
/** Where it is by the cell it stands in (model.ts `Builder.standsAt`) and its foot; what it takes up, seen from above; and what of it hangs over a head: triangles, their corners x, y and z by turns. */
export type Shelter = Place & { x0: number; z0: number; x1: number; z1: number; roof: Float32Array }

/** What is over so much of someone's height is over them; and what is so high over a shelter's foot is its roof (m). */
const HEAD_H = PLAYER_H * 0.7
/** What is smaller than this, seen from above, is no roof but the edge of something (m²). */
const LEAST = 1e-4
/** Someone is under it where it is over their middle, and as far as they reach every way. */
const ROUND = [[0, 0], [PLAYER_R, 0], [-PLAYER_R, 0], [0, PLAYER_R], [0, -PLAYER_R]] as const

/** Twice how large a triangle is from above, and on which side of its first edge its last corner is. */
const across = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) => (bx - ax) * (cz - az) - (cx - ax) * (bz - az)

/** Of something drawn with these triangles, its foot at (x, y, z); null: nothing of it is over a head. */
export function shelterOf(at: readonly number[], { x, y, z }: Place): Shelter | null {
  const roof: number[] = []
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < at.length; i += 9) {
    if (Math.max(at[i + 1], at[i + 4], at[i + 7]) < y + HEAD_H || Math.abs(across(at[i], at[i + 2], at[i + 3], at[i + 5], at[i + 6], at[i + 8])) < LEAST) continue
    for (let k = i; k < i + 9; k += 3) {
      roof.push(at[k], at[k + 1], at[k + 2])
      x0 = Math.min(x0, at[k])
      x1 = Math.max(x1, at[k])
      z0 = Math.min(z0, at[k + 2])
      z1 = Math.max(z1, at[k + 2])
    }
  }
  if (Math.min(x1 - x0, z1 - z0) < PLAYER_R * 2) return null
  return { x: Math.floor(x) + 0.5, y, z: Math.floor(z) + 0.5, x0, z0, x1, z1, roof: Float32Array.from(roof) }
}

/** Whether there is anything of its roof over a place. */
function isOver({ roof }: Shelter, x: number, y: number, z: number) {
  for (let i = 0; i < roof.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = roof.subarray(i, i + 9)
    const [a, b, c] = [across(bx, bz, cx, cz, x, z), across(cx, cz, ax, az, x, z), across(ax, az, bx, bz, x, z)]
    if ((a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0)) continue
    if ((a * ay + b * by + c * cy) / (a + b + c) > y) return true
  }
  return false
}
/** Whether someone whose feet are at `p` stands under its roof, all of them. */
export const isUnderRoof = (s: Shelter, p: Place) =>
  p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && p.y > s.y - 1 && ROUND.every(([dx, dz]) => isOver(s, p.x + dx, p.y + HEAD_H, p.z + dz))
