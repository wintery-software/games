// The signs drawn over shops' ways in (signs.ts): each over a door of its shop, on the wall the land has there.


import { Color } from 'three'
import { afterEach, expect, test } from 'vitest'

import { doorsOf } from '@/weat/doors'
import { chunkOf, cornerOf, squaresIn } from '@/weat/grid'
import { Builder } from '@/weat/model'
import { PLACES } from '@/weat/rooms/all'
import { survivorsLand } from '@/weat/shut'
import { isNamed, setShopNames } from '@/weat/shopNames'
import { shopOf } from '@/weat/shops'
import { drawSign, GLYPHS, linesOf, SHUT_SIGNS, SIGNS, squaresOf, unlettered, WALL_SIGNS, widthOf } from '@/weat/signs'
import { wholeLand } from './weatWholeLand'

const made = await wholeLand()
const land = survivorsLand(made)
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

  const name = PLACES.find((p) => p.id === id)!.name!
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

test('the real names on the land\'s walls are off, and the game\'s are within the walls they were on', () => {
  const bare = unlettered(made)
  const slopesOf = (of: typeof made, x: number, z: number) => of.fineOf(chunkOf(x, z))?.slopes.length ?? 0
  // (The store's front, its corner, its side, the pumps' roof, the flats' way in and their corner.)
  for (const [x, z] of [[104, 594.7], [155, 594], [152.5, 676], [190, 655], [541.5, 502.7], [573, 400.9]]) expect(slopesOf(bare, x, z), `${x} ${z}`).toBeLessThan(slopesOf(made, x, z))
  expect(slopesOf(bare, 165, 638)).toBe(slopesOf(made, 165, 638))
  for (const sign of WALL_SIGNS) {
    const [[ax, az], [bx, bz]] = sign.wall
    const long = Math.hypot(bx - ax, bz - az)
    expect(sign.along - sign.w / 2).toBeGreaterThan(-0.6)
    expect(sign.along + sign.w / 2).toBeLessThan(long + 0.6)
    for (const l of sign.lines) for (const c of l.text) expect(c === ' ' || c in GLYPHS, c).toBe(true)
    const model = new Builder(1)
    drawSign(model, sign, sign.foot)
    const at = model.geometry().getAttribute('position')
    // Along the wall, before it, and no longer than there is room for.
    for (let i = 0; i < at.count; i++) {
      const [dx, dz] = [at.getX(i) - ax, at.getZ(i) - az]
      expect(Math.abs((dx * (bx - ax) + dz * (bz - az)) / long - sign.along)).toBeLessThan(sign.w / 2 + 0.2)
      expect((dz * (bx - ax) - dx * (bz - az)) / long).toBeCloseTo(sign.out!, 3)
    }
  }
})

test('nothing of the real letters is left on the store, the pumps\' roof and the flats', () => {
  const bare = unlettered(made)
  // (Of these colours there are only letters there.)
  const tones = new Set(made.tones.flatMap(({ color }, i) => (['#2563a6', '#dba63f', '#7d5a24'].includes(`#${new Color().fromArray(color).getHexString()}`) ? [i] : [])))
  const left = (of: typeof made) => [[20, 580, 210, 700], [500, 390, 590, 510]].flatMap(([ax, az, bx, bz]) => [...squaresIn(ax, az, bx, bz)]).reduce((sum, c) => sum + (of.fineOf(c)?.slopes.filter((s) => tones.has(s.tone)).length ?? 0), 0)
  expect(left(made)).toBeGreaterThan(300)
  expect(left(bare)).toBe(0)
})

afterEach(() => setShopNames({}))
test('a shop given another name has it on every sign of its own, no longer than there is room for', () => {
  const signs = [...Object.values(SIGNS), ...Object.values(SHUT_SIGNS).flat(), ...WALL_SIGNS].filter((s) => s.of)
  expect(new Set(signs.map((s) => s.of))).toEqual(new Set(['reeds', 'aid', 'costco-gas', 'costco', 'orlo', 'bank']))
  const before = signs.map(linesOf)
  const name = 'The Longest Name That There Could Ever Be'.slice(0, 40)
  setShopNames(Object.fromEntries(signs.map((s) => [s.of!, { zh: name, other: null }])))
  for (const [i, sign] of signs.entries()) {
    expect(shopOf(sign.of) || isNamed(sign.of)).toBeTruthy()
    const text = linesOf(sign).map((l) => l.text).join(' ').toLowerCase()
    expect(text.replace('⌖ ', '')).toContain((sign.of === 'orlo' ? name.split(' ')[0] : name).toLowerCase())
    const model = new Builder(1)
    drawSign(model, { ...sign, wall: [[0, 0], [100, 0]], along: 50 }, 0)
    const at = model.geometry().getAttribute('position')
    for (let k = 0; k < at.count; k++) expect(Math.abs(at.getX(k) - 50)).toBeLessThan(sign.w / 2 + 0.2)
    setShopNames({})
    expect(linesOf(sign)).toEqual(before[i])
    setShopNames(Object.fromEntries(signs.map((s) => [s.of!, { zh: name, other: null }])))
  }
})
test('a letter in squares is as few boxes, and all of them', () => {
  const rows = ['.##.', '.##.', '####', '#..#'].map((r) => [...r].map((c) => c === '#'))
  const boxes = squaresOf(rows)
  expect(boxes).toEqual([[1, 0, 2, 2], [0, 2, 4, 1], [0, 3, 1, 1], [3, 3, 1, 1]])
})
