// The trunks of the wrecks in the streets (trunks.ts): one walks up to them and searches them, on the land itself.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, expect, test } from 'vitest'

import { BODIES, type ParkedCar } from '@/weat/cars'
import { World } from '@/weat/game'
import { HEIGHT } from '@/weat/grid'
import { LAND_URL, readLand } from '@/weat/land'
import { boxOf } from '@/weat/loot'
import { Sandbox } from '@/weat/sandbox'
import type { SearchShown } from '@/weat/siteActs'
import { trunkNear, trunksPlace } from '@/weat/trunks'
import { isBlockedAt } from '@/weat/walk'

const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))))
const NOON = Date.UTC(2026, 11, 21, 20)
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const make = (kept?: Record<string, unknown>) => new World(sandbox, land, kept, undefined, () => NOON, undefined, { isBuildable: false, hasZombies: false, hasCars: false })
/** The wrecks about ORLO, and a place to stand behind each, if there is one. */
const standAt = (w: World, car: ParkedCar) => {
  for (const [back, over] of [[0.6, 0], [0.5, 0.5], [0.5, -0.5], [-0.4, 1.35], [-0.4, -1.35]]) {
    const far = car.size.l / 2 + back
    const [x, z] = [car.x - car.sin * far + car.cos * over, car.z - car.cos * far - car.sin * over]
    const y = w.grid.floorUnder(x, z, car.y + 1)
    if (Math.abs(y - car.y) < 0.6 && !isBlockedAt(w.grid, [], x, y, z)) return { x, y, z }
  }
  return null
}
const carsAbout = (w: World) => w.grid.carsNear(500, 440, 660, 580)

test('only wrecks that are not burnt out have one, and one gets to nearly all of them', () => {
  const w = make()
  const cars = carsAbout(w)
  let [there, reached] = [0, 0]
  for (const car of cars) {
    const at = trunkNear(w.grid, { x: car.x - car.sin * (car.size.l / 2), y: car.y, z: car.z - car.cos * (car.size.l / 2) }, `trunk ${Math.floor(car.x)} ${Math.floor(car.y)} ${Math.floor(car.z)}`)
    if (!at) continue
    expect(at.car.look).toBeGreaterThanOrEqual(BODIES)
    there++
    const stood = standAt(w, car)
    if (stood && trunkNear(w.grid, stood, at.trunk.id)) reached++
  }
  expect(there).toBeGreaterThan(15)
  expect(there).toBeLessThan(cars.length * 0.85)
  expect(reached / there).toBeGreaterThan(0.85)
})

test('one is searched where one stands, once for everyone, and kept', () => {
  const w = make()
  const p = w.join('a', 'a')
  const [at, trunk] = carsAbout(w).flatMap((car) => { const at = standAt(w, car); const near = at && trunkNear(w.grid, at); return near ? [[at, near.trunk] as const] : [] })[0]
  const shown = () => w.drain().each.filter(({ msg }) => msg.t === 'shows')
  const ask = (more = {}) => w.hear('a', { t: 'act', fixture: trunk.id, ask: more })
  Object.assign(p, { x: at.x + 12, z: at.z, y: w.grid.floorUnder(at.x + 12, at.z, HEIGHT), sparedUntil: Infinity })
  w.drain()
  ask()
  expect(shown()).toHaveLength(0)
  Object.assign(p, at)
  ask()
  expect(JSON.stringify(shown())).toContain('"begun"')
  for (let i = 0; i < boxOf('trunk').s * 10 + 1; i++) w.tick(0.1)
  w.drain()
  ask({ isDone: true })
  expect(JSON.stringify(shown())).toContain('"found"' satisfies `"${SearchShown['is']}"`)
  const kept = w.save()
  expect(Object.keys((kept[`room:${trunksPlace(trunk)}`] ?? {}) as object)).toEqual([trunk.id])
})
