// A weapon as a line of what happened shows it (components/WeatKills.tsx): its own model seen from its side, in one colour,
// in squares, pointing to the right, at whoever it struck. Made of the model itself, so a new weapon has one of its own.

import type { BufferGeometry } from 'three'

/** The most squares it is wide, and high. */
export const MARK_W = 48
export const MARK_H = 15
/** So many samples each way in a square, and how many of them must be of the weapon for it to be drawn. */
const FINE = 4
const LEAST = 6

/** `isGun`: its sights are to the back of the hand that holds it, where a blade has its edge to the front. */
export function weaponMark(geometry: BufferGeometry, isGun: boolean): string[] {
  const at = geometry.getAttribute('position')
  const index = geometry.getIndex()
  // (It stands on its grip, in the hand: up is to the right here; its top, up.)
  const [us, vs] = [new Float32Array(at.count), new Float32Array(at.count)]
  for (let i = 0; i < at.count; i++) (us[i] = at.getY(i)), (vs[i] = at.getZ(i) * (isGun ? 1 : -1))
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
  const k = Math.min(MARK_W / (u1 - u0), MARK_H / (v1 - v0))
  const [w, h] = [Math.max(1, Math.round((u1 - u0) * k)), Math.max(1, Math.round((v1 - v0) * k))]
  const [W, H] = [w * FINE, h * FINE]
  const isHit = new Uint8Array(W * H)
  const [ku, kv] = [W / (u1 - u0), H / (v1 - v0)]
  const n = index ? index.count : at.count
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => (index ? index.getX(i + j) : i + j))
    const [ax, bx, cx] = [a, b, c].map((p) => (us[p] - u0) * ku)
    const [ay, by, cy] = [a, b, c].map((p) => (vs[p] - v0) * kv)
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y < Math.min(H, Math.ceil(Math.max(ay, by, cy))); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x < Math.min(W, Math.ceil(Math.max(ax, bx, cx))); x++) {
        const [px, py] = [x + 0.5, y + 0.5]
        const s = [(bx - ax) * (py - ay) - (by - ay) * (px - ax), (cx - bx) * (py - by) - (cy - by) * (px - bx), (ax - cx) * (py - cy) - (ay - cy) * (px - cx)]
        if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) isHit[y * W + x] = 1
      }
  }
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      let many = 0
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) many += isHit[(y * FINE + j) * W + x * FINE + i]
      return many >= LEAST ? '#' : '.'
    }).join(''),
  )
}
