// The wall of The Creator's machines round all of the land (cordon.ts), laid over it for the page and the server alike:
// from post to post over the ground as it lies, into the houses it comes to and on behind them, shut with a gate where
// a street goes through and once more on the bridge over it; a pylon every so far, with one of their guns on it. What
// grew or was parked on its line is gone. Who stands behind it: cordonArmy.ts.

import { isWithinCordon, placeBy, sidesNear, type Side } from './cordon'
import { stretchOf } from './fenceModel'
import { slopeAt } from './fine'
import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, isLand } from './grid'
import { heightOf, isMaterial, isPlant, kindOf } from './kinds'
import type { Land } from './land'
import LANES from './lanes.json'
import type { Stand } from './ruin'
import { groundIn } from './scar'

type Ground = { y: number; under: Stand['under'] }

const LONG = stretchOf('cordon')
/** A pylon stands at each corner, and at every so many stretches (m). */
const PYLON_EVERY = LONG * 8
/** A street is this wide to each side of a lane's middle (m); a bridge that carries one goes on no farther than this from it, with its hard shoulder and its walk. */
const STREET_BY = 4
const BRIDGE_BY = 16
/** So far in from a street's gate concrete stands before it (m). */
const BLOCK_IN = 3
/** What grows nearer than this is cut down (m). */
const CLEARED = 1.8
/** What is over the ground by this much is a bridge, not a kerb (m). */
const BRIDGE = 2.5
/** Within a stretch the ground goes up or down by no more than this (m): else there is a wall there, and it goes level to that. */
const STEP_MOST = 1.2
/** How high it goes over the ground, its pylons and what stands on them with it. */
const TOP = 5

/** Where a lane goes through the wall. */
export const CROSSINGS: readonly { x: number; z: number; lane: number }[] = (LANES as { at: number[] }[]).flatMap(({ at }, lane) => {
  const all: { x: number; z: number; lane: number }[] = []
  for (let i = 2; i < at.length; i += 2) {
    const [ax, az, bx, bz] = at.slice(i - 2, i + 2)
    const [mx, mz, r] = [(ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) / 2]
    for (const { side } of sidesNear(mx, mz, r + 0.01)) {
      const within = (x: number, z: number) => (z - side.z) * side.ux - (x - side.x) * side.uz
      const [a, b] = [within(ax, az), within(bx, bz)]
      if (a === b || a > 0 === b > 0) continue
      const k = a / (a - b)
      const [x, z] = [ax + (bx - ax) * k, az + (bz - az) * k]
      const along = (x - side.x) * side.ux + (z - side.z) * side.uz
      if (along >= 0 && along <= side.l) all.push({ x, z, lane })
    }
  }
  return all
})
const crossedIn = new Map<string, { x: number; z: number }[]>()
const cellOfCrossing = (v: number) => Math.floor(v / 32)
for (const c of CROSSINGS) {
  const key = `${cellOfCrossing(c.x)},${cellOfCrossing(c.z)}`
  crossedIn.set(key, [...(crossedIn.get(key) ?? []), c])
}
/** Whether a street goes through the wall nearer to a place than `by` (m, no more than 32). */
export const isByStreet = (x: number, z: number, by: number) =>
  [-1, 0, 1].some((i) => [-1, 0, 1].some((k) => crossedIn.get(`${cellOfCrossing(x) + i},${cellOfCrossing(z) + k}`)?.some((c) => Math.hypot(c.x - x, c.z - z) < by)))

/** The open ground of a land, as it is drawn: how high it is at a place, and the cell that is its top; null: a house is there, or nothing yet. `isBridge`: of what goes over it there. The last squares asked of are kept. */
export function openGround(land: Pick<Land, 'chunk' | 'fineOf' | 'parts'>) {
  const kept = new Map<number, { cells: Uint16Array; fine: ReturnType<Land['fineOf']> }>()
  return (x: number, z: number, isBridge = false): Ground | null => {
    const [i, k] = [Math.floor(x), Math.floor(z)]
    if (!isLand(i, k)) return null
    const c = chunkOf(i, k)
    if (land.parts?.isReady(c) === false) return null
    let s = kept.get(c)
    if (!s) {
      if (kept.size > 24) kept.delete(kept.keys().next().value!)
      kept.set(c, (s = { cells: land.chunk(c), fine: land.fineOf(c) }))
    }
    const { cells, fine } = s
    let n = groundIn(cells, fine, i & (CHUNK - 1), k & (CHUNK - 1))
    if (!n) return null
    if (isBridge) {
      const from = n + BRIDGE
      n = HEIGHT
      while (n > from && !(heightOf(cells[inChunk(i, n - 1, k)]) && isMaterial(kindOf(cells[inChunk(i, n - 1, k)])))) n--
      if (n <= from) return null
    }
    const top = n - 1 + heightOf(cells[inChunk(i, n - 1, k)])
    const [x0, z0] = cornerOf(c)
    return { y: slopeAt(fine, x - x0, z - z0, top) ?? top, under: [i, n - 1, k] }
  }
}

