// The land as it is drawn, a square of it (grid.ts, CHUNK) at a time: its cubes' open sides in one mesh, with the
// tiles on them, and everything that has a model of its own, with the grass, the flowers and the lines painted on the
// ground, in another. The leaves are a third (foliage.ts).

import * as T from 'three'

import { drawStretch } from './fenceModel'
import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, isInside, type Grid } from './grid'
import { drawBox, drawPiece, drawSlope, isWhole, slopeAt, topKey, type Face, type FineSquare, type Patch, type Tone, type Trims } from './fine'
import { DRY_GRASS, GRASS, heightOf, isCube, isTiledSlab, isTree, kindOf, shapeOf, sinkOf, toneOf, treeOf } from './kinds'
import { fbm, hash, noise, type Line } from './land'
import { buildCell, Builder, hasModel, TUBE_L } from './model'
import type { Grime, Stand } from './ruin'
import { isSpill, LAMP_AT, lampLit, lookOfStand, signalLit, SPILLS } from './ruinModel'
import { apart } from './laid'
import { deepAt, dustAt, groundReader, markOn, type Made, type Scar } from './scar'
import { shelterOf, type Shelter } from './shelter'
import { armOf, SIGNALS, type SignalLight } from './signals'
import { zoneAt, type ZoneId } from './zones'
import { fineTile, tileAt, tileOf, TILE_VARIANTS } from './tiles'

/** The sides that can be seen: up, and the four round. (Never the one below.) */
const SIDES = [
  { n: [0, 1, 0], at: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [1, 0, 0], at: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [0, 0, 1], at: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [-1, 0, 0], at: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 0, -1], at: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]]
/** Which of the file's sides (fine.ts) each of those is. */
const FILE_SIDE = [-1, 0, 1, 2, 3]
/** The land's colours are kept over this, to go a little over 1 (the material's own colour puts it back: stage.ts). */
export const TINT_MAX = 1.5

export type ChunkModel = { land: T.BufferGeometry; things: T.BufferGeometry; /** The leaves of its trees and bushes (foliage.ts); null: it has none. */ leaves: T.BufferGeometry | null; /** The lamps in it, and the trees' crowns: each its middle, and how far it reaches round and up. */ lamps: Lamp[]; crowns: Crown[]; /** What stands in it that someone may be under (shelter.ts). */ shelters: Shelter[]; signals: SignalModel[]; /** What burns of its street lamps, where there is power again (alliance.ts), by the zone they are in. */ streets: StreetLamps[] }
/** A lamp; `isIndoors`: under a roof, as in a garage. */
export type Lamp = { at: T.Vector3; isIndoors: boolean }
/** What burns of a traffic light (signals.ts), by what it shows. */
export type SignalModel = { crossing: number; way: 0 | 1; lit: Record<SignalLight, T.BufferGeometry> }
export type StreetLamps = { zone: ZoneId; lit: T.BufferGeometry; lamps: Lamp[] }
export type Crown = { at: T.Vector3; r: number; up: number }

/** Room for one square's sides, used again for each, and made larger as one needs it. */
let room = roomFor(4096)
function roomFor(quads: number) {
  return { quads, at: new Float32Array(quads * 12), normal: new Int8Array(quads * 12), uv: new Uint16Array(quads * 8), color: new Uint16Array(quads * 12), soil: new Uint8Array(quads * 16) }
}
function widen() {
  const was = room
  room = roomFor(was.quads * 2)
  for (const k of ['at', 'normal', 'uv', 'color', 'soil'] as const) room[k].set(was[k])
}

/** Whether there is a roof over a place. */
export const isCovered = (grid: Grid, x: number, y: number, z: number) => {
  for (let up = Math.floor(y) + 1; up < HEIGHT; up++) {
    const cell = grid.get(x, up, z)
    if (toneOf(cell) && !hasModel(cell)) return true
  }
  return false
}

/** Where the middle of a tree's crown is, of its height. */
const CROWN_AT = 0.6

/** The land's tones, and those among them a building's own parts are in. */
export type Tones = { all: readonly Tone[]; trims: Trims }
/** Ground goes on from one cell to the next where the next is no more than so much higher or lower (m): more is a wall. */
const GOES_ON = 1.75
/** Two tops no farther from one another than this (m) are of one ground. */
const SAME_TOP = 0.25
/** What is painted on the ground is drawn so far over it (m). */
const PAINT_T = 0.012
/** All of a cell's top, by its corners (x and z by turns). */
const WHOLE = [0, 1, 1, 1, 1, 0, 0, 0]
/** A cell, and those round it. */
const ROUND = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]] as const
/** Which cell a piece of a top lies in, counted from the one it is told for. (It never lies in more than one.) */
function cellUnder(at: readonly number[]) {
  const sum = [0, 0]
  at.forEach((v, i) => (sum[i % 2] += v))
  return sum.map((v) => Math.floor(v / (at.length / 2))) as [number, number]
}

