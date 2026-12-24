import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { HEALTH_MAX } from '@/weat/day'
import { doorAt, outOf, type Door } from '@/weat/doors'
import { newStack, type Pack } from '@/weat/gear'
import { type Kept, World } from '@/weat/game'
import { chunkOf, Grid, SQUARES, HEIGHT, ROOMS_X } from '@/weat/grid'
import type { FromWorld } from '@/weat/net'
import { doingsOf, offeredOf } from '@/weat/doings'
import { MUZZLE_H, wayOfShot } from '@/weat/shot'
import { sightIn } from '@/weat/sight'
import { cellsFarIn, entryOf, exitOf, facingTo, fixtureNear, FLOOR_Y, isFreeIn, isInReach, isInUse, isLeaving, originOf, partsOf, ROOM_MAX, roomChunk, wayToThing, type RoomPlan } from '@/weat/rooms'
import { PLACES, planOf, ROOMS } from '@/weat/rooms/all'
import { SHOP_ROOMS } from '@/weat/rooms/shops'
import { SHOP_LOOKS } from '@/weat/rooms/shopsModel'
import { SITE_LOOKS } from '@/weat/rooms/siteModel'
import { SITE_ROOMS } from '@/weat/rooms/sites'
import { Sandbox } from '@/weat/sandbox'
import { through, VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const [X, Z] = [47.5, 47.5]
const HOME = PLACES.find((p) => planOf(p.id).isPrivate)!.id
/** A world with one door, on the village's square, out to the south. */
function make(kept?: Kept, place = HOME) {
  const w = new World(sandbox, VILLAGE, kept, seeded(), () => 0, undefined, { isBuildable: false, hasRobots: true })
  const door: Door = { place, x: X, z: Z - 2, y: -1, nx: 0, nz: 1, w: 2, kind: 'pull' }
  w.indoors.doors = [door]
  return w
}
const put = (w: World, id: string, z = Z - 2) => Object.assign(w.join(id, id), { x: X, z, y: w.grid.floorUnder(X, z, HEIGHT) })
const told = (w: World) => (w.tick(0.1), w.drain().each.map((e) => e.msg))
const inRoom = (all: FromWorld[]) => all.filter((m) => m.t === 'room')

describe('all put in at once', () => {
  test('is off with nothing of its kind in the pack', () => {
    const offs = (does: string, pack: Pack) => doingsOf(ROOMS.home.fixtures.find((f) => f.does === does)!, ROOMS.home, { pack, coins: 0, isLoaded: false }).map((d) => !!d.isOff)
    for (const does of ['fridge', 'cupboard']) {
      expect(offs(does, [null, newStack('knife', 0)])).toEqual([false, true])
      expect(offs(does, [null, newStack('eggs', 0)])).toEqual([false, false])
    }
    expect(offs('dress', [newStack('eggs', 0)])).toEqual([false, true])
  })
})

describe("what a thing's name offers beside it", () => {
  const names = (...of: Parameters<typeof doingsOf>) => offeredOf(doingsOf(...of)).map((d) => d.name)
  test('is what can be done with it now', () => {
    expect(names({ does: 'search' })).toEqual(['weat.do.search'])
    expect(names({ does: 'fridge' }, ROOMS.home, { pack: [], coins: 0, isLoaded: false })).toEqual(['weat.do.open'])
  })
  test('is no search of a box found empty, and no way into a shop that is shut', () => {
    expect(names({ does: 'search' }, undefined, undefined, true)).toEqual(['weat.do.emptied'])
    for (const does of ['search', 'enter']) expect(offeredOf(doingsOf({ does }, undefined, undefined, true)).every((d) => d.isOff)).toBe(true)
  })
})

describe('every room', () => {
  // The cells one can walk to from the door.
  const reached = (plan: RoomPlan) => {
    const { x, z } = entryOf(plan, 0)
    const o = originOf(0)
    const next = [[Math.floor(x - o.x), Math.floor(z - o.z)]]
    const seen = new Set<string>()
    for (const [cx, cz] of next) {
      if (seen.has(`${cx},${cz}`) || !isFreeIn(plan, cx, cz)) continue
      seen.add(`${cx},${cz}`)
      next.push([cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1])
    }
    return seen
  }
  test.each(Object.entries(ROOMS))('%s is laid out so that all there is something to do with is come up to', (_, plan) => {
    expect(Math.max(plan.w, plan.d)).toBeLessThanOrEqual(ROOM_MAX)
    const cells = reached(plan)
    expect(cells.size).toBeGreaterThan(0)
    expect(new Set(plan.fixtures.map((f) => f.id)).size).toBe(plan.fixtures.length)
    for (const f of plan.fixtures) {
      expect(f.x >= 0 && f.z >= 0 && f.x + f.w <= plan.w && f.z + f.d <= plan.d).toBe(true)
      // (And is the nearest there.)
      if (f.does) expect([...cells].some((c) => { const [x, z] = c.split(',').map(Number); const o = originOf(0); return fixtureNear(plan, 0, { x: o.x + x + 0.5, z: o.z + z + 0.5 })?.id === f.id })).toBe(true)
    }
  })
  test.each(Object.entries(ROOMS))('in %s there is a way from the door to all there is something to do with, through nothing that stands there', (_, plan) => {
    const slot = 2
    const o = originOf(slot)
    const door = entryOf(plan, slot)
    for (const f of plan.fixtures.filter((f) => f.does)) {
      expect(doingsOf(f, plan).length).toBeGreaterThan(0)
      const way = wayToThing(plan, slot, door, f)!
      const end = way.at(-1)!
      expect(fixtureNear(plan, slot, { ...end, facing: facingTo(f, slot, end) })?.id).toBe(f.id)
      let at: { x: number; z: number } = door
      for (const to of way) {
        for (let k = 0; k <= 1; k += 0.05) expect(isFreeIn(plan, Math.floor(at.x + (to.x - at.x) * k - o.x), Math.floor(at.z + (to.z - at.z) * k - o.z))).toBe(true)
        at = to
      }
    }
  })
  test('at home, what one stands before is what is at hand, whatever is beside one', () => {
    const o = originOf(0)
    const before = { north: [0.5, 0, 0, -0.5], south: [0.5, 1, 0, 0.5], west: [0, 0.5, -0.5, 0], east: [1, 0.5, 0.5, 0] }
    for (const f of ROOMS.home.fixtures.filter((f) => f.does)) {
      const [kx, kz, dx, dz] = before[f.faces]
      expect(fixtureNear(ROOMS.home, 0, { x: o.x + f.x + f.w * kx + dx, z: o.z + f.z + f.d * kz + dz })?.id).toBe(f.id)
    }
  })
  test.each(Object.entries(ROOMS))('in %s all there is something to do with is at hand from every side of it one can stand at, faced', (_, plan) => {
    const o = originOf(0)
    const cells = reached(plan)
    for (const f of plan.fixtures.filter((f) => f.does)) {
      let from = 0
      const at = (x: number, z: number) => {
        // (With room for who stands there.)
        if ([-0.29, 0.29].some((dx) => [-0.29, 0.29].some((dz) => !cells.has(`${Math.floor(x + dx)},${Math.floor(z + dz)}`)))) return
        const p = { x: o.x + x, z: o.z + z }
        if (!isInReach(plan, 0, p, f)) return expect((plan.thinWalls ?? []).length, `${f.id} from ${x}, ${z}`).toBeGreaterThan(0)
        from++
        expect(fixtureNear(plan, 0, { ...p, facing: facingTo(f, 0, p) })?.id, `${f.id} from ${x}, ${z}`).toBe(f.id)
      }
      for (const off of [0.32, 0.6, 0.9]) {
        for (const p of partsOf(f)) {
          for (let x = p.x + 0.1; x < p.x + p.w; x += 0.2) at(x, p.z - off), at(x, p.z + p.d + off)
          for (let z = p.z + 0.1; z < p.z + p.d; z += 0.2) at(p.x - off, z), at(p.x + p.w + off, z)
        }
      }
      expect(from, f.id).toBeGreaterThan(0)
    }
  })
  test('at the side of the bed, before the wardrobe, it is the one they face', () => {
    const o = originOf(0)
    const p = { x: o.x + 6.65, z: o.z + 1.4 }
    expect(fixtureNear(ROOMS.home, 0, { ...p, facing: Math.PI / 2 })?.id).toBe('bed')
    expect(fixtureNear(ROOMS.home, 0, { ...p, facing: Math.PI / 4 })?.id).toBe('bed')
    expect(fixtureNear(ROOMS.home, 0, { ...p, facing: Math.PI })?.id).toBe('wardrobe')
  })
  test('nothing is reached through a wall inside', () => {
    const o = originOf(0)
    const thing = (id: string) => ROOMS.home.fixtures.find((f) => f.id === id)!
    const isAt = (id: string, x: number, z: number) => isInReach(ROOMS.home, 0, { x: o.x + x, z: o.z + z }, thing(id))
    expect(isAt('basin', 7.5, 7.4)).toBe(true)
    expect(isAt('basin', 7.5, 5.5)).toBe(false)
    expect(isAt('wardrobe', 6.5, 1.4)).toBe(true)
    expect(isAt('wardrobe', 4.8, 0.5)).toBe(false)
    expect(isAt('bookcase', 6.4, 1.5)).toBe(false)
  })
  test('no two kinds of room go by one name', () => {
    const names = ['home', ...Object.keys(SHOP_ROOMS), ...Object.keys(SITE_ROOMS)]
    expect(new Set(names).size).toBe(names.length)
    const looks = ['home', ...Object.keys(SHOP_LOOKS), ...Object.keys(SITE_LOOKS)]
    expect(new Set(looks).size).toBe(looks.length)
    for (const { look } of Object.values(ROOMS)) expect(looks).toContain(look)
  })
  test('has a building, known by one name', () => {
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length)
    // (Of a store that is shut there is no room, and no way in.)
    for (const p of PLACES) expect(!!planOf(p.id), p.id).toBe(!p.isShut)
  })
})

