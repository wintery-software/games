import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { buildChunk } from '@/weat/chunk'
import type { Rules } from '@/weat/day'
import { type Kept, World } from '@/weat/game'
import { CHUNK, chunkOf, cornerOf, fromText, HEIGHT, inChunk, unpackChunk } from '@/weat/grid'
import { cellOf, heightOf } from '@/weat/kinds'
import { type Land, readLand } from '@/weat/land'
import FILE from '@/weat/land.json'
import { Sandbox } from '@/weat/sandbox'
import { deepAt, dustAt, groundReader, PIT_MOST, unpackScar } from '@/weat/scar'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
let city: Land
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
  city = readLand(gunzipSync(readFileSync(`public/weat/${FILE.file}`)))
})
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const NOON = Date.UTC(2026, 11, 21, 20)
const LEFT: Rules = { isBuildable: false, hasRobots: false }
const make = (land: Land, kept?: Kept, rules = LEFT, was?: Land['chunk']) => new World(sandbox, land, kept, seeded(), () => NOON, was, rules)
const topAt = (w: World, x: number, z: number) => w.grid.floorUnder(x, z, HEIGHT)
/** What a server that is started again finds. */
const again = (...saves: Kept[]) => structuredClone(Object.fromEntries(Object.entries(Object.assign({}, ...saves)).filter(([, v]) => v !== null))) as Kept
const cause = { what: 'bomb', by: null } as const
/** Open, level ground of the village; and a road of the city's. */
const [X, Z] = [47.5, 47.5]
const road = () => city.roads.map(([x, z]) => [x + 0.5, z + 0.5]).find(([x, z]) => {
  const w = make(city)
  const y = topAt(w, x, z)
  // (Those of the other parts are not here.)
  return y > 0 && [-4, 0, 4].every((dx) => [-4, 0, 4].every((dz) => topAt(w, x + dx, z + dz) === y))
})!

describe('what an explosion leaves is there for good', () => {
  test('a pit, kept through a restart, and shown to whoever comes', () => {
    const [x, z] = road()
    const w = make(city)
    const y = topAt(w, x, z)
    w.blast(x, y + 0.3, z, 2.7, null, cause)
    expect(topAt(w, x, z)).toBeLessThan(y)
    expect(w.isMarked).toBe(true)
    const kept = w.save()
    expect(w.isMarked).toBe(false)
    const c = chunkOf(x, z)
    expect(kept[`scar:${c}`]).toBeInstanceOf(Uint8Array)

    let next = make(city, again(kept))
    // (And through another, with nothing new.)
    next = make(city, again(kept, next.save()))
    expect(topAt(next, x, z)).toBe(topAt(w, x, z))
    const p = next.join('b', '乙')
    expect(next.hello(p).changed).toContain(c)
    next.hear('b', { t: 'look', chunks: [c] })
    const told = next.drain().each.flatMap((e) => (e.msg.t === 'land' ? e.msg.chunks : []))[0]
    const [x0, z0] = cornerOf(c)
    expect(unpackChunk(fromText(told[1]))).toEqual(w.grid.chunk(c))
    expect(deepAt(unpackScar(fromText(told[2]!)), x - x0, z - z0)).toBeGreaterThan(0.4)
    expect(dustAt(unpackScar(fromText(told[2]!)), x - x0, z - z0)).toBeGreaterThan(0.5)
  })
  test('those there are told of it as it happens', () => {
    const w = make(VILLAGE)
    w.join('a', '甲')
    w.drain()
    w.blast(X, topAt(w, X, Z) + 0.3, Z, 2.7, null, cause)
    const { news } = w.drain().all
    expect(news.some((n) => n.t === 'cells')).toBe(true)
    expect(news.some((n) => n.t === 'scars' && n.scars.some(([c]) => c === chunkOf(X, Z)))).toBe(true)
    expect(w.drain().all.news.some((n) => n.t === 'scars')).toBe(false)
  })
  test('a swollen robot that bursts leaves one too', () => {
    const w = make(VILLAGE)
    const y = topAt(w, X, Z)
    const z = w.horde.add('charger', X, y, Z)
    const p = w.join('a', '甲')
    Object.assign(p, { x: X, z: Z - 1, y, facing: 0, isSafe: true, isTireless: true })
    for (let i = 0; i < 400 && w.horde.all.has(z.id); i++) w.tick(0.1), w.hear('a', { t: 'swing', facing: Math.atan2(z.x - p.x, z.z - p.z) })
    expect(w.horde.all.has(z.id)).toBe(false)
    expect(Object.keys(w.save()).some((k) => k.startsWith('scar:'))).toBe(true)
  })
  test('what stood there is gone for good', () => {
    const w = make(VILLAGE)
    const y = topAt(w, X, Z)
    w.grid.set(48, y, 48, cellOf('tree'))
    w.blast(X, y + 0.3, Z, 2.7, null, cause)
    expect(w.grid.get(48, y, 48)).toBe(0)
  })
  test('however many there are, it is no deeper than so, and it is walked and driven through', () => {
    const w = make(VILLAGE)
    const y = topAt(w, X, Z)
    const rnd = seeded(8)
    for (let i = 0; i < 120; i++) w.blast(X + rnd() * 5 - 2.5, topAt(w, X, Z) + 0.3, Z + rnd() * 5 - 2.5, 2 + rnd() * 3, null, cause)
    // (Only from ground to ground: a house may stand beside it.)
    const made = groundReader({ chunk: w.land.chunk, fineOf: w.land.fineOf, scarOf: () => null, get: (x, h, z) => w.land.chunk(chunkOf(x, z))[inChunk(x, h, z)] })
    const isLevel = (x: number, z: number) => made.at(x, z)?.length === y
    let low = y
    let n = 0
    for (let x = 40; x < 56; x++) for (let z = 40; z < 56; z++) {
      if (!isLevel(x, z)) continue
      const here = w.grid.floorUnder(x + 0.5, z + 0.5, y)
      low = Math.min(low, here)
      for (const [i, k] of [[x + 1, z], [x, z + 1]]) if (isLevel(i, k)) n++, expect(Math.abs(here - w.grid.floorUnder(i + 0.5, k + 0.5, y))).toBeLessThanOrEqual(0.5)
    }
    expect(n).toBeGreaterThan(100)
    expect(low).toBeGreaterThanOrEqual(y - PIT_MOST - 0.25)
  })
  test('another make of the land has its pits where they were', () => {
    const [x, z] = road()
    const w = make(city)
    const y = topAt(w, x, z)
    w.blast(x, y + 0.3, z, 2.7, null, cause)
    const kept = w.save()
    const other: Land = { ...city, id: 'other.bin' }
    for (const was of [city.chunk, undefined]) expect(topAt(make(other, again(kept), LEFT, was), x, z)).toBe(topAt(w, x, z))
  })
})

