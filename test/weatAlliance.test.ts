// The alliance's combat centre (allianceBase.ts, allianceGuards.ts): one gets in and round in it on foot and by car, and
// so do robots; and what holds within its fences.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, expect, test } from 'vitest'

import { CAMP, COMMAND_DOOR, GATES, isInBase, PARK } from '@/weat/allianceBase'
import { BASE_STANDS } from '@/weat/allianceBaseModel'
import { POSTS } from '@/weat/allianceGuards'
import { World, type Here } from '@/weat/game'
import { newStack } from '@/weat/gear'
import { Grid, HEIGHT } from '@/weat/grid'
import { Builder } from '@/weat/model'
import { Sandbox } from '@/weat/sandbox'
import { newScar, packScar, SIDE_N, withPits } from '@/weat/scar'
import { chunkOf } from '@/weat/grid'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { isBlockedAt, walk } from '@/weat/walk'
import { wholeLand } from './weatWholeLand'

const made = await wholeLand()
const land = survivorsLand(made)
const grid = new Grid((c) => withPits(land, c), solidsOf(land))
const NOON = Date.UTC(2026, 11, 21, 20)
const DT = 0.1
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
}, 120_000)

const newWorld = (kept?: ConstructorParameters<typeof World>[2]) => new World(sandbox, made, kept, Math.random, () => NOON)
const floorAt = (x: number, z: number) => grid.floorUnder(x, z, 17)
/** A player there, at once in the world, whom nothing spares. */
function stand(world: World, id: string, x: number, z: number): Here {
  const p = world.join(id, id)
  Object.assign(p, { x, z, y: floorAt(x, z), gender: 'female', isNew: false, isComing: false, sparedUntil: 0 })
  p.fallFrom = p.y
  return p
}
const run = (world: World, s: number, each?: () => void) => {
  for (let t = 0; t < s; t += DT) world.tick(DT), each?.()
}
/** On foot from place to place in straight lines; whether they get there. */
function gets(way: readonly (readonly [number, number])[]) {
  const [[x, z], ...rest] = way
  const w = { x, y: floorAt(x, z), z, vy: 0, isGrounded: true, on: null }
  for (const [tx, tz] of rest) {
    for (let t = 0; t < 60 && Math.hypot(tx - w.x, tz - w.z) > 0.4; t += 0.05) {
      const far = Math.hypot(tx - w.x, tz - w.z)
      walk(w, (tx - w.x) / far, (tz - w.z) / far, false, true, 0.05, grid, [], { gravity: 1, speed: 1 })
    }
    if (Math.hypot(tx - w.x, tz - w.z) > 0.4) return [w.x, w.z]
  }
  return true
}

test('one walks in by each gate, and to the command tent', () => {
  for (const { of: [x0, z0, , z1], side, at } of GATES) {
    const [from, to] = side === 'west' ? [[x0 - 4, at], [x0 + 4, at]] as const : side === 'north' ? [[at, z0 - 4], [at, z0 + 4]] as const : [[at, z1 + 4], [at, z1 - 4]] as const
    expect(gets([from, to]), `${side} ${at}`).toBe(true)
  }
  expect(gets([[503, 592], [503, 632], [COMMAND_DOOR.x, COMMAND_DOOR.z]])).toBe(true)
  // (From where all begin.)
  expect(gets([[made.birthplace.x, made.birthplace.z], [514, 534], [514, 521]])).toBe(true)
})

test('a car has room through the gates', () => {
  for (const { of: [x0, z0, , z1], side, at } of GATES)
    for (let off = -4; off <= 4; off += 0.5)
      for (let across = -1.4; across <= 1.4; across += 0.35) {
        const [x, z] = side === 'west' ? [x0 + off, at + across] : [at + across, (side === 'north' ? z0 : z1) + off]
        expect(isBlockedAt(grid, [], x, floorAt(x, z) + 0.05, z), `${side} ${at}: ${x} ${z}`).toBe(false)
      }
})

test('there is no way in but by the gates', () => {
  for (const [x0, z0, x1, z1] of [PARK, CAMP]) {
    const isGate = (x: number, z: number) => GATES.some((g) => g.of[0] === x0 && g.of[1] === z0 && (g.side === 'west' ? x === x0 && Math.abs(z - g.at) < g.w / 2 + 0.3 : z === (g.side === 'north' ? z0 : z1) && Math.abs(x - g.at) < g.w / 2 + 0.3))
    const edge = (x: number, z: number) => isGate(x, z) || expect(isBlockedAt(grid, [], x, floorAt(x + 0.01, z) > 16 ? 14 : grid.floorUnder(x, z, 15.2), z), `${x} ${z}`).toBe(true)
    for (let x = x0; x <= x1; x += 0.25) edge(x, z0), edge(x, z1)
    for (let z = z0; z <= z1; z += 0.25) edge(x0, z), edge(x1, z)
  }
})