describe('the cage of who keeps the petrol station', () => {
  const plan = SHOP_ROOMS.station
  const cage = plan.fixtures.find((f) => f.kind === 'cage')!
  const till = plan.fixtures.find((f) => f.giver)!
  const o = originOf(0)
  const isIn = (x: number, z: number) => x > cage.x && x < cage.x + cage.w && z > cage.z && z < cage.z + cage.d
  const outside = [...Array(plan.w).keys()].flatMap((x) => [...Array(plan.d).keys()].map((z) => [x, z] as const)).filter(([x, z]) => isFreeIn(plan, x, z))
  test('is solid all over, with the till in it', () => {
    for (let x = cage.x; x < cage.x + cage.w; x++) for (let z = cage.z; z < cage.z + cage.d; z++) expect(isFreeIn(plan, x, z), `${x}, ${z}`).toBe(false)
    expect(isIn(till.x + till.w / 2, till.z + till.d / 2)).toBe(true)
  })
  test('no shot comes into it, from wherever and however it is fired', () => {
    const grid = new Grid((c) => roomChunk(plan, 0, c))
    const sight = sightIn(grid, plan, 0)
    // Who serves, as if they could be struck.
    const clerk = { at: { x: o.x + till.x + till.w / 2, y: FLOOR_Y, z: o.z + till.z + 0.2 }, h: 1.7 }
    for (const [x, z] of outside) for (let i = 0; i < 48; i++) for (const rise of [-0.3, 0, 0.3]) {
      const { struck, end } = wayOfShot(sight, { x: o.x + x + 0.5, y: FLOOR_Y, z: o.z + z + 0.5 }, (i * Math.PI) / 24, rise, { range: 60, through: 3 }, [clerk], () => null)
      expect(struck, `${x}, ${z}, ${i}`).toEqual([])
      if (end.y < FLOOR_Y + 2.5) expect(isIn(end.x - o.x, end.z - o.z) && Math.min(end.x - o.x - cage.x, cage.z + cage.d - end.z + o.z) > 0.01, `${x}, ${z}, ${i}`).toBe(false)
    }
    expect(MUZZLE_H).toBeLessThan(2.5)
  })
  test('one is served before its front alone', () => {
    const served = outside.filter(([x, z]) => isInReach(plan, 0, { x: o.x + x + 0.5, z: o.z + z + 0.5 }, till))
    expect(served.length).toBeGreaterThan(2)
    for (const [, z] of served) expect(z).toBeGreaterThanOrEqual(cage.z + cage.d)
    expect(doingsOf(till, plan).map((d) => d.name)).toEqual(['weat.do.shop', 'weat.do.talk'])
  })
})

