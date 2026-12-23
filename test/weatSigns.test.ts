// The signs drawn over shops' ways in (signs.ts): each over a door of its shop, on the wall the land has there.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { doorsOf } from '@/weat/doors'
import { chunkOf, cornerOf } from '@/weat/grid'
import { LAND_URL, readLand } from '@/weat/land'
import { Builder } from '@/weat/model'
import { PLACES } from '@/weat/rooms/all'
import { survivorsLand } from '@/weat/shut'
import { drawSign, GLYPHS, SHUT_SIGNS, SIGNS, widthOf } from '@/weat/signs'

const land = survivorsLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`)))))
const doors = doorsOf(land, PLACES)

test.each(Object.entries(SIGNS))('%s: its sign is over its door, on its wall, with its name on it', (id, sign) => {
  const door = doors.find((d) => d.place === id)!
  const [[ax, az], [bx, bz]] = sign.wall
  const long = Math.hypot(bx - ax, bz - az)
  const [ux, uz] = [(bx - ax) / long, (bz - az) / long]
  const [along, off] = [(door.x - ax) * ux + (door.z - az) * uz, (door.z - az) * ux - (door.x - ax) * uz]
  expect(Math.abs(off)).toBeLessThan(0.15)
  expect(Math.abs(along - sign.along)).toBeLessThan(0.5)
  expect(-uz * door.nx + ux * door.nz).toBeGreaterThan(0.9)

  // The way in as the land draws it lies in that wall.
  const [x0, z0] = cornerOf(chunkOf(door.x, door.z))
  const way = land.fineOf(chunkOf(door.x, door.z))!.pieces.find((p) => p.kind === 'door' && Math.hypot(x0 + (p.ax + p.bx) / 2 - door.x, z0 + (p.az + p.bz) / 2 - door.z) < 1)!
  for (const [x, z] of [[way.ax, way.az], [way.bx, way.bz]]) expect(Math.abs((z0 + z - az) * ux - (x0 + x - ax) * uz)).toBeLessThan(0.1)

  const name = PLACES.find((p) => p.id === id)!.name
  const text = sign.lines.map((l) => l.text).filter((t) => t !== '⌖').join(' ')
  expect(text.toLowerCase()).toBe(name.toLowerCase())
  for (const c of text) expect(c === ' ' || c in GLYPHS, c).toBe(true)
  expect(sign.lines.reduce((sum, l) => sum + widthOf(l) + 0.42, 0)).toBeLessThan(sign.w)

  const model = new Builder(1)
  drawSign(model, sign, 10)
  const [at, color] = [model.geometry().getAttribute('position'), model.geometry().getAttribute('color')]
  for (let i = 0; i < at.count; i++) {
    if (color.getW(i) === 1) continue
    expect(at.getY(i)).toBeGreaterThan(10 + sign.y)
    expect(at.getY(i)).toBeLessThan(10 + sign.y + sign.h)
  }
})

test.each(Object.entries(SHUT_SIGNS))('%s is shut: no way in, what is written on it is legible and unlit', (id, signs) => {
  expect(PLACES.find((p) => p.id === id)!.isShut).toBe(true)
  expect(doors.filter((d) => d.place === id)).toEqual([])
  for (const sign of signs) {
    for (const l of sign.lines) for (const c of l.text) expect(c === ' ' || c in GLYPHS, c).toBe(true)
    const wide = sign.lines.map((l) => widthOf(l) + 0.2)
    expect(sign.isStacked ? Math.max(...wide) : wide.reduce((a, b) => a + b)).toBeLessThan(sign.w)
    const model = new Builder(1)
    drawSign(model, sign, 10)
    const color = model.geometry().getAttribute('color')
    for (let i = 0; i < color.count; i++) expect(color.getW(i)).toBe(1)
  }
})
