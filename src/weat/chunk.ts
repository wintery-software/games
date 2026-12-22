// The land as it is drawn, a square of it (grid.ts, CHUNK) at a time: its cubes' open sides in one mesh, with the
// tiles on them, and everything that has a model of its own, with the grass and the flowers, in another.

import * as T from 'three'

import { CHUNK, HEIGHT, SIZE, type Grid } from './grid'
import { GRASS, isCube, kindOf } from './kinds'
import { fbm, hash, noise } from './land'
import { buildCell, Builder, hasModel } from './model'
import { tileAt, tileOf, TILE_VARIANTS } from './tiles'

/** The sides the camera or the sun can see: up, to its lower right, to its lower left, and the sun's own. */
const SIDES = [
  { n: [0, 1, 0], at: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [1, 0, 0], at: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [0, 0, 1], at: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [-1, 0, 0], at: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
] as const
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]]

export type ChunkModel = { land: T.BufferGeometry; things: T.BufferGeometry; /** The lamps in it. */ lamps: T.Vector3[] }

export function buildChunk(grid: Grid, c: number): ChunkModel {
  const perSide = SIZE / CHUNK
  const x0 = Math.floor(c / perSide) * CHUNK
  const z0 = (c % perSide) * CHUNK
  const at: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const color: number[] = []
  const index: number[] = []
  const lamps: T.Vector3[] = []
  const b = new Builder(c + 1)
  for (let x = x0; x < x0 + CHUNK; x++)
    for (let z = z0; z < z0 + CHUNK; z++) {
      for (let y = 0; y < HEIGHT; y++) {
        const cell = grid.get(x, y, z)
        if (!cell) continue
        if (hasModel(cell)) {
          const one = new Builder(hash(x * 97 + y, z * 89) + 0.001)
          buildCell(one, cell, x, y, z)
          b.add(one)
          if (kindOf(cell) === 'lamp') lamps.push(new T.Vector3(x + 0.5, y + 0.5, z + 0.5))
          continue
        }
        for (let s = 0; s < 4; s++) {
          const side = SIDES[s]
          if (isCube(grid.get(x + side.n[0], y + side.n[1], z + side.n[2]))) continue
          // (Grass under a cube is bare on its sides.)
          const isTop = s === 0
          const shown = cell === GRASS && !isTop && isCube(grid.get(x, y + 1, z)) ? 1 : cell
          const t = tileAt(tileOf(shown, isTop), Math.floor(hash(x * 5 + s, z * 7 + y * 3) * TILE_VARIANTS))
          const first = at.length / 3
          side.at.forEach((p, i) => {
            at.push(x + p[0], y + p[1], z + p[2])
            normal.push(...side.n)
            const e = 0.002
            uv.push(t.u + t.w * (UV[i][0] * (1 - 2 * e) + e), t.v + t.h * (UV[i][1] * (1 - 2 * e) + e))
            // Meadows of one green and another; the rest only a little lighter and darker, from place to place.
            const [X, Z] = [x + p[0], z + p[2]]
            const k = fbm(X * 0.13 + 3, Z * 0.13)
            if (shown === GRASS) color.push(0.82 + k * 0.42, 0.9 + k * 0.2, 0.72 + k * 0.4)
            else color.push(...Array(3).fill(0.92 + noise(X * 0.4, Z * 0.4 + (y + p[1]) * 0.7) * 0.16))
          })
          index.push(first, first + 1, first + 2, first, first + 2, first + 3)
        }
        if (cell === GRASS && !grid.get(x, y + 1, z)) grow(b, x, y + 1, z)
      }
    }
  const land = new T.BufferGeometry()
  land.setAttribute('position', new T.BufferAttribute(new Float32Array(at), 3))
  land.setAttribute('normal', new T.BufferAttribute(new Int8Array(normal.map((n) => n * 127)), 3, true))
  land.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2))
  land.setAttribute('color', new T.BufferAttribute(new Float32Array(color), 3))
  land.setIndex(index)
  return { land, things: b.geometry(), lamps }
}

/** The blades of grass on one cell, and now and then a flower. */
function grow(b: Builder, x: number, y: number, z: number) {
  const lush = noise(x * 0.3 + 12, z * 0.3)
  for (let i = 0; i < 2 + lush * 5; i++) {
    const [u, v, h] = [hash(x * 31 + i, z * 17), hash(x * 13, z * 29 + i), 0.12 + hash(x + i * 7, z - i * 3) * 0.2]
    b.part('blade', ['#6b9f45', '#7fb050', '#548a3c', '#8fbb5c'][Math.floor(hash(i + x, z + 3) * 4)], x + u, y + h / 2, z + v, 0.1, h, 0.1, (u - 0.5) * 0.8, i, (v - 0.5) * 0.8)
    if (noise(x * 0.45 + 40, z * 0.45) > 0.66 && hash(x + i, z * 3) > 0.72) b.part('bit', hash(x >> 2, z >> 2) > 0.6 ? '#e8d25c' : hash(x >> 2, z >> 2) > 0.3 ? '#f0ece0' : '#c76a9a', x + u, y + h, z + v, 0.065)
  }
}
