// How a player walks, a person of a real one's size and strength (a cell is a metre): over the land and the machines on it,
// up half a cell in their stride, up a whole one by climbing it (as they come to it, where they have it so), falling, and slowly through water. The page moves its own player with this; the server only checks where they say they are.

import { isSomewhere, type Grid } from './grid'
import { numbers } from './numbers'

export const PLAYER_R = 0.25
export const PLAYER_H = 1.7
/** Where their arms throw from, and the picture is centred. */
export const CHEST_H = 1.1
/** How fast one walks (m/s), and so many times that one runs; and how fast one leaves the ground in a jump (m/s): on the spot, 0.6 m high. */
export const WALK = numbers('walk', { v: 2, runTimes: 2.7, jumpV: 3.43 }, { v: [0.5, 6], runTimes: [1, 6], jumpV: [0.5, 12] })
export const GRAVITY = 9.8
/** So high a jump goes on the spot (m). */
export const jumpHigh = () => WALK.jumpV ** 2 / (2 * GRAVITY)
/** From a jump one is coming down once this fast: 70 ms after its top, when the server, told only now and then where they are, has seen it too (`FELL_MIN`, game.ts). */
export const FALLS_V = 0.7
export const SWIM_K = 0.55
/** How high a step is walked up, with no jump: a slab. */
const STRIDE_UP = 0.51
/** How high one climbs: a cell, and out of the water onto its bank. */
const CLIMB_UP = 1.01
const CLIMB_UP_WET = 1.25
/** The height a climb rises to, whatever the gravity. */
const CLIMB_RISE = 1.21
/** The turns from the way they press by which they slide along a wall at a slant, the least first (radians). */
const SLIDE_TURNS = [10, 20, 30, 40, 50, 60].flatMap((deg) => [(deg * Math.PI) / 180, (-deg * Math.PI) / 180])
/** How far aside one goes round what juts out of a wall by a hair, the least first; and how far past it there must be room (units). */
const ROUND_BY = [0.005, -0.005, 0.01, -0.01, 0.02, -0.02]
const ROUND_AHEAD = 0.1
/** How long before the step it is begun (s): over its edge as they come to it, not stopped against it. */
const CLIMB_AHEAD_S = 0.22
/** How far before it at the least (units). */
const CLIMB_NEAREST = 0.1
/** How fast one falls at the most: the air holds them. */
const FALL_V_MAX = 50
/** A jump out of the water is stronger, to reach the bank. */
const WET_JUMP_K = 1.12

/** A fall of up to `safe` units does no harm; each more takes `each` health, for gravity as it is: one of 15 m ends a life. */
const FALL = numbers('fall', { safe: 3, each: 100 / 12 }, { safe: [0, 30], each: [0, 100] })
/** What a fall of `h` units onto the ground takes. */
export const fallHarm = (h: number, gravity: number) => Math.max(0, h * gravity - FALL.safe) * FALL.each
/** Whether someone whose feet are at `y` is in the water: carried by it, and a fall ends softly. */
export const isWetAt = (grid: Grid, y: number) => y < grid.waterY - 0.5

export type Walker = { x: number; y: number; z: number; vy: number; isGrounded: boolean; /** The machine stood on. */ on: string | null }
/** The machines' cells near, as they stand now: each a box one unit wide. */
export type Boxes = { id: string; x: number; y: number; z: number; h: number }[]

const e = 1e-3

export function isBlockedAt(grid: Grid, boxes: Boxes, x: number, y: number, z: number) {
  const r = PLAYER_R
  if (grid.isBlocked(x - r, y, z - r, x + r, y + PLAYER_H, z + r, true)) return true
  return boxes.some((b) => b.x < x + r - e && b.x + 1 > x - r + e && b.z < z + r - e && b.z + 1 > z - r + e && b.y < y + PLAYER_H - e && b.y + b.h > y + e)
}

/** Whether a player there is in razor wire: it cuts and slows them (effectKinds.ts `wire`). */
export const isInWire = (grid: Grid, { x, y, z }: { x: number; y: number; z: number }) => grid.hasWire(x - PLAYER_R, y, z - PLAYER_R, x + PLAYER_R, y + PLAYER_H, z + PLAYER_R)

/** The highest thing under a player's feet, at or below `from`; and whose machine it is. */
export function floorAt(grid: Grid, boxes: Boxes, x: number, z: number, from: number, r = PLAYER_R - 0.02): { y: number; on: string | null } {
  let y = 0
  let on: string | null = null
  for (const cx of [x - r, x + r]) for (const cz of [z - r, z + r]) y = Math.max(y, grid.floorUnder(cx, cz, from))
  // (By all of them: what is in their way by its edge is under them by it.)
  const wide = Math.max(r, PLAYER_R)
  y = Math.max(y, grid.solidUnder(x - wide, z - wide, x + wide, z + wide, from))
  for (const b of boxes)
    if (b.x < x + r && b.x + 1 > x - r && b.z < z + r && b.z + 1 > z - r && b.y + b.h <= from + 0.05 && b.y + b.h > y) {
      y = b.y + b.h
      on = b.id
    }
  return { y, on }
}