type Asked = [grid: Grid, c: number, lines?: readonly Line[], fine?: FineSquare | null, tones?: Tones | null, made?: Omit<Made, 'get'> | null, stands?: readonly Stand[], grime?: Grime | null]

/** A square, all of it at once. */
export function buildChunk(...asked: Asked): ChunkModel {
  const steps = buildingChunk(...asked)
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

/** The same a little at a time, for a frame to stop where its time is up: each step is a row of cells or less. One square alone may be on its way (`room`). */
export function* buildingChunk(...[grid, c, lines = [], fine = null, tones = null, made = null, stands = [], grime = null]: Asked): Generator<void, ChunkModel> {
  const [x0, z0] = cornerOf(c)
  const cells = grid.chunk(c)!
  // (Within the square straight from its cells: it is asked for many thousand times.)
  const getNow = (x: number, y: number, z: number) => (chunkOf(x, z) === c && isInside(x, y, z) ? cells[inChunk(x, y, z)] : grid.get(x, y, z))
  // Ground an explosion has marked is drawn as it was made, only lower: its cells, taken down for walking, are not looked at.
  const isScarred = !!made && [[0, 0], [-1, 0], [CHUNK, 0], [0, -1], [0, CHUNK]].some(([dx, dz]) => isInside(x0 + dx, 0, z0 + dz) && made.scarOf(chunkOf(x0 + dx, z0 + dz)))
  const ground = isScarred ? groundReader({ ...made, get: getNow }) : null
  const scar = made?.scarOf(c) ?? null
  const get = ground
    ? (x: number, y: number, z: number) => {
        const was = ground.at(x, z)
        return was && y >= 0 && y < was.length ? was[y] : getNow(x, y, z)
      }
    : getNow
  const lowerBy = (x: number, z: number) => (scar ? deepAt(scar, x - x0, z - z0) : 0)
  let n = 0
  const lamps: Lamp[] = []
  const signals: SignalModel[] = []
  const crowns: Crown[] = []
  const streets = new Map<ZoneId, { lit: Builder; lamps: Lamp[] }>()
  const shelters: Shelter[] = []
  const b = new Builder(c + 1)
  const E = 0.002
  /** How much dirt (0) and soot (1) lies at a place on the ground (soil.ts lays them). */
  const soilAt = (x: number, z: number, which: 0 | 1) => {
    const [u, v] = [Math.max(0, Math.min(CHUNK, x - x0)), Math.max(0, Math.min(CHUNK, z - z0))]
    const [i, k] = [Math.min(CHUNK - 1, Math.floor(u)), Math.min(CHUNK - 1, Math.floor(v))]
    const [fu, fv] = [u - i, v - k]
    const at = (i * (CHUNK + 1) + k) * 2 + which
    const next = at + (CHUNK + 1) * 2
    return ((grime![at] * (1 - fv) + grime![at + 2] * fv) * (1 - fu) + (grime![next] * (1 - fv) + grime![next + 2] * fv) * fu) * 255
  }
  /** What is drawn now stands on a roof: `soil` tells that too (veil.ts). */
  let isOnRoof = false
  const face: Face = (at, face, tone, uv, variant, k) => {
    const isSoiled = !!grime && face[1] > 0.6
    if (n === room.quads) widen()
    const t = tileAt(fineTile(tone.tile), variant)
    const [i12, i8] = [n * 12, n * 8]
    const K = (65535 / TINT_MAX) * k
    for (let i = 0; i < 4; i++) {
      for (const j of [0, 1] as const) room.soil[n * 16 + i * 4 + j] = isSoiled ? soilAt(at[i * 3], at[i * 3 + 2], j) : 0
      room.soil[n * 16 + i * 4 + 2] = isOnRoof ? 255 : 0
      for (let j = 0; j < 3; j++) {
        room.at[i12 + i * 3 + j] = at[i * 3 + j]
        room.normal[i12 + i * 3 + j] = Math.round(face[j] * 127)
        room.color[i12 + i * 3 + j] = Math.min(65535, tone.color[j] * K)
      }
      room.uv[i8 + i * 2] = (t.u + t.w * (uv[i * 2] * (1 - 2 * E) + E)) * 65535
      room.uv[i8 + i * 2 + 1] = (t.v + t.h * (uv[i * 2 + 1] * (1 - 2 * E) + E)) * 65535
    }
    n++
  }
  // What is drawn finer than its cells, of which they are all still there; and the open sides it covers.
  const covered = fine?.pieces.length ? new Uint8Array(CHUNK * CHUNK * HEIGHT) : null
  if (fine && tones && covered)
    for (const p of fine.pieces) {
      if (!isWhole(p, get, x0, z0)) continue
      if (!p.isElsewhere) drawPiece(face, p, tones.all, tones.trims, x0, z0)
      for (let i = 0; i < p.over.length; i += 3) {
        const [x, z] = [p.over[i], p.over[i + 1]]
        if (x >= 0 && z >= 0 && x < CHUNK && z < CHUNK) for (let y = p.y; y < p.y + p.h; y++) covered[(x * CHUNK + z) * HEIGHT + y] |= 1 << p.over[i + 2]
      }
    }
  yield
  /** How high the ground is drawn at a place, where the top of its cell is at `y`; `ofX` and `ofZ`: the cell, for a place on its edge. */
  const slope = (x: number, z: number, y: number, ofX = Math.floor(x), ofZ = Math.floor(z)) => (slopeAt(fine, x - x0, z - z0, y, [ofX - x0, ofZ - z0]) ?? y) - lowerBy(x, z)
  /** Where a thing's foot is drawn: on the slope of finely drawn ground, or on half a cube. */
  const footOf = (cell: number, x: number, y: number, z: number) => {
    let down = 1
    while (hasModel(get(x, y - down, z))) down++
    const under = get(x, y - down, z)
    return toneOf(under) ? slope(x + 0.5, z + 0.5, y - down + heightOf(under)) + down - 1 : y - sinkOf(cell, (n) => get(x, y - n, z))
  }
  const isGround = (cell: number) => !!toneOf(cell) && (isCube(cell) || isTiledSlab(cell))
  /** The top a cell's column goes up to from it, open above, and that it is this cell's own; null: it goes on up, as a wall does. */
  const topOver = (x: number, y: number, z: number) => {
    for (let up = y; up <= y + 2; up++) {
      const above = get(x, up + 1, z)
      if (isGround(above)) continue
      return above && !hasModel(above) ? null : { y: up + (isTiledSlab(get(x, up, z)) ? 0.5 : 1), isOwn: up === y }
    }
    return null
  }
  /** The top beside one at `y` that the ground may go on to, the nearest as high; null: none. */
  const topBeside = (x: number, y: number, z: number) => {
    let best: number | null = null
    for (let i = Math.ceil(y + GOES_ON) - 1; i >= Math.max(0, Math.ceil(y - GOES_ON) - 1); i--) {
      const cell = get(x, i, z)
      if (!isGround(cell) || isGround(get(x, i + 1, z))) continue
      const top = i + (isTiledSlab(cell) ? 0.5 : 1)
      if (Math.abs(top - y) <= GOES_ON && (best === null || Math.abs(top - y) < Math.abs(best - y))) best = top
    }
    return best
  }
  /** The pieces told for the top of any cell, another square's too. */
  const beside = new Map<number, FineSquare | null>([[c, fine]])
  const toldFor = (x: number, z: number, y: number) => {
    const square = chunkOf(x, z)
    if (!beside.has(square)) beside.set(square, made?.fineOf(square) ?? null)
    return beside.get(square)?.tops.get(topKey(x, z, y))
  }
  /** Where there is a top to be seen at a cell, if it is of the same ground as one at `y`: how high. */
  const topAlike = (x: number, z: number, y: number) =>
    [y, y - 0.5, y + 0.5].find((top) => {
      const up = Math.ceil(top) - 1
      const [cell, above] = [get(x, up, z), get(x, up + 1, z)]
      const isSlab = isTiledSlab(cell)
      if (!toneOf(cell) || !(isCube(cell) || isSlab) || up + (isSlab ? 0.5 : 1) !== top || isCube(above) || (!isSlab && isTiledSlab(above))) return false
      return Math.abs(slope(x + 0.5, z + 0.5, y) - slope(x + 0.5, z + 0.5, top)) < SAME_TOP
    })
  /** What of each piece that lies in a cell is drawn, by the piece: its own first, then those of the cells round it. */
  const laid = new Map<string, Map<Patch, readonly (readonly number[])[]>>()
  const laidIn = (x: number, z: number, y: number) => {
    const key = `${x},${z},${y}`
    const known = laid.get(key)
    if (known) return known
    const all: { patch: Patch | null; at: readonly number[] }[] = []
    for (const [dx, dz] of ROUND) {
      const top = topAlike(x + dx, z + dz, y)
      if (top === undefined) continue
      const told = toldFor(x + dx, z + dz, top)
      if (!dx && !dz && !told?.some((p) => !p.isPaint)) all.push({ patch: null, at: WHOLE })
      for (const patch of told ?? []) {
        const under = cellUnder(patch.at)
        if (under[0] === -dx && under[1] === -dz) all.push({ patch, at: patch.at.map((v, i) => v + (i % 2 ? dz : dx)) })
      }
    }
    const drawn = new Map<Patch, readonly (readonly number[])[]>()
    for (const isPaint of [false, true]) {
      const some = all.filter((p) => !!p.patch?.isPaint === isPaint)
      const left = apart(some.map((p) => p.at))
      some.forEach(({ patch }, i) => patch && drawn.set(patch, left[i]))
    }
    laid.set(key, drawn)
    return drawn
  }
  /** The pieces the top of a cell of this square is drawn by, what is painted on it last; `tone`: of what is not told by them, all of it. */
  const piecesOf = (x: number, y: number, z: number, tone: Tone) => {
    const told = fine?.tops.get(topKey(x, z, y)) ?? []
    const pieces: { at: readonly number[]; tone: Tone; isPaint: boolean }[] = told.some((p) => !p.isPaint) ? [] : [{ at: WHOLE, tone, isPaint: false }]
    for (const p of told) {
      const [dx, dz] = cellUnder(p.at)
      const left = (laidIn(x + dx, z + dz, y).get(p) ?? []).map((at) => at.map((v, i) => v + (i % 2 ? dz : dx)))
      for (const at of left) pieces.push({ at, tone: tones!.all[p.tone], isPaint: p.isPaint })
    }
    return pieces
  }
  for (let x = x0; x < x0 + CHUNK; x++)
    for (let z = z0; z < z0 + CHUNK; z++) {
      const column = inChunk(x, 0, z)
      // Meadows of one green and another; the rest only a little lighter and darker, from place to place.
      const greens = [fbm(x * 0.13 + 3, z * 0.13), fbm(x * 0.13 + 3.13, z * 0.13), fbm(x * 0.13 + 3, z * 0.13 + 0.13), fbm(x * 0.13 + 3.13, z * 0.13 + 0.13)]
      const was = ground?.at(x, z)
      const onIt = scar && was ? markOn(scar, x - x0, z - z0) : 0
      for (let y = 0; y < HEIGHT; y++) {
        const cell = was && y < was.length ? was[y] : cells[column + y]
        if (!cell) continue
        if (hasModel(cell)) {
          const one = new Builder(hash(x * 97 + y, z * 89) + 0.001, b.foliage)
          const foot = footOf(cell, x, y, z)
          buildCell(one, cell, x, foot, z)
          b.add(one)
          const kind = kindOf(cell)
          if (kind === 'lamp') lamps.push({ at: new T.Vector3(x + 0.5, foot + 0.5, z + 0.5 + (shapeOf(cell) === 'block' ? 0 : TUBE_L / 2)), isIndoors: isCovered(grid, x, y, z) })
          if (isTree(kind)) {
            const { h, r } = treeOf(cell)
            const tall = h || 3
            crowns.push({ at: new T.Vector3(x + 0.5, foot + tall * CROWN_AT, z + 0.5), r: h ? r : 1, up: tall * (1 - CROWN_AT) })
          }
          continue
        }
        const high = isTiledSlab(cell) ? 0.5 : 1
        const above = get(x, y + 1, z)
        const tone = tones?.all[toneOf(cell)]
        const isMarked = !!onIt && y === was!.length - 1
        for (let s = 0; s < SIDES.length; s++) {
          const side = SIDES[s]
          // (Ground goes on under what fills a shut way in, which may stand out before a wall at a slant and is not drawn.)
          const isUnderWay = !s && y + 1 < HEIGHT && !!covered?.[column + y + 1] && !!fine?.tops.has(topKey(x, z, y + high))
          const beside = s ? get(x + side.n[0], y, z + side.n[2]) : isUnderWay ? 0 : above
          if (s || high === 1 ? isCube(beside) || ((!s || high < 1) && isTiledSlab(beside)) : false) continue
          const isTop = s === 0
          if (scar && isMarked && isTop) {
            drawScarred(face, scar, x - x0, z - z0, x0, z0, piecesOf(x, y + high, z, toneOf(cell) ? tone! : BARE), (px, pz) => slope(px, pz, y + high), onIt)
            continue
          }
          if (tone && toneOf(cell)) {
            const variant = Math.floor(hash(x * 5 + s, z * 7 + y * 3) * TILE_VARIANTS)
            const k = 0.97 + noise(x * 0.4, z * 0.4 + y * 0.7) * 0.06
            if (!isTop) {
              if (covered && covered[column + y] & (1 << FILE_SIDE[s])) continue
              // (Where the ground goes on to what is beside it, there is no side; elsewhere it is from where that is drawn up to where its own top is.)
              const [bx, bz] = [x + side.n[0], z + side.n[2]]
              const own = fine ? topOver(x, y, z) : null
              // (Not to what lies over this, as a bridge's end does: there the side is seen from under it.)
              const over = own && topBeside(bx, own.y, bz)
              const next = over && over < y + 1 ? over : null
              const ends = [side.at[0], side.at[1]].map((p) => {
                const [px, pz] = [x + p[0], z + p[2]]
                return { own: own ? slope(px, pz, own.y, x, z) : null, next: typeof next === 'number' ? slope(px, pz, next, bx, bz) : null }
              })
              if (ends.every((e) => e.own !== null && e.next !== null && e.own - e.next < 0.01)) continue
              const isFoot = !beside && toneOf(get(bx, y - 1, bz))
              const [low, top] = [ends.map((e, i) => Math.min(y, isFoot ? slope(x + side.at[i][0], z + side.at[i][2], y, bx, bz) : y, e.next ?? y)), ends.map((e) => (e.own === null ? y + high : own!.isOwn ? e.own : Math.min(y + high, e.own)))]
              if (top.every((t, i) => t <= low[i])) continue
              const heights = [low[0], low[1], Math.max(top[1], low[1]), Math.max(top[0], low[0])]
              face(side.at.flatMap((p, i) => [x + p[0], heights[i], z + p[2]]), side.n, tone, UV.flat(), variant, k)
              continue
            }
            // (The way it faces, as it slopes.)
            const [h00, h10, h01, h11] = [slope(x, z, y + high, x, z), slope(x + 1, z, y + high, x, z), slope(x, z + 1, y + high, x, z), slope(x + 1, z + 1, y + high, x, z)]
            const [gx, gz] = [(h10 + h11 - h00 - h01) / 2, (h01 + h11 - h00 - h10) / 2]
            const l = Math.hypot(gx, 1, gz)
            const lies = [-gx / l, 1 / l, -gz / l] as const
            for (const { at, tone: t, isPaint } of piecesOf(x, y + high, z, tone)) {
              const over = isPaint ? PAINT_T : 0
              const m = at.length / 2
              for (let i = 1; i < m - 1; i += 2) {
                const corners = [0, i, i + 1, Math.min(i + 2, m - 1)]
                face(corners.flatMap((j) => [x + at[j * 2], slope(x + at[j * 2], z + at[j * 2 + 1], y + high, x, z) + over, z + at[j * 2 + 1]]), lies, t, corners.flatMap((j) => [Math.max(0, Math.min(1, at[j * 2])), Math.max(0, Math.min(1, 1 - at[j * 2 + 1]))]), variant, k)
              }
            }
            continue
          }
          // (Grass under a cube is bare on its sides.)
          const isGreen = (cell & ~(7 << 6)) === GRASS
          const shown = (isGreen || cell === DRY_GRASS) && !isTop && isCube(above) ? 1 : cell
          const t = tileAt(tileOf(shown, isTop), Math.floor(hash(x * 5 + s, z * 7 + y * 3) * TILE_VARIANTS))
          if (n === room.quads) widen()
          const { at, normal, uv, color } = room
          room.soil.fill(0, n * 16, n * 16 + 16)
          const [i12, i8] = [n * 12, n * 8]
          for (let i = 0; i < 4; i++) {
            const p = side.at[i]
            const j = i12 + i * 3
            at[j] = x + p[0]
            at[j + 1] = y + p[1] * high
            at[j + 2] = z + p[2]
            normal[j] = side.n[0] * 127
            normal[j + 1] = side.n[1] * 127
            normal[j + 2] = side.n[2] * 127
            const e = 0.002
            uv[i8 + i * 2] = (t.u + t.w * (UV[i][0] * (1 - 2 * e) + e)) * 65535
            uv[i8 + i * 2 + 1] = (t.v + t.h * ((isTop ? UV[i][1] : 1 - (1 - UV[i][1]) * high) * (1 - 2 * e) + e)) * 65535
            const k = greens[p[0] + p[2] * 2]
            const K = 65535 / TINT_MAX
            if (isGreen && shown !== 1) (color[j] = (0.82 + k * 0.42) * K), (color[j + 1] = (0.9 + k * 0.2) * K), (color[j + 2] = (0.72 + k * 0.4) * K)
            else color[j] = color[j + 1] = color[j + 2] = (0.92 + noise((x + p[0]) * 0.4, (z + p[2]) * 0.4 + (y + p[1]) * 0.7) * 0.16) * K
          }
          n++
        }
        if (!above && !isMarked && (cell === GRASS || cell === DRY_GRASS)) grow(b, x, y + high, z, cell === DRY_GRASS)
      }
      if (z % 4 === 3) yield
    }
  if (fine && tones)
    for (const box of fine.boxes) {
      const [x, y, z] = box.under
      // (Gone with the ground an explosion took from under it: solids.ts has it so too.)
      const under = getNow(x0 + x, y, z0 + z)
      const top = y + heightOf(under)
      // (Not what stands on the ground against a wall, a corner of it in the building's own cells.)
      const [cos, sin] = [Math.cos(box.turn) / 2, Math.sin(box.turn) / 2]
      isOnRoof = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([u, o]) => !isCovered(grid, Math.floor(x0 + box.x + cos * box.w * u - sin * box.d * o), y, Math.floor(z0 + box.z + sin * box.w * u + cos * box.d * o)))
      if (toneOf(under)) drawBox(face, box, slope(x0 + x + 0.5, z0 + z + 0.5, top) - top + box.y, tones.all, x0, z0)
    }
  isOnRoof = false
  if (fine && tones) for (const p of fine.slopes) if (toneOf(get(x0 + p.under[0], p.under[1], z0 + p.under[2]))) drawSlope(face, p, tones.all, x0, z0)
  /** How high the ground is drawn at a place about the height `y`, for what lies on it; null: something stands there. */
  const lieAt = (y: number) => (x: number, z: number) => {
    const [i, k] = [Math.floor(x), Math.floor(z)]
    if (!isInside(i, 0, k)) return null
    let up = Math.min(HEIGHT - 2, Math.ceil(y) + 1)
    while (up > 0 && !get(i, up, k)) up--
    const cell = get(i, up, k)
    const top = up + heightOf(cell)
    return !toneOf(cell) || hasModel(cell) || Math.abs(top - y) > 1 ? null : slope(x, z, top)
  }
  for (const s of stands) {
    const [i, j, k] = s.under
    // (Gone with the ground under it, as solids.ts has it.)
    if (!toneOf(getNow(i, j, k))) continue
    const one = new Builder(s.seed, b.foliage)
    // (At its own height, told as finely: either side of a post it is the same.)
    if (s.stretch) one.in(s.x, s.y, s.z, s.turn, () => drawStretch(one, s.kind, s.stretch))
    else if (isSpill(s.kind)) SPILLS[s.kind].lay(one, s.x, s.z, s.turn, lieAt(s.y))
    else {
      const [of, long, y] = [s.signal === undefined ? null : SIGNALS[s.signal], s.signal === undefined ? undefined : armOf(SIGNALS[s.signal]).long, slope(s.x, s.z, s.y)]
      const { draw, lamp } = lookOfStand(s.kind)
      one.standsAt(s.x, s.z)
      one.in(s.x, y, s.z, s.turn, () => draw(one, long))
      const shelter = shelterOf(one.corners, { x: s.x, y, z: s.z })
      if (shelter) shelters.push(shelter)
      if (lamp) {
        const [sin, cos] = [Math.sin(s.turn), Math.cos(s.turn)]
        lamps.push({ at: new T.Vector3(s.x + lamp[0] * cos + lamp[2] * sin, y + lamp[1], s.z - lamp[0] * sin + lamp[2] * cos), isIndoors: false })
      }
      const lit = (light: SignalLight) => {
        const lens = new Builder(s.seed)
        lens.in(s.x, y, s.z, s.turn, () => signalLit(lens, long!, light))
        return lens.geometry()
      }
      const zone = s.kind === 'lamp' ? zoneAt(s.x, s.z) : null
      if (zone) {
        if (!streets.has(zone)) streets.set(zone, { lit: new Builder(s.seed), lamps: [] })
        const { lit, lamps } = streets.get(zone)!
        lit.in(s.x, y, s.z, s.turn, () => lampLit(lit))
        const [, up, out] = LAMP_AT
        lamps.push({ at: new T.Vector3(s.x + Math.sin(s.turn) * out, y + up, s.z + Math.cos(s.turn) * out), isIndoors: false })
      }
      if (of) signals.push({ crossing: of.crossing, way: of.way, lit: { red: lit('red'), yellow: lit('yellow'), green: lit('green') } })
    }
    b.add(one)
  }
  for (const l of lines) paint(b, l, x0, z0, get, slope, lowerBy)
  if (scar) strew(b, scar, x0, z0, (x, z) => { const was = ground?.at(x, z); return was ? was.length - 1 + heightOf(was[was.length - 1]) : null }, slope)
  yield
  const land = new T.BufferGeometry()
  land.setAttribute('position', new T.BufferAttribute(room.at.slice(0, n * 12), 3))
  land.setAttribute('normal', new T.BufferAttribute(room.normal.slice(0, n * 12), 3, true))
  land.setAttribute('uv', new T.BufferAttribute(room.uv.slice(0, n * 8), 2, true))
  land.setAttribute('color', new T.BufferAttribute(room.color.slice(0, n * 12), 3, true))
  if (grime) land.setAttribute('soil', new T.BufferAttribute(room.soil.slice(0, n * 16), 4, true))
  const index = n * 4 > 65535 ? new Uint32Array(n * 6) : new Uint16Array(n * 6)
  for (let i = 0, at = 0; i < n * 4; i += 4) (index[at++] = i), (index[at++] = i + 1), (index[at++] = i + 2), (index[at++] = i), (index[at++] = i + 2), (index[at++] = i + 3)
  land.setIndex(new T.BufferAttribute(index, 1))
  yield
  const things = b.geometry()
  yield
  return { land, things, leaves: b.foliage.geometry(), lamps, crowns, shelters, signals, streets: [...streets].map(([zone, { lit, lamps }]) => ({ zone, lit: lit.geometry(), lamps })) }
}

