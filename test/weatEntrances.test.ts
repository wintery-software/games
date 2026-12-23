// The ways in that are lit (entrances.ts): every one that leads somewhere, and what stands over it; no other.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { doorAt, doorsOf, outOf } from '@/weat/doors'
import { entranceModel } from '@/weat/entrances'
import { Grid, HEIGHT } from '@/weat/grid'
import { LAND_URL, readLand } from '@/weat/land'
import { PLACES } from '@/weat/rooms/all'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { floorAt, walk, type Walker } from '@/weat/walk'

const land = survivorsLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`)))))
const doors = doorsOf(land, PLACES)

/** The middles of what shines of a model, side by side (x, y, z). */
function litOf(model: ReturnType<typeof entranceModel>['model']) {
  const [geometry, all] = [model.geometry(), [] as number[][]]
  const [at, color] = [geometry.getAttribute('position'), geometry.getAttribute('color')]
  for (let i = 0; i < at.count; i += 3) if (color.getW(i) < 1) all.push([0, 1, 2].map((j) => (at.getComponent(i, j) + at.getComponent(i + 1, j) + at.getComponent(i + 2, j)) / 3))
  return all
}

test('every door one can go in at is lit, and nothing far from one is', () => {
  const { model, shines } = entranceModel(land, doors)
  expect(shines).toHaveLength(doors.length)
  const lit = litOf(model)
  for (const d of doors) expect(lit.some(([x, , z]) => Math.hypot(x - d.x, z - d.z) < d.w / 2 + 0.6), `${d.place} ${d.x},${d.z}`).toBe(true)
  for (const [x, , z] of lit) expect(Math.min(...doors.map((d) => Math.hypot(x - d.x, z - d.z) - d.w / 2))).toBeLessThan(12)
})

test('the letters over a door shine with it, those over a shut one do not', () => {
  const over = (list: typeof doors) => litOf(entranceModel(land, list).model).filter(([, y]) => y > 16)
  const front = doors.filter((d) => d.place === 'orlo' && Math.hypot(d.x - 542.4, d.z - 501.6) < 1)
  expect(front).toHaveLength(1)
  expect(over(front).length).toBeGreaterThan(20)
  expect(entranceModel(land, []).model.count).toBe(0)
})

/** ORLO's ways in as they are there: ten doors and three garages (x, z), and how far down a stair one is (m). */
const ORLO: [x: number, z: number, down?: number][] = [[469.6, 499.7, 2], [483.9, 501.7], [498.2, 501.7], [509.1, 498.3], [529.7, 501.7], [542.4, 501.6], [552.2, 501.6], [573.9, 401], [577, 410.1], [574.4, 443.7, 1], [577, 415.5], [577, 428], [577, 472.6]]

test('ORLO is gone into where it is there, and nowhere else', () => {
  const found = doors.filter((d) => d.place === 'orlo')
  for (const [x, z, down = 0] of ORLO) {
    const near = found.filter((d) => Math.hypot(d.x - x, d.z - z) < 0.8)
    expect(near, `${x},${z}`).toHaveLength(1)
    expect(near[0].y).toBe(12 - down)
  }
  expect(found.map((d) => [d.x.toFixed(1), d.z.toFixed(1)])).toHaveLength(ORLO.length)
})

test('its stairs are walked down to the door, and up again', () => {
  const grid = new Grid(land.chunk, solidsOf(land))
  for (const { way, x, z } of [{ way: [[471, 506.5], [471, 499.7]], x: 469.6, z: 499.7 }, { way: [[579, 448.5], [574.6, 448.5], [574.4, 445.2]], x: 574.4, z: 443.7 }]) {
    const w: Walker = { x: way[0][0], y: floorAt(grid, [], way[0][0], way[0][1], HEIGHT).y, z: way[0][1], vy: 0, isGrounded: true, on: null }
    const go = ([tx, tz]: number[]) => {
      for (let t = 0; t < 600 && Math.hypot(tx - w.x, tz - w.z) > 0.1; t++) {
        const far = Math.hypot(tx - w.x, tz - w.z)
        walk(w, (tx - w.x) / far, (tz - w.z) / far, false, false, 0.016, grid, [], { gravity: 1, speed: 1 })
      }
      expect(Math.hypot(tx - w.x, tz - w.z), `${tx},${tz}`).toBeLessThan(0.15)
    }
    way.forEach(go)
    const door = doorAt(doors, w)!
    expect(Math.hypot(door.x - x, door.z - z)).toBeLessThan(0.8)
    // (Come out, one may stand on the lowest step.)
    expect(Math.abs(outOf(grid, door)!.y - door.y)).toBeLessThan(0.3)
    way.toReversed().forEach(go)
    expect(w.y).toBeCloseTo(12, 0)
  }
})

test('in every door hangs what opens in it: as large as its opening, at its own height', () => {
  const { frames } = entranceModel(land, doors)
  expect(frames).toHaveLength(doors.length)
  const wide: unknown[] = []
  for (const [i, f] of frames.entries()) {
    const d = doors[i]
    const name = `${d.place} ${d.x.toFixed(1)},${d.z.toFixed(1)}`
    expect(Math.hypot(f.x - d.x, f.z - d.z), name).toBeLessThan(1.4)
    if (d.y >= 0) expect(f.y - f.rise, name).toBe(d.y)
    expect(f.w, name).toBeGreaterThan(0.7)
    expect(f.h, name).toBeGreaterThan(1.8)
    expect(Math.sin(f.turn) * d.nx + Math.cos(f.turn) * d.nz, name).toBeGreaterThan(0.95)
    // (No leaf is as wide as a car.)
    if (d.kind === 'pull' && f.w > 3) wide.push([name, f.w])
  }
  expect(wide).toEqual([])
})