describe('players still change nothing', () => {
  test('what they built and broke is gone once; what happens after stays', () => {
    const built = make(VILLAGE, undefined, { isBuildable: true, hasRobots: false })
    const y = topAt(built, 30.5, 48.5)
    built.setCell(30, y, 48, cellOf('brick'))
    const w = make(VILLAGE, again(built.save()))
    expect(w.grid.get(30, y, 48)).toBe(0)
    const before = topAt(w, X, Z)
    w.blast(X, before + 0.3, Z, 2.7, null, cause)
    const next = make(VILLAGE, again(w.save()))
    expect(topAt(next, X, Z)).toBeLessThan(before)
    expect(next.grid.get(30, y, 48)).toBe(0)
    const p = next.join('a', '甲')
    Object.assign(p, { x: 30.5, z: 47.5, y: topAt(next, 30.5, 47.5) })
    const top = topAt(next, 30.5, 48.5)
    for (let i = 0; i < 9; i++) next.tick(0.2), next.hear('a', { t: 'dig', x: 30, y: top - 1, z: 48 })
    next.hear('a', { t: 'put', x: 30, y: top, z: 48, cell: cellOf('brick') })
    expect(topAt(next, 30.5, 48.5)).toBe(top)
  })
})

describe('how it is drawn', () => {
  const draw = (w: World, c: number, scars = true) => {
    const kept = w.save()
    const scarOf = (q: number) => (scars && kept[`scar:${q}`] ? unpackScar(kept[`scar:${q}`] as Uint8Array) : null)
    return buildChunk(w.grid, c, city.linesOf(c), city.fineOf(c), { all: city.tones, trims: city.trims }, { chunk: city.chunk, fineOf: city.fineOf, scarOf })
  }
  test('no wall is left hanging: against a building the ground keeps its height', () => {
    const w = make(city)
    // A wall with open ground before it.
    let at: number[] | undefined
    for (let x = 500; x < 620 && !at; x++) for (let z = 500; z < 620 && !at; z++) {
      const y = topAt(w, x + 0.5, z + 0.5)
      if (topAt(w, x + 1.5, z + 0.5) > y + 4 && [1, 2, 3].every((d) => topAt(w, x + 0.5 - d, z + 0.5) === y)) at = [x, y, z]
    }
    const [x, y, z] = at!
    w.blast(x - 0.5, y + 0.3, z + 0.5, 1, null, cause)
    const wall = city.chunk(chunkOf(x + 1, z))
    for (let h = 0; h < y; h++) expect(w.grid.get(x + 1, h, z)).toBe(wall[inChunk(x + 1, h, z)])
    const s = unpackScar(w.save()[`scar:${chunkOf(x, z)}`] as Uint8Array)
    const [x0, z0] = cornerOf(chunkOf(x, z))
    if ((x + 1) % CHUNK) expect(deepAt(s, x + 1 - x0, z + 0.5 - z0)).toBe(0)
  })
  test('the ground of a pit is drawn as low as it lies, with no gap to what is round it', () => {
    const [x, z] = road()
    const w = make(city)
    const y = topAt(w, x, z)
    w.blast(x, y + 0.3, z, 2.7, null, cause)
    const c = chunkOf(x, z)
    const at = draw(w, c).land.getAttribute('position')
    let low = Infinity
    for (let i = 0; i < at.count; i++) if (Math.hypot(at.getX(i) - x, at.getZ(i) - z) < 1) low = Math.min(low, at.getY(i))
    expect(low).toBeGreaterThan(y - 1.3)
    expect(low).toBeLessThan(y - 0.4)
    expect(heightOf(w.grid.get(Math.floor(x), Math.ceil(topAt(w, x, z)) - 1, Math.floor(z)))).toBeGreaterThan(0)
  })
})