/** The land with the wall round it, and shut beyond. */
export function withCordon(land: Land): Land {
  /** The columns of a square, x by z, that are cleared for it. */
  const cleared = (c: number, each: (column: number) => void) => {
    const [x0, z0] = cornerOf(c)
    if (!sidesNear(x0 + CHUNK / 2, z0 + CHUNK / 2, CHUNK).length) return
    for (let x = 0; x < CHUNK; x++) for (let z = 0; z < CHUNK; z++) if (sidesNear(x0 + x + 0.5, z0 + z + 0.5, CLEARED).length) each((x * CHUNK + z) * HEIGHT)
  }
  const chunk = (c: number) => {
    const cells = land.chunk(c)
    cleared(c, (column) => {
      for (let y = 0; y < HEIGHT; y++) if (isPlant(kindOf(cells[column + y]))) cells[column + y] = 0
    })
    return cells
  }
  const groundAt = openGround({ chunk, fineOf: land.fineOf, parts: land.parts })
  /** Just on either side of the line, whichever is open. */
  const beside = (side: Side, along: number, isBridge: boolean) => {
    for (const within of [0.4, -0.4]) {
      const { x, z } = placeBy(side, along, within)
      const ground = groundAt(x, z, isBridge)
      if (ground) return ground
    }
    return null
  }
  const seedOf = (x: number, z: number) => ((Math.abs(x * 31 + z * 17) * 10) % 997) / 997 + 0.001
  const make = (c: number): Stand[] => {
    const [x0, z0] = cornerOf(c)
    const all: Stand[] = []
    const [mx, mz] = [x0 + CHUNK / 2, z0 + CHUNK / 2]
    for (const { side, along } of sidesNear(mx, mz, CHUNK)) {
      const turn = Math.atan2(-side.uz, side.ux)
      const n = Math.round(side.l / LONG)
      for (let k = Math.max(0, Math.floor((along - CHUNK) / LONG)); k <= Math.min(n, Math.ceil((along + CHUNK) / LONG)); k++) {
        const from = k * LONG
        const post = placeBy(side, from)
        // (A corner is the end of one side and the beginning of the next.)
        if (k < n && !(from % PYLON_EVERY) && chunkOf(post.x, post.z) === c) {
          const ground = groundAt(post.x + 0.01, post.z + 0.01) ?? beside(side, from, false)
          if (ground) all.push({ kind: 'pylon', ...post, y: ground.y, turn: 0, seed: seedOf(post.x, post.z), under: ground.under })
        }
        const { x, z } = placeBy(side, from + LONG / 2)
        if (k === n || chunkOf(x, z) !== c) continue
        const isStreet = isByStreet(x, z, STREET_BY)
        for (const isBridge of isByStreet(x, z, BRIDGE_BY) ? [false, true] : [false]) {
          const at = [0, 0.25, 0.5, 0.75, 1].map((s) => beside(side, from + s * LONG, isBridge))
          const known = at.filter((g) => g !== null)
          if (!known.length) continue
          const middle = at[2] ?? known[known.length >> 1]
          const [left, right] = [at[0] ?? known[0], at[4] ?? known.at(-1)!]
          const y = [middle.y, left.y, right.y].sort((p, q) => p - q)[1]
          const rise = [left, right].map((end) => (Math.abs(end.y - y) > STEP_MOST ? 0 : end.y - y)) as [number, number]
          all.push({ kind: isStreet || isBridge ? 'cordonGate' : 'cordon', x, z, y, turn, seed: seedOf(x, z), under: middle.under, stretch: { l: LONG, rise, mitre: [0, 0], isFirst: false, isLast: false } })
          if (!isStreet || isBridge) continue
          const block = placeBy(side, from + LONG / 2, BLOCK_IN)
          const ground = chunkOf(block.x, block.z) === c ? groundAt(block.x, block.z) : null
          if (ground && Math.abs(ground.y - y) < 0.5) all.push({ kind: 'barrier', ...block, y: ground.y, turn: turn + (seedOf(z, x) - 0.5) * 0.3, seed: seedOf(z, x), under: ground.under })
        }
      }
    }
    return all
  }
  const made = new Map<number, Stand[]>()
  const isOnLine = (c: number) => {
    const [x0, z0] = cornerOf(c)
    return sidesNear(x0 + CHUNK / 2, z0 + CHUNK / 2, CHUNK).length > 0
  }
  const standsOf = (c: number) => {
    const known = made.get(c)
    if (known) return known
    const all = make(c)
    if (land.parts?.isReady(c) !== false) made.set(c, all)
    return all
  }
  return {
    ...land,
    chunk,
    topOf: (c) => land.topOf(c) + (isOnLine(c) ? TOP : 0),
    standsOf: (c) => (isOnLine(c) ? [...(land.standsOf?.(c) ?? []), ...standsOf(c)] : (land.standsOf?.(c) ?? [])),
    isOpen: isWithinCordon,
  }
}
