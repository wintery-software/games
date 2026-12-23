// The planes that stand at the airfield (planes.ts), on the land itself: on open ground, off the streets, and in no one's way.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { expect, test } from 'vitest'

import { chunkOf, Grid, HEIGHT, inChunk, SIZE } from '@/weat/grid'
import { headingOf, heightOf, hitsOf, isPlane, isPlant, kindOf } from '@/weat/kinds'
import { LAND_URL, readLand } from '@/weat/land'
import LANES from '@/weat/lanes.json'
import { Builder, buildCell } from '@/weat/model'
import { overOf, parkPlanes } from '@/weat/parkPlanes'
import { PARKED, planeOf, PLANES, spansOver, type PlaneKind } from '@/weat/planes'
import { floorAt, isBlockedAt } from '@/weat/walk'

const bare = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))))
const land = parkPlanes(bare)
const grid = new Grid(land.chunk)
const before = new Grid(bare.chunk)

/** The cells of all planes. */
const cells: { x: number; y: number; z: number; cell: number }[] = []
for (const c of new Set(PARKED.flatMap(({ x, z }) => [-16, 0, 16].flatMap((dx) => [-16, 0, 16].map((dz) => [x + dx, z + dz] as const))).filter(([x, z]) => x >= 0 && z >= 0 && x < SIZE && z < SIZE).map(([x, z]) => chunkOf(Math.floor(x), Math.floor(z))))) {
  const [x0, z0] = [Math.floor(c / 64) * 16, (c % 64) * 16]
  const here = land.chunk(c)
  for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) for (let y = 0; y < HEIGHT; y++) if (isPlane(kindOf(here[inChunk(x, y, z)]))) cells.push({ x, y, z, cell: here[inChunk(x, y, z)] })
}

test('each stands in its place, its nose the right way, on open and level ground', () => {
  const middles = cells.filter(({ cell }) => kindOf(cell) === 'plane')
  expect(middles.length).toBe(PARKED.length)
  for (const p of PARKED) {
    const m = middles.find(({ x, z }) => x === Math.floor(p.x) && z === Math.floor(p.z))!
    expect(planeOf(m.cell)).toEqual({ kind: p.kind, livery: p.livery })
    const off = headingOf(m.cell) - Math.atan2(p.dx, p.dz)
    expect(Math.cos(off)).toBeGreaterThan(Math.cos(0.1))
    const { l } = PLANES[p.kind]
    for (let s = -0.45; s <= 0.45; s += 0.05) {
      const [x, z] = [m.x + 0.5 + Math.sin(headingOf(m.cell)) * l * s, m.z + 0.5 + Math.cos(headingOf(m.cell)) * l * s]
      if (x < 0 || z < 0) continue
      expect(Math.abs(before.floorUnder(x, z, HEIGHT) - m.y), `${p.kind} at ${p.x} ${p.z}`).toBeLessThanOrEqual(1)
    }
  }
})

test('nothing of the land is lost, and all of a plane is under the top of its square', () => {
  for (const { x, y, z } of cells) {
    expect(before.get(x, y, z)).toBe(0)
    expect(y).toBeLessThan(land.topOf(chunkOf(x, z)))
  }
})

test('none stands in another, on a street, or where someone comes in', () => {
  const at = new Set(cells.map(({ x, z }) => x * SIZE + z))
  for (const [x, z] of land.roads) expect(at.has(x * SIZE + z)).toBe(false)
  for (const lane of LANES) for (let i = 0; i < lane.at.length; i += 2) for (const { x, z } of cells) if (Math.abs(x - lane.at[i]) < 3 && Math.abs(z - lane.at[i + 1]) < 3) throw new Error(`a plane at ${x} ${z} is on a street`)
  // (By their outlines, seen from above.)
  const over = PARKED.map((p) => {
    const way = Math.round((Math.atan2(p.dx, p.dz) * 16) / Math.PI) * (Math.PI / 16)
    return (x: number, z: number) => !!overOf(p.kind, (x - Math.floor(p.x)) * Math.sin(way) + (z - Math.floor(p.z)) * Math.cos(way), (x - Math.floor(p.x)) * Math.cos(way) - (z - Math.floor(p.z)) * Math.sin(way))
  })
  for (const { x, z } of cells) expect(over.filter((o) => o(x, z)).length, `${x} ${z}`).toBeLessThan(2)
})

