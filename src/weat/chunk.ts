// The land as it is drawn, a square of it (grid.ts, CHUNK) at a time: its cubes' open sides in one mesh, with the
// tiles on them, and everything that has a model of its own, with the grass, the flowers and the lines painted on the
// ground, in another. The leaves are a third (foliage.ts).

import * as T from 'three'

import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, isInside, type Grid } from './grid'
import { DRY_GRASS, GRASS, heightOf, isCube, isTiledSlab, isTree, kindOf, sinkOf, treeOf } from './kinds'
import { fbm, hash, noise, type Line } from './land'
import { buildCell, Builder, hasModel } from './model'
import { tileAt, tileOf, TILE_VARIANTS } from './tiles'

/** The sides that can be seen: up, and the four round. (Never the one below.) */
const SIDES = [
  { n: [0, 1, 0], at: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [1, 0, 0], at: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [0, 0, 1], at: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [-1, 0, 0], at: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 0, -1], at: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]]
/** The land's colours are kept over this, to go a little over 1 (the material's own colour puts it back: stage.ts). */
export const TINT_MAX = 1.5

export type ChunkModel = { land: T.BufferGeometry; things: T.BufferGeometry; /** The leaves of its trees and bushes (foliage.ts); null: it has none. */ leaves: T.BufferGeometry | null; /** The lamps in it, and the trees' crowns: each its middle, and how far it reaches round and up. */ lamps: T.Vector3[]; crowns: Crown[] }
export type Crown = { at: T.Vector3; r: number; up: number }

/** Room for one square's sides, used again for each, and made larger as one needs it. */
let room = roomFor(4096)
function roomFor(quads: number) {
  return { quads, at: new Float32Array(quads * 12), normal: new Int8Array(quads * 12), uv: new Uint16Array(quads * 8), color: new Uint8Array(quads * 12) }
}
function widen() {
  const was = room
  room = roomFor(was.quads * 2)
  for (const k of ['at', 'normal', 'uv', 'color'] as const) room[k].set(was[k])
}

/** Where the middle of a tree's crown is, of its height. */
const CROWN_AT = 0.6

export function buildChunk(grid: Grid, c: number, lines: readonly Line[] = []): ChunkModel {
  const [x0, z0] = cornerOf(c)
  const cells = grid.chunk(c)!
  // (Within the square straight from its cells: it is asked for many thousand times.)
  const get = (x: number, y: number, z: number) => (chunkOf(x, z) === c && isInside(x, y, z) ? cells[inChunk(x, y, z)] : grid.get(x, y, z))
  let n = 0
  const lamps: T.Vector3[] = []
  const crowns: Crown[] = []
  const b = new Builder(c + 1)
  for (let x = x0; x < x0 + CHUNK; x++)
    for (let z = z0; z < z0 + CHUNK; z++) {
      const column = inChunk(x, 0, z)
      // Meadows of one green and another; the rest only a little lighter and darker, from place to place.
      const greens = [fbm(x * 0.13 + 3, z * 0.13), fbm(x * 0.13 + 3.13, z * 0.13), fbm(x * 0.13 + 3, z * 0.13 + 0.13), fbm(x * 0.13 + 3.13, z * 0.13 + 0.13)]
      for (let y = 0; y < HEIGHT; y++) {
        const cell = cells[column + y]
        if (!cell) continue
        if (hasModel(cell)) {
          const one = new Builder(hash(x * 97 + y, z * 89) + 0.001, b.foliage)
          const foot = y - sinkOf(cell, (down) => (y < down ? 0 : cells[column + y - down]))
          buildCell(one, cell, x, foot, z)
          b.add(one)
          const kind = kindOf(cell)
          if (kind === 'lamp') lamps.push(new T.Vector3(x + 0.5, foot + 0.5, z + 0.5))
          if (isTree(kind)) {
            const { h, r } = treeOf(cell)
            const tall = h || 3
            crowns.push({ at: new T.Vector3(x + 0.5, foot + tall * CROWN_AT, z + 0.5), r: h ? r : 1, up: tall * (1 - CROWN_AT) })
          }
          continue
        }
        const high = isTiledSlab(cell) ? 0.5 : 1
        const above = get(x, y + 1, z)
        for (let s = 0; s < SIDES.length; s++) {
          const side = SIDES[s]
          const beside = s ? get(x + side.n[0], y, z + side.n[2]) : above
          if (s || high === 1 ? isCube(beside) || ((!s || high < 1) && isTiledSlab(beside)) : false) continue
          // (Grass under a cube is bare on its sides.)
          const isTop = s === 0
          const isGreen = (cell & ~(7 << 6)) === GRASS
          const shown = (isGreen || cell === DRY_GRASS) && !isTop && isCube(above) ? 1 : cell
          const t = tileAt(tileOf(shown, isTop), Math.floor(hash(x * 5 + s, z * 7 + y * 3) * TILE_VARIANTS))
          if (n === room.quads) widen()
          const { at, normal, uv, color } = room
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
            const K = 255 / TINT_MAX
            if (isGreen && shown !== 1) (color[j] = (0.82 + k * 0.42) * K), (color[j + 1] = (0.9 + k * 0.2) * K), (color[j + 2] = (0.72 + k * 0.4) * K)
            else color[j] = color[j + 1] = color[j + 2] = (0.92 + noise((x + p[0]) * 0.4, (z + p[2]) * 0.4 + (y + p[1]) * 0.7) * 0.16) * K
          }
          n++
        }
        if (!above && (cell === GRASS || cell === DRY_GRASS)) grow(b, x, y + high, z, cell === DRY_GRASS)
      }
    }
  for (const l of lines) paint(b, l, x0, z0, get)
  const land = new T.BufferGeometry()
  land.setAttribute('position', new T.BufferAttribute(room.at.slice(0, n * 12), 3))
  land.setAttribute('normal', new T.BufferAttribute(room.normal.slice(0, n * 12), 3, true))
  land.setAttribute('uv', new T.BufferAttribute(room.uv.slice(0, n * 8), 2, true))
  land.setAttribute('color', new T.BufferAttribute(room.color.slice(0, n * 12), 3, true))
  const index = n * 4 > 65535 ? new Uint32Array(n * 6) : new Uint16Array(n * 6)
  for (let i = 0; i < n; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6)
  land.setIndex(new T.BufferAttribute(index, 1))
  return { land, things: b.geometry(), leaves: b.foliage.geometry(), lamps, crowns }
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
function paint(b: Builder, l: Line, x0: number, z0: number, get: Grid['get']) {
  const [x, z] = [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2]
  const [X, Z] = [x0 + Math.min(CHUNK - 1, Math.floor(x)), z0 + Math.min(CHUNK - 1, Math.floor(z))]
  const under = Math.ceil(l.y) - 1
  if (under + (heightOf(get(X, under, Z)) || -1) !== l.y || heightOf(get(X, under + 1, Z))) return
  const far = Math.hypot(l.x1 - l.x0, l.z1 - l.z0)
  const way = Math.atan2(l.x1 - l.x0, l.z1 - l.z0)
  if (l.kind === 'rail') b.part('box', '#8d8078', x0 + x, l.y + 0.16, z0 + z, l.w, 0.14, far, 0, way, 0, 0, 0)
  else if (l.kind === 'sleeper') b.part('box', '#8b8378', x0 + x, l.y + 0.04, z0 + z, l.w, 0.12, far, 0, way)
  else b.part('flat', PAINTS[l.kind], x0 + x, l.y + 0.012, z0 + z, l.w, 1, far, 0, way, 0, 0, 0.03)
}