/** How far off room is looked for, for someone in what is solid (m). */
const FREE_R = 1.5
/** For someone in what is solid, whom no step gets out: the nearest place with room for them, up a step at the most; null: none so near. */
export function freeNear(grid: Grid, boxes: Boxes, { x, y, z }: { x: number; y: number; z: number }) {
  for (let r = 0.05; r <= FREE_R; r += 0.05)
    for (let k = 0; k < 16; k++) {
      const [nx, nz] = [x + Math.sin((k * Math.PI) / 8) * r, z + Math.cos((k * Math.PI) / 8) * r]
      const ny = Math.max(y, floorAt(grid, boxes, nx, nz, y + STRIDE_UP, PLAYER_R).y)
      if (!isBlockedAt(grid, boxes, nx, ny, nz)) return { x: nx, y: ny, z: nz }
    }
  return null
}

/** Moves a player on: (dx, dz) is the way they press (a length of 1 at most); `isAuto`: a step up is climbed with no jump asked for. */
export function walk(w: Walker, dx: number, dz: number, isJump: boolean, isAuto: boolean, dt: number, grid: Grid, boxes: Boxes, rules: { gravity: number; speed: number }) {
  const isWet = isWetAt(grid, w.y)
  const v = WALK.v * rules.speed * (isWet ? SWIM_K : 1)
  const isInside = (x: number, z: number) => [-PLAYER_R, PLAYER_R].every((dx) => [-PLAYER_R, PLAYER_R].every((dz) => isSomewhere(x + dx, z + dz)))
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
  const [mx, mz] = [dx * v * dt, dz * v * dt]
  /** Along a wall that stands at a slant. */
  const slide = () =>
    SLIDE_TURNS.some((turn) => {
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
      return go(w.x + (mx * cos - mz * sin) * cos, w.z + (mz * cos + mx * sin) * cos)
    })
  /** Round what juts out by a hair from a wall they go along: where the next piece of it stands. */
  const round = () => {
    const isFree = (x: number, z: number) => isInside(x, z) && (!isBlockedAt(grid, boxes, x, w.y, z) || stepAt(x, z, STRIDE_UP) !== null)
    const m = Math.hypot(mx, mz)
    return [0, ...SLIDE_TURNS].some((turn) => {
      const [ux, uz] = [(mx * Math.cos(turn) - mz * Math.sin(turn)) / m, (mz * Math.cos(turn) + mx * Math.sin(turn)) / m]
      return ROUND_BY.some((o) => {
        const [x, z] = [w.x - uz * o, w.z + ux * o]
        return isFree(x + ux * ROUND_AHEAD, z + uz * ROUND_AHEAD) && go(x + ux * m * Math.cos(turn), z + uz * m * Math.cos(turn))
      })
    })
  }
  if ((w.isGrounded || isWet) && (isJump || (isAuto && w.vy <= 0))) {
    const isStepAt = (x: number, z: number) => isInside(x, z) && isBlockedAt(grid, boxes, x, w.y, z) && stepAt(x, z, STRIDE_UP) === null && stepAt(x, z, isWet ? CLIMB_UP_WET : CLIMB_UP) !== null
    // (Along either wall too, as they slide where they press at a slant; and nearer, where a running step ahead is past
    // the step and in the wall behind it: in a narrow pit it is one or the other.)
    let isStep = false
    if (dx || dz)
      for (let ahead = Math.max(CLIMB_NEAREST, v * CLIMB_AHEAD_S); !isStep && ahead >= CLIMB_NEAREST; ahead = ahead > CLIMB_NEAREST ? Math.max(CLIMB_NEAREST, ahead / 2) : 0)
        isStep = isStepAt(w.x + dx * ahead, w.z + dz * ahead) || isStepAt(w.x + dx * ahead, w.z) || isStepAt(w.x, w.z + dz * ahead)
    if (isStep || isJump) {
      w.vy = Math.max(isStep ? Math.sqrt(2 * GRAVITY * rules.gravity * CLIMB_RISE) : 0, isJump ? WALK.jumpV : 0) * (isWet ? WET_JUMP_K : 1)
      w.isGrounded = false
    }
  }
  if ((dx || dz) && !go(w.x + mx, w.z + mz) && !(mx && go(w.x + mx, w.z)) && !(mz && go(w.x, w.z + mz)) && !slide()) round()

  w.vy = Math.max(-FALL_V_MAX, w.vy - GRAVITY * rules.gravity * dt)
  const from = w.y
  let y = w.y + w.vy * dt
  if (w.vy > 0) {
    if (isBlockedAt(grid, boxes, w.x, y, w.z)) (y = w.y), (w.vy = 0)
    w.isGrounded = false
    w.on = null
  } else {
    const floor = floorAt(grid, boxes, w.x, w.z, from + 0.05)
    const low = Math.max(floor.y, grid.waterY - 0.75)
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
