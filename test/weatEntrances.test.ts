// The ways in that are lit (entrances.ts): every one that leads somewhere, and what stands over it; no other.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { doorsOf } from '@/weat/doors'
import { entranceModel } from '@/weat/entrances'
import { LAND_URL, readLand } from '@/weat/land'
import { PLACES } from '@/weat/rooms/all'
import { survivorsLand } from '@/weat/shut'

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