const GREENS = ['#6b9f45', '#7fb050', '#548a3c', '#8fbb5c']
const DRIES = ['#c2a55f', '#b5974f', '#d0b872', '#a88d4a']
/** The blades of grass on one cell, more of them where it is let grow, and now and then a flower. */
function grow(b: Builder, x: number, y: number, z: number, isDry: boolean) {
  const lush = noise(x * 0.3 + 12, z * 0.3)
  const tones = isDry ? DRIES : GREENS
  for (let i = 0; i < lush * lush * 5; i++) {
    const [u, v, h] = [hash(x * 31 + i, z * 17), hash(x * 13, z * 29 + i), 0.1 + hash(x + i * 7, z - i * 3) * 0.18]
    b.part('blade', tones[Math.floor(hash(i + x, z + 3) * 4)], x + u, y + h / 2, z + v, 0.1, h, 0.1, (u - 0.5) * 0.8, i, (v - 0.5) * 0.8)
    if (!isDry && noise(x * 0.45 + 40, z * 0.45) > 0.72 && hash(x + i, z * 3) > 0.72) b.part('bit', hash(x >> 2, z >> 2) > 0.6 ? '#e8d25c' : hash(x >> 2, z >> 2) > 0.3 ? '#f0ece0' : '#c76a9a', x + u, y + h, z + v, 0.065)
  }
}