describe('in and out', () => {
  test('no home until one is claimed; then in, about, and out where one came in', () => {
    const w = make()
    const p = put(w, 'a')
    w.hear('a', { t: 'enter' })
    through(w, p)
    expect(p.inside).toBeNull()
    w.hear('a', { t: 'claim' })
    through(w, p)
    expect(p.flat).toBe(HOME)
    expect(p.x).toBeGreaterThan(ROOMS_X)
    const [m] = inRoom(told(w))
    expect(m).toMatchObject({ room: { place: HOME }, y: FLOOR_Y })
    // Walking about in it is heard; into its walls, not.
    const { x, z } = p
    for (let i = 0; i < 5; i++) w.tick(0.1)
    w.hear('a', { t: 'me', x, y: FLOOR_Y, z: z - 0.4, facing: 0, isMoving: true })
    expect(p.z).toBeCloseTo(z - 0.4)
    w.hear('a', { t: 'me', x: x + 40, y: FLOOR_Y, z, facing: 0, isMoving: true })
    expect(p.x).toBeCloseTo(x)
    // Not out from the middle of it.
    p.z = z - 2
    w.hear('a', { t: 'leave' })
    through(w, p)
    expect(p.inside).not.toBeNull()
    // (By its door, not through it.)
    expect(w.grid.isBlocked(x - 0.1, FLOOR_Y, z + 1.1, x + 0.1, FLOOR_Y + 1, z + 1.3)).toBe(true)
    p.z = z
    w.hear('a', { t: 'leave' })
    through(w, p)
    expect(p.inside).toBeNull()
    expect(p.x).toBeCloseTo(X)
    expect(p.z).toBeCloseTo(Z - 0.3)
    expect(inRoom(told(w)).at(-1)).toMatchObject({ room: null })
    // (Down by the lift, until their page says they are out of it.)
    w.hear('a', { t: 'here' })
    // Beside the door still, and out until they ask to go in again.
    for (let i = 0; i < 20; i++) w.tick(0.1)
    expect(p.inside).toBeNull()
    expect(doorAt(w.indoors.doors, p)).toBe(w.indoors.doors[0])
    w.hear('a', { t: 'enter' })
    through(w, p)
    expect(p.inside?.place).toBe(HOME)
  })
  test('of doors side by side the nearest is at hand, from a few steps off, and none from across the street', () => {
    const door = (x: number): Door => ({ place: `${x}`, x, y: 5, z: 10, nx: 0, nz: 1, w: 1.4, kind: 'pull' })
    const doors = [door(10), door(12)]
    const at = (x: number, z: number, y = 5) => doorAt(doors, { x, y, z })?.place
    expect(at(10.8, 11)).toBe('10')
    expect(at(11.2, 11)).toBe('12')
    expect(at(10, 12)).toBe('10')
    for (const [x, z, y] of [[10, 14, 5], [15, 11, 5], [10, 11, 9]]) expect(at(x, z, y)).toBeUndefined()
  })
  test('the way out of every room is at hand as one comes in, and led to from all over it', () => {
    for (const plan of Object.values(ROOMS)) {
      const exit = exitOf(plan)
      const withExit = { ...plan, fixtures: [...plan.fixtures, exit] }
      const o = originOf(1)
      expect(doingsOf(exit, plan)).toHaveLength(1)
      expect(fixtureNear(withExit, 1, entryOf(plan, 1))?.id).toBe('exit')
      expect(isLeaving(plan, 1, entryOf(plan, 1))).toBe(true)
      const far = cellsFarIn(plan, 5).at(-1)!
      const way = wayToThing(withExit, 1, { x: o.x + far[0] + 0.5, z: o.z + far[1] + 0.5 }, exit)
      expect(fixtureNear(withExit, 1, way!.at(-1)!)?.id).toBe('exit')
    }
  })
  test('each has their own home; it is safe, and mends them slowly, but cures nothing', () => {
    const w = make()
    const [a, b] = ['a', 'b'].map((id) => put(w, id))
    for (const p of [a, b]) {
      w.hear(p.id, { t: 'claim' })
      through(w, p)
    }
    expect(a.inside!.slot).not.toBe(b.inside!.slot)
    a.health = 40
    a.effects = { infection: null }
    w.horde.add('humanoid' as never, a.x, a.y, a.z - 1)
    const was = a.health
    for (let i = 0; i < 100; i++) w.tick(0.1)
    expect(a.health).toBeGreaterThan(was)
    expect(a.health).toBeLessThan(HEALTH_MAX)
    expect(a.effects.infection).toBeNull()
  })
  test('one who goes while in a room is there again as they come back', () => {
    const w = make()
    const p = put(w, 'a')
    w.hear('a', { t: 'claim' })
    through(w, p)
    p.z -= 1
    const at = { x: p.x - originOf(p.inside!.slot).x, z: p.z - originOf(p.inside!.slot).z }
    const kept = structuredClone(w.leave('a')!)
    expect(kept.x).toBeCloseTo(X)
    const again = make(w.save() as Kept)
    const q = again.join('a', 'a', kept)
    expect(q.inside?.place).toBe(HOME)
    expect(q.x - originOf(q.inside!.slot).x).toBeCloseTo(at.x)
    expect(q.z - originOf(q.inside!.slot).z).toBeCloseTo(at.z)
    expect(again.hello(q).inside?.out.x).toBeCloseTo(X)
  })
  test('one who falls in a room is up again on the land, and what was on them lies outside its door', () => {
    const w = make()
    const p = put(w, 'a')
    w.hear('a', { t: 'claim' })
    through(w, p)
    p.worn = { head: 'cap' as never }
    p.coins = 5
    p.store!.cupboard[0] = { kind: 'bread', n: 1 }
    p.effects = { bleeding: 60 }
    p.health = 0.01
    w.tick(0.1)
    expect(p.isDown).toBe(true)
    expect(w.playerKept(p).inRoom).toBeUndefined()
    expect([...w.drops.values()].map((d) => d.kind).sort()).toEqual(['cap', 'coins', 'knife'])
    for (const d of w.drops.values()) expect(Math.hypot(d.x - X, d.z - Z)).toBeLessThan(3)
    expect(p.worn).toEqual({})
    expect(p.store!.cupboard[0]).toMatchObject({ kind: 'bread' })
    w.hear('a', { t: 'rise' })
    expect(p.inside).toBeNull()
    expect(p.x).toBeLessThan(ROOMS_X)
  })
  test('there is nothing where no room is', () => {
    const w = make()
    const { x, z } = originOf(60)
    expect(w.grid.chunk(chunkOf(x, z))).toBeNull()
    expect(w.grid.isBlocked(x, FLOOR_Y, z, x + 0.5, FLOOR_Y + 1, z + 0.5)).toBe(true)
    expect(w.grid.isBlocked(1023.9, 20, 5, 1024.2, 21, 5.5)).toBe(true)
    expect(chunkOf(x, z)).toBeGreaterThan(SQUARES)
  })
  test('one comes out before the door, facing away from it', () => {
    const w = make()
    const at = outOf(w.grid, w.indoors.doors[0])!
    expect(at.z).toBeGreaterThan(Z - 2)
    expect(at.facing).toBeCloseTo(0)
  })
})