test('each thing keeps to its budget', () => {
  const inAll: Record<string, number> = {}
  for (const [kind, look] of Object.entries(BASE_STANDS)) {
    const b = new Builder(1)
    look.draw(b)
    inAll[kind] = b.geometry().index!.count / 3
    expect(inAll[kind], kind).toBeLessThan(1200)
  }
})

test('the guards are at their posts while someone is near, and gone after', () => {
  const world = newWorld()
  const p = stand(world, 'a', 512, 545)
  run(world, 1)
  expect(world.guards.all.size).toBe(POSTS.length)
  for (const { p: guard, post } of world.guards.all.values()) {
    expect(isInBase(guard.x, guard.z)).toBe(true)
    expect(isBlockedAt(grid, [], guard.x, guard.y + 0.02, guard.z), guard.id).toBe(false)
    if ('at' in post) expect(guard.y > 17, guard.id).toBe(!!post.isUp)
  }
  Object.assign(p, { x: 312, z: 700, y: 20 })
  run(world, 0.3)
  expect(world.guards.all.size).toBe(0)
}, 60_000)

test('those on a round get all the way round', () => {
  for (const post of POSTS) if ('round' in post) expect(gets([...post.round, post.round[0]]), JSON.stringify(post.round[0])).toBe(true)
}, 60_000)

test('guards fire at a robot that comes near, and it brings no one anything', () => {
  const world = newWorld()
  const p = stand(world, 'a', 503, 606)
  run(world, 0.5)
  const z = world.horde.add('patrol' as never, 503, floorAt(503, 593), 593)
  const [drops, xp] = [world.drops.size, p.xp]
  run(world, 20)
  expect(world.horde.all.has(z.id)).toBe(false)
  expect([world.drops.size, p.xp]).toEqual([drops, xp])
}, 60_000)

test('robots let whoever is within the fences be, until they fire', () => {
  const world = newWorld()
  const p = stand(world, 'a', 514, 530)
  run(world, 0.2)
  world.guards.tick = () => {}
  world.horde.add('patrol' as never, 514, floorAt(514, 527), 527)
  const health = p.health
  run(world, 6)
  expect(p.health).toBe(health)
  p.swungAt = world.time
  run(world, 5, () => (p.swungAt = world.time))
  expect(p.health).toBeLessThan(health)
}, 60_000)

test('players do one another no harm there, nor over its fences', () => {
  const world = newWorld()
  const [a, b] = [stand(world, 'a', 514, 535), stand(world, 'b', 514, 537)]
  run(world, 0.2)
  const fire = () => {
    a.pack[0] = { ...newStack('ar15', NOON), loaded: 30 }
    a.hand = 0
    a.swungAt = -99
    world.hear('a', { t: 'shoot', facing: Math.atan2(b.x - a.x, b.z - a.z) } as never)
  }
  const { health } = b
  fire()
  expect(b.health).toBe(health)
  // (Out on the street, both of them.)
  Object.assign(a, { x: 514, z: 516, y: floorAt(514, 516) })
  fire()
  expect(b.health).toBe(health)
  Object.assign(b, { x: 510, z: 516, y: floorAt(510, 516), sparedUntil: 0 })
  fire()
  expect(b.health).toBeLessThan(health)
}, 60_000)

test('an explosion leaves nothing there, and no pit from before is left', () => {
  const world = newWorld()
  const p = stand(world, 'a', 520, 640)
  run(world, 0.2)
  const { health } = p
  world.blast(521, floorAt(521, 640), 640, 3, null, { what: 'carBlast', by: null })
  expect(p.health).toBe(health)
  expect(Object.keys(world.save()).some((k) => k.startsWith('scar:'))).toBe(false)
  // One kept from an earlier make of the land.
  const c = chunkOf(520, 640)
  const scar = newScar()
  scar.deep.fill(40)
  const after = newWorld({ meta: { time: 1, ids: 1, land: 'earlier', isLeft: true }, [`scar:${c}`]: packScar(scar) })
  expect(after.grid.floorUnder(520, 645, HEIGHT)).toBe(floorAt(520, 645))
  expect(SIDE_N).toBeGreaterThan(0)
}, 60_000)