const PAINTS = { white: '#e4e4dc', yellow: '#e0ab35', blue: '#4d7fb8' }
/** A line on the ground, so long as the ground it was painted on is there, and nothing stands on it. */
function paint(b: Builder, l: Line, x0: number, z0: number, get: Grid['get'], slope: (x: number, z: number, y: number, ofX?: number, ofZ?: number) => number, lowerBy: (x: number, z: number) => number) {
  const [x, z] = [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2]
  const [X, Z] = [x0 + Math.min(CHUNK - 1, Math.floor(x)), z0 + Math.min(CHUNK - 1, Math.floor(z))]
  const under = Math.ceil(l.y) - 1
  if (under + (heightOf(get(X, under, Z)) || -1) !== l.y || heightOf(get(X, under + 1, Z))) return
  const far = Math.hypot(l.x1 - l.x0, l.z1 - l.z0)
  const way = Math.atan2(l.x1 - l.x0, l.z1 - l.z0)
  // (Rails and what they lie on go on over a pit; paint is gone with what it was on.)
  const deep = lowerBy(x0 + x, z0 + z)
  const isTrack = l.kind === 'rail' || l.kind === 'sleeper'
  if (deep > BROKEN_DEEP && !isTrack) return
  const y = slope(x0 + x, z0 + z, l.y) + (isTrack ? deep : 0)
  // (A rail goes up as what it lies on does.)
  const rise = l.kind === 'rail' ? Math.atan2(slope(x0 + l.x1, z0 + l.z1, l.y, X, Z) - slope(x0 + l.x0, z0 + l.z0, l.y, X, Z), far) : 0
  if (l.kind === 'rail') b.in(x0 + x, y + 0.16, z0 + z, way, () => b.part('box', '#8d8078', 0, 0, 0, l.w, 0.14, far / Math.cos(rise), -rise, 0, 0, 0, 0))
  else if (l.kind === 'sleeper') b.part('box', '#8b8378', x0 + x, y + 0.04, z0 + z, l.w, 0.12, far, 0, way)
  else b.part('flat', PAINTS[l.kind], x0 + x, y + 0.012, z0 + z, l.w, 1, far, 0, way, 0, 0, 0.03)
}