describe('a window opened at a thing', () => {
  test('stays open all over a shop, and in no other room', () => {
    const plan = ROOMS.guns
    const shop = plan.fixtures.find((f) => f.does === 'shop')!
    const o = originOf(3)
    const far = { x: o.x + plan.w - 1, z: o.z + plan.d - 1 }
    expect(isInReach(plan, 3, far, shop)).toBe(false)
    expect(isInUse(plan, 3, far, shop)).toBe(true)
    expect(isInUse(plan, 4, far, shop)).toBe(false)
    // (Its range is another part of it.)
    expect(isInUse(plan, 3, { x: o.x + 5, z: o.z + 10 }, shop)).toBe(false)
    expect(isInUse(plan, 3, { x: 100, z: 100 }, shop)).toBe(false)
  })
  test('stays open some steps from a cupboard, and no farther', () => {
    const plan = ROOMS.home
    const cupboard = plan.fixtures.find((f) => f.does === 'cupboard')!
    const o = originOf(0)
    const spots = Array.from({ length: 60 * 60 }, (_, i) => ({ x: o.x + (i % 60) / 6, z: o.z + Math.floor(i / 60) / 6 }))
    const reached = spots.filter((at) => isInReach(plan, 0, at, cupboard))
    const used = spots.filter((at) => isInUse(plan, 0, at, cupboard))
    expect(reached.length).toBeGreaterThan(0)
    expect(used.length).toBeGreaterThan(reached.length)
    expect(used.length).toBeLessThan(spots.length)
  })
})
