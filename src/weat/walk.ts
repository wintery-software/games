// How a player walks: over the land and the machines on it, up a step of one cell by itself, falling, jumping, and
// slowly through water. The page moves its own player with this; the server only checks where they say they are.

import { SIZE, WATER_Y, type Grid } from './grid'

export const PLAYER_R = 0.3
export const PLAYER_H = 1.2
/** Units a second. */
export const WALK_V = 4.2
export const JUMP_V = 6.6
export const GRAVITY = 18
const SWIM_K = 0.55
const STEP_UP = 1.01

export type Walker = { x: number; y: number; z: number; vy: number; isGrounded: boolean; /** The machine stood on. */ on: string | null }
/** The machines' cells near, as they stand now: each a box one unit wide. */
export type Boxes = { id: string; x: number; y: number; z: number; h: number }[]

const e = 1e-3

export function isBlockedAt(grid: Grid, boxes: Boxes, x: number, y: number, z: number) {
  const r = PLAYER_R
  if (grid.isBlocked(x - r, y, z - r, x + r, y + PLAYER_H, z + r)) return true
  return boxes.some((b) => b.x < x + r - e && b.x + 1 > x - r + e && b.z < z + r - e && b.z + 1 > z - r + e && b.y < y + PLAYER_H - e && b.y + b.h > y + e)
}

/** The highest thing under a player's feet, at or below `from`; and whose machine it is. */
export function floorAt(grid: Grid, boxes: Boxes, x: number, z: number, from: number): { y: number; on: string | null } {
  const r = PLAYER_R - 0.02
  let y = 0
  let on: string | null = null
  for (const cx of [x - r, x + r]) for (const cz of [z - r, z + r]) y = Math.max(y, grid.floorUnder(cx, cz, from))
  for (const b of boxes)
    if (b.x < x + r && b.x + 1 > x - r && b.z < z + r && b.z + 1 > z - r && b.y + b.h <= from + 0.05 && b.y + b.h > y) {
      y = b.y + b.h
      on = b.id
    }
  return { y, on }
}

/** Moves a player on: (dx, dz) is the way they press (a length of 1 at most). */
export function walk(w: Walker, dx: number, dz: number, isJump: boolean, dt: number, grid: Grid, boxes: Boxes, rules: { gravity: number; speed: number }) {
  const isWet = w.y < WATER_Y - 0.5
  const v = WALK_V * rules.speed * (isWet ? SWIM_K : 1) * dt
  const go = (x: number, z: number) => {
    if (x - PLAYER_R < 0 || z - PLAYER_R < 0 || x + PLAYER_R > SIZE || z + PLAYER_R > SIZE) return false
    if (!isBlockedAt(grid, boxes, x, w.y, z)) {
      w.x = x
      w.z = z
      return true
    }
    // Up a step, if there is room on it.
    if (!w.isGrounded && !isWet) return false
    const up = floorAt(grid, boxes, x, z, w.y + STEP_UP).y
    if (up <= w.y || isBlockedAt(grid, boxes, x, up, z) || isBlockedAt(grid, boxes, w.x, up, w.z)) return false
    w.x = x
    w.z = z
    w.y = up
    return true
  }
  if (dx || dz) if (!go(w.x + dx * v, w.z + dz * v)) if (!go(w.x + dx * v, w.z)) go(w.x, w.z + dz * v)

  if (isJump && (w.isGrounded || isWet)) {
    w.vy = JUMP_V
    w.isGrounded = false
  }
  w.vy = Math.max(-20, w.vy - GRAVITY * rules.gravity * dt)
  const from = w.y
  let y = w.y + w.vy * dt
  if (w.vy > 0) {
    if (isBlockedAt(grid, boxes, w.x, y, w.z)) (y = w.y), (w.vy = 0)
    w.isGrounded = false
    w.on = null
  } else {
    const floor = floorAt(grid, boxes, w.x, w.z, from + 0.05)
    const low = Math.max(floor.y, WATER_Y - 0.75)
    w.on = null
    if (y <= low) {
      y = Math.max(low, Math.min(from, low + 0.05))
      if (y < low + 0.05) y = low
      w.vy = 0
      w.isGrounded = floor.y >= low - e || low > floor.y
      if (floor.y >= low - e) w.on = floor.on
    } else w.isGrounded = from - y < 0.02 && w.isGrounded
  }
  w.y = y
}