// ── What an explosion has left (scar.ts) ──

/** Lower than this (m), what covered the ground is broken, and the earth under it lies open. */
const BROKEN_DEEP = 0.07
const EARTH = [new T.Color('#5a4433'), new T.Color('#6a523d'), new T.Color('#4c3a2d')].map((c) => c.toArray() as [number, number, number])
const DUST = [new T.Color('#9b8a73'), new T.Color('#8c7b66'), new T.Color('#a89880')].map((c) => c.toArray() as [number, number, number])
const BARE: Tone = { color: EARTH[1], tile: 'grit' }
/** How much of what it lies on the thickest dust hides. */
const DUST_HIDES = 0.86

/** The part of a flat shape (its corners x and z by turns) between two lines across it. */
function between(at: readonly number[], axis: 0 | 1, from: number, to: number): number[] {
  let shape = at as number[]
  for (const [edge, way] of [[from, 1], [to, -1]] as const) {
    const out: number[] = []
    for (let i = 0; i < shape.length; i += 2) {
      const j = (i + 2) % shape.length
      const [a, b] = [(shape[i + axis] - edge) * way, (shape[j + axis] - edge) * way]
      if (a >= 0) out.push(shape[i], shape[i + 1])
      if ((a > 1e-6 && b < -1e-6) || (a < -1e-6 && b > 1e-6)) out.push(shape[i] + ((shape[j] - shape[i]) * a) / (a - b), shape[i + 1] + ((shape[j + 1] - shape[i + 1]) * a) / (a - b))
    }
    shape = out
  }
  return shape
}

