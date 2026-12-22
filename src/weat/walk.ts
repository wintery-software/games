// How a player walks: over the land and the machines on it, up half a cell in their stride, up a whole one with a jump
// (made for them as they come to it, where they have it so), falling, and slowly through water. The page moves its own player with this; the server only checks where they say they are.

import { SIZE, WATER_Y, type Grid } from './grid'

export const PLAYER_R = 0.3
export const PLAYER_H = 1.2
/** Units a second. */
export const WALK_V = 4.2
/** How much faster one runs. */
export const RUN_K = 1.5
export const JUMP_V = 6.6
export const GRAVITY = 18
const SWIM_K = 0.55
/** How high a step is walked up, with no jump: a slab. */
const STRIDE_UP = 0.51
/** How high a jump is made for them: a cell, and out of the water onto its bank. */
const AUTO_UP = 1.01
const AUTO_UP_WET = 1.25
/** The height such a jump rises to, whatever the gravity. */
const AUTO_RISE = 1.21
/** How long before the step it is made (s): over its edge as they come to it, not stopped against it. */
const AUTO_AHEAD_S = 0.17
/** A jump out of the water is stronger, to reach the bank. */
const WET_JUMP_K = 1.12

/** A fall of up to this many units does no harm; each more takes this much health, for gravity as it is. */
const FALL_SAFE = 3
const FALL_HARM = 10
/** What a fall of `h` units onto the ground takes. */
export const fallHarm = (h: number, gravity: number) => Math.max(0, h * gravity - FALL_SAFE) * FALL_HARM
/** Whether someone whose feet are at `y` is in the water: carried by it, and a fall ends softly. */
export const isWetAt = (y: number) => y < WATER_Y - 0.5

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
export function floorAt(grid: Grid, boxes: Boxes, x: number, z: number, from: number, r = PLAYER_R - 0.02): { y: number; on: string | null } {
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

/** Moves a player on: (dx, dz) is the way they press (a length of 1 at most); `isAuto`: a step up is jumped for them. */
export function walk(w: Walker, dx: number, dz: number, isJump: boolean, isAuto: boolean, dt: number, grid: Grid, boxes: Boxes, rules: { gravity: number; speed: number }) {
  const isWet = isWetAt(w.y)
  const v = WALK_V * rules.speed * (isWet ? SWIM_K : 1)
  const isInside = (x: number, z: number) => x - PLAYER_R >= 0 && z - PLAYER_R >= 0 && x + PLAYER_R <= SIZE && z + PLAYER_R <= SIZE
  /** The top of what is in the way at (x, z), if it is at most `most` up and there is room on it and to rise to it. */
  const stepAt = (x: number, z: number, most: number) => {
    const up = floorAt(grid, boxes, x, z, w.y + most, PLAYER_R).y
    return up > w.y && !isBlockedAt(grid, boxes, x, up, z) && !isBlockedAt(grid, boxes, w.x, up, w.z) ? up : null
  }
  const go = (x: number, z: number) => {
    if (!isInside(x, z)) return false
    if (isBlockedAt(grid, boxes, x, w.y, z)) {
      const up = w.isGrounded ? stepAt(x, z, STRIDE_UP) : null
      if (up === null) return false
      w.y = up
    }
    w.x = x
    w.z = z
    return true
  }
  const canJump = w.isGrounded || isWet
  if (isJump && canJump) {
    w.vy = JUMP_V * (isWet ? WET_JUMP_K : 1)
    w.isGrounded = false
  } else if (isAuto && canJump && w.vy <= 0 && (dx || dz)) {
    const ahead = Math.max(0.1, v * AUTO_AHEAD_S)
    const [x, z] = [w.x + dx * ahead, w.z + dz * ahead]
    if (isInside(x, z) && isBlockedAt(grid, boxes, x, w.y, z) && stepAt(x, z, STRIDE_UP) === null && stepAt(x, z, isWet ? AUTO_UP_WET : AUTO_UP) !== null) {
      w.vy = Math.min(JUMP_V, Math.sqrt(2 * GRAVITY * rules.gravity * AUTO_RISE)) * (isWet ? WET_JUMP_K : 1)
      w.isGrounded = false
    }
  }
  const [mx, mz] = [dx * v * dt, dz * v * dt]
  if (dx || dz) if (!go(w.x + mx, w.z + mz)) if (!go(w.x + mx, w.z)) go(w.x, w.z + mz)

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
