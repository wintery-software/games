import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import * as T from 'three'
import { describe, expect, it } from 'vitest'

import { buildChunk, type Lamp } from '@/weat/chunk'
import { grained } from '@/weat/grain'
import { chunkOf, Grid, squaresIn } from '@/weat/grid'
import { cellOf } from '@/weat/kinds'
import { LAMP_PARS, LampLight, REACH } from '@/weat/lampLight'
import { LAND_URL, readLand } from '@/weat/land'
import { survivorsLand } from '@/weat/shut'

const gl = { copyTextureToTexture: () => {} } as unknown as T.WebGLRenderer
const settle = (light: LampLight, grid: Grid, look: { x: number; z: number }) => {
  do light.step(look, grid, gl, 1000)
  while (!light.isDone)
}
const lampAt = (x: number, y: number, z: number, isIndoors = true): Lamp => ({ at: new T.Vector3(x + 0.5, y + 0.5, z + 0.5), isIndoors })

describe('the light of the lamps', () => {
  /** A passage under the ground from x 100 to 104, its floor at 12 and its roof at 15, the ground at 16; open to the sky from z 120. */
  const passage = () => {
    const grid = new Grid()
    for (let x = 80; x < 130; x++) for (let z = 80; z < 140; z++) for (let y = 0; y < 16; y++) if (x < 100 || x > 104 || y < 12 || (y === 15 && z < 120)) grid.set(x, y, z, cellOf('concrete'))
    return grid
  }
  it('goes along a passage and out at its end, and through neither its walls nor its roof', () => {
    const [grid, light] = [passage(), new LampLight('#fff', '#fff')]
    light.set(chunkOf(102, 116), [lampAt(102, 14, 116)])
    settle(light, grid, { x: 102, z: 110 })
    const all = (x: number, y: number, z: number) => light.at(x, y, z).all
    expect(all(102, 12, 116)).toBeGreaterThan(0.2)
    expect(all(102, 12, 108)).toBeGreaterThan(0)
    expect(all(102, 12, 123)).toBeGreaterThan(0)
    // The light on its floor comes from over it.
    expect(light.at(102, 12, 116).from.y).toBeCloseTo(all(102, 12, 116))
    // The ground over it, and what is past its walls.
    for (let z = 104; z < 118; z++) for (const x of [90, 98, 102, 106, 112]) expect(all(x, 16, z)).toBe(0)
    for (const x of [97, 98, 106, 107]) expect(all(x, 13, 116)).toBe(0)
  })
  it('is the same wherever they are who look at it, under its roof or in the open', () => {
    const grid = passage()
    const of = (z: number) => {
      const light = new LampLight('#fff', '#fff')
      for (const at of [96, 104, 112]) light.set(chunkOf(102, at), [lampAt(102, 14, at)])
      settle(light, grid, { x: 102, z })
      return [90, 98, 106, 114, 122].map((at) => light.at(102, 12, at).all)
    }
    expect(of(125)).toEqual(of(100))
  })
  it('leaves nothing behind as a lamp goes, or as they who look go far off', () => {
    const [grid, light] = [passage(), new LampLight('#fff', '#fff')]
    const c = chunkOf(102, 116)
    light.set(c, [lampAt(102, 14, 116)])
    settle(light, grid, { x: 102, z: 110 })
    const was = light.at(102, 12, 116).all
    settle(light, grid, { x: 102, z: 300 })
    expect(light.at(102, 12, 116).all).toBeCloseTo(0, 5)
    settle(light, grid, { x: 102, z: 110 })
    expect(light.at(102, 12, 116).all).toBeCloseTo(was, 5)
    light.set(c, [])
    expect(light.at(102, 12, 116).all).toBeCloseTo(0, 5)
  })
  it('comes in where a wall is taken down', () => {
    const [grid, light] = [passage(), new LampLight('#fff', '#fff')]
    const c = chunkOf(102, 116)
    light.set(c, [lampAt(102, 14, 116)])
    settle(light, grid, { x: 102, z: 110 })
    for (let x = 105; x < 110; x++) for (let y = 12; y < 15; y++) for (let z = 115; z < 118; z++) grid.set(x, y, z, 0)
    light.set(c, [lampAt(102, 14, 116)], true)
    settle(light, grid, { x: 102, z: 110 })
    expect(light.at(108, 13, 116).all).toBeGreaterThan(0)
  })
  it('is in the passage under the railway from one end to the other, and not on the rails over it', () => {
    const land = survivorsLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`)))))
    const grid = new Grid(land.chunk)
    const light = new LampLight('#fff', '#fff')
    for (const c of squaresIn(484 - REACH, 790, 484 + REACH, 860)) {
      const { lamps } = buildChunk(grid, c, land.linesOf(c), land.fineOf(c), { all: land.tones, trims: land.trims }, null, [], land.grimeOf!(c))
      light.set(c, lamps)
    }
    for (const z of [800, 825, 850]) {
      settle(light, grid, { x: 484, z })
      for (let at = 802; at < 850; at++) if (Math.abs(at - z) < 30) expect(light.at(484, 12, at).all, `${at} from ${z}`).toBeGreaterThan(0.15)
    }
    settle(light, grid, { x: 484, z: 825 })
    // (Between the platform's stairs it is open to the sky: some of the light comes up there.)
    for (const z of [804, 808, 812, 840]) for (const x of [478, 484, 490]) expect(light.at(x, 16, z).all, `${x} ${z}`).toBeLessThan(0.01)
  }, 60_000)
})

it('is asked for by every material that is lit by the lamps', () => {
  const s: Parameters<typeof grained>[0] = { uniforms: {}, fragmentShader: '#include <common>\n#include <lights_fragment_begin>' }
  const { uniforms } = new LampLight('#fff', '#fff')
  grained(s, { value: new T.Vector2() }, uniforms)
  expect(s.fragmentShader).toContain(LAMP_PARS)
  expect(s.fragmentShader).toContain('irradiance += lampsOn(')
  expect(s.uniforms.lampLight).toBe(uniforms.lampLight)
})