/** Draws the top of a cell that is marked, piece by small piece: how low each lies, and the earth or the dust on it. `x` and `z` in its square. */
function drawScarred(face: Face, s: Scar, x: number, z: number, x0: number, z0: number, patches: readonly { at: readonly number[]; tone: Tone; isPaint: boolean }[], heightAt: (x: number, z: number) => number, onIt: 1 | 2) {
  const n = onIt === 2 ? 4 : 2
  const [X, Z] = [x0 + x, z0 + z]
  for (const p of patches)
    for (let i = 0; i < n; i++) {
      const strip = between(p.at, 0, i / n, (i + 1) / n)
      if (strip.length < 6) continue
      for (let k = 0; k < n; k++) {
        const at = between(strip, 1, k / n, (k + 1) / n)
        if (at.length < 6) continue
        const [mx, mz] = [x + (i + 0.5) / n, z + (k + 0.5) / n]
        const [px, pz] = [Math.floor((x0 + mx) * 4), Math.floor((z0 + mz) * 4)]
        const chance = hash(px, pz)
        const deep = deepAt(s, mx, mz)
        // (Its broken edge is as it happens to break; what is thrown up round it is earth too.)
        const dust = Math.min(1, dustAt(s, mx, mz) * (0.75 + 0.5 * hash(px + 31, pz + 7)))
        const isEarth = deep > BROKEN_DEEP * (0.6 + 0.9 * chance) || deep < -0.03 - chance * 0.05 || dust > 0.42 + 0.5 * chance
        if (isEarth && p.isPaint) continue
        const pick = Math.floor(hash(px + 5, pz + 11) * 3)
        const under = isEarth ? EARTH[pick] : p.tone.color
        const hides = dust * (isEarth ? 0.3 : DUST_HIDES)
        const tone: Tone = { color: [0, 1, 2].map((j) => under[j] + (DUST[pick][j] - under[j]) * hides) as [number, number, number], tile: isEarth || hides > 0.45 ? 'grit' : p.tone.tile }
        const E = 0.02
        const [hx, hz] = [heightAt(X + mx - x + E, Z + mz - z) - heightAt(X + mx - x - E, Z + mz - z), heightAt(X + mx - x, Z + mz - z + E) - heightAt(X + mx - x, Z + mz - z - E)]
        const l = Math.hypot(hx, 2 * E, hz)
        const m = at.length / 2
        for (let q = 1; q < m - 1; q += 2) {
          const corners = [0, q, q + 1, Math.min(q + 2, m - 1)]
          face(corners.flatMap((j) => [X + at[j * 2], heightAt(X + at[j * 2], Z + at[j * 2 + 1]) + (p.isPaint ? 0.012 : 0), Z + at[j * 2 + 1]]), [-hx / l, (2 * E) / l, -hz / l], tone, corners.flatMap((j) => [Math.max(0, Math.min(1, at[j * 2])), Math.max(0, Math.min(1, 1 - at[j * 2 + 1]))]), Math.floor(chance * TILE_VARIANTS), 0.94 + chance * 0.12)
        }
      }
    }
}

const CLODS = ['#5a4433', '#6a523d', '#77756f', '#4d5158']
/** Clods of earth and broken bits of what covered it, about a pit. */
function strew(b: Builder, s: Scar, x0: number, z0: number, topAt: (x: number, z: number) => number | null, slope: (x: number, z: number, y: number) => number) {
  for (let i = 0; i < CHUNK * 2; i++)
    for (let k = 0; k < CHUNK * 2; k++) {
      const [px, pz] = [x0 * 2 + i, z0 * 2 + k]
      const [u, v, w] = [hash(px, pz + 900), hash(px + 900, pz), hash(px + 300, pz + 300)]
      const [x, z] = [i / 2 + u / 2, k / 2 + v / 2]
      if (w > dustAt(s, x, z) ** 2 * 0.3) continue
      const top = topAt(x0 + Math.floor(x), z0 + Math.floor(z))
      if (top === null) continue
      const size = 0.05 + hash(px + 77, pz) ** 2 * 0.16
      b.part('box', CLODS[Math.floor(hash(px, pz + 55) * 4)], x0 + x, slope(x0 + x, z0 + z, top) + size * 0.25, z0 + z, size, size * 0.8, size * 1.2, u * 0.7, v * 6, w)
    }
}