test('they are walked round and not through, and shut no one in or out', () => {
  // (Every place by them one could stand before, and can now, is still reached from every other.)
  const [x0, x1, z0, z1] = [Math.min(...cells.map((c) => c.x)) - 4, Math.max(...cells.map((c) => c.x)) + 4, 0, Math.max(...cells.map((c) => c.z)) + 4]
  const stood = (g: Grid) => {
    const seen = new Set<number>()
    const next = [[(PARKED[0].x | 0) + 0.5, 0, (PARKED[0].z | 0) + 20.5]]
    next[0][1] = g.floorUnder(next[0][0], next[0][2], HEIGHT)
    while (next.length) {
      const [x, y, z] = next.pop()!
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [nx, nz] = [x + dx, z + dz]
        if (nx < Math.max(0, x0) || nx > x1 || nz < z0 || nz > z1) continue
        const isUp = isBlockedAt(g, [], nx, y, nz)
        const to = floorAt(g, [], nx, nz, isUp ? y + 1.01 : y).y
        const key = (Math.floor(nx) * SIZE + Math.floor(nz)) * 128 + to * 2
        if (seen.has(key) || y - to > 3 || (isUp && (to <= y || isBlockedAt(g, [], nx, to, nz)))) continue
        seen.add(key)
        next.push([nx, to, nz])
      }
    }
    return seen
  }
  const was = stood(before)
  const now = stood(grid)
  const taken = new Set(cells.map(({ x, z }) => x * SIZE + z))
  // (Nor is where a plane itself is now.)
  const isIn = (key: number) => isBlockedAt(grid, [], Math.floor(key / 128 / SIZE) + 0.5, (key % 128) / 2, (Math.floor(key / 128) % SIZE) + 0.5)
  const lost = [...was].filter((key) => !now.has(key) && !taken.has(Math.floor(key / 128)) && !isIn(key))
  // (But for a corner here and there between a wing and a body.)
  expect(was.size).toBeGreaterThan(20_000)
  expect(lost.length).toBeLessThan(12)
  const large = PARKED[0]
  const y = before.floorUnder(large.x, large.z, HEIGHT)
  expect(isBlockedAt(grid, [], large.x, y, large.z)).toBe(true)
})

test('nothing breaks one, and it is no plant', () => {
  expect(hitsOf('plane')).toBe(Infinity)
  expect(isPlant('planeBody')).toBe(false)
  for (const { cell } of cells) expect(heightOf(cell)).toBe(1)
})

test('each is drawn as large as it is, and whole on the ground', () => {
  for (const kind of Object.keys(PLANES) as PlaneKind[]) {
    const p = PARKED.find((q) => q.kind === kind)!
    const { cell } = cells.find(({ x, z, cell }) => kindOf(cell) === 'plane' && x === Math.floor(p.x) && z === Math.floor(p.z))!
    const b = new Builder()
    // (Not turned: its way taken off.)
    buildCell(b, cell & 0x7ff, -0.5, 0, -0.5)
    const g = b.geometry()
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    const { l, span, fin } = PLANES[kind]
    expect(max.x - min.x).toBeGreaterThan(span - 0.1)
    expect(max.x - min.x).toBeLessThan(span + 1)
    expect(max.z - min.z).toBeGreaterThan(l - 0.1)
    expect(max.z - min.z).toBeLessThan(l + 2)
    expect(max.y).toBeCloseTo(fin.top, 0)
    expect(Math.abs(min.y)).toBeLessThan(0.06)
    const all = g.attributes.position.array as Float32Array
    expect(all.every(Number.isFinite)).toBe(true)
    expect(all.length / 9).toBeLessThan(2600)
  }
})

test('each is in the way just where it is drawn, as high as anyone reaches', () => {
  const around = [[0, 0], ...[0.08, 0.16].flatMap((d) => [[d, 0], [-d, 0], [0, d], [0, -d]])]
  for (const kind of Object.keys(PLANES) as PlaneKind[]) {
    const p = PARKED.find((q) => q.kind === kind)!
    const { cell } = cells.find(({ x, z, cell }) => kindOf(cell) === 'plane' && x === Math.floor(p.x) && z === Math.floor(p.z))!
    const b = new Builder()
    buildCell(b, cell & 0x7ff, -0.5, 0, -0.5)
    const mesh = new Mesh(b.geometry(), new MeshBasicMaterial({ side: DoubleSide }))
    const { l, span } = PLANES[kind]
    let [n, unmet, undrawn] = [0, 0, 0]
    for (let x = -span / 2 + 0.05; x < span / 2; x += 0.31)
      for (let z = -l / 2 + 0.05; z < l / 2; z += 0.31) {
        // What is drawn over the place, and what is in the way there.
        const drawn = new Raycaster(new Vector3(x, -1, z), new Vector3(0, 1, 0), 0, 3.2).intersectObject(mesh).map((h) => h.point.y)
        const spans = around.map(([dx, dz]) => spansOver(kind, z + dz, x + dx))
        if (!drawn.length && !spans[0].some(([from]) => from < 2)) continue
        n++
        if (drawn.some((y) => !spans.some((all) => all.some(([from, to]) => y > from - 0.12 && y < to + 0.12)))) unmet++
        if (spans[0].some(([from]) => from < 2) && !around.some(([dx, dz]) => new Raycaster(new Vector3(x + dx, -1, z + dz), new Vector3(0, 1, 0), 0, 3.2).intersectObject(mesh).length)) undrawn++
      }
    // (But for a blade of a propeller, and what is thinner than a hand.)
    expect(n, kind).toBeGreaterThan(80)
    expect(unmet / n, `${kind}: drawn, and not in the way`).toBeLessThan(0.02)
    expect(undrawn / n, `${kind}: in the way, and not drawn`).toBeLessThan(0.02)
  }
})
