// The shared world (src/weat): the land and what players do to it, and the code stones: their sandbox, and the
// examples a player starts from, which must do what they say.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { HEALTH_MAX, type Rules, THROW_REACH } from '@/weat/day'
import { FILL_N } from '@/weat/bestKit'
import { World, type Kept } from '@/weat/game'
import { MIDDLE, toLatLon, toWorld } from '@/weat/geo'
import { chunkOf, fromText, Grid, HEIGHT, LAND_FROM, LAND_TO, packChunk, PART_SIZE, toText, unpackChunk } from '@/weat/grid'
import { DAY_BIRDS, Ears, groundAt, NIGHT_BIRDS, stuffOf, waterNear, type Around } from '@/weat/hear'
import { HOTBAR_DEFAULT, HOTBAR_SLOTS, itemName, keyOf, placeItem, readHotbar, type Item } from '@/weat/hotbar'
import { cellOf, countOf, DRY_GRASS, GRASS, kindOf, MATERIAL_KEYS, sinkOf, SOIL } from '@/weat/kinds'
import { bodiesOf, partsOf, piecesOf, type Piece } from '@/weat/machine'
import type { FromWorld, News } from '@/weat/net'
import { canReach } from '@/weat/reach'
import { Sandbox } from '@/weat/sandbox'
import { EXAMPLES, type View } from '@/weat/script'
import { pickupIn } from '@/weat/sound'
import { PLAN, wayDowntown } from '@/weat/downtown'
import { wayIn } from '@/weat/spot'
import { canRun, rested, spend, STAMINA_MAX } from '@/weat/stamina'
import { dayAt, isNight, minutesAt, moonlightAt, sunAt, sunlightAt, timeAt, wayToSun } from '@/weat/sun'
import { CHEST_H, PLAYER_R, WALK, walk, type Walker } from '@/weat/walk'
import { sampleOf, weatherFrom } from '@/weat/weather'
import { VILLAGE, VILLAGE_WATER_Y } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})

const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
/** Noon there, on the shortest day of a year: day, as every world here has it unless it says otherwise. */
const NOON = Date.UTC(2026, 11, 21, 20)
/** Built in, and no robots about. */
const BUILT: Rules = { isBuildable: true, hasRobots: false }
const make = (kept?: Kept, now = () => NOON, rules = BUILT) => new World(sandbox, VILLAGE, kept, seeded(), now, undefined, rules)
/** Runs the world on for `s` seconds; all that was told, and what each player was told alone. */
function run(w: World, s: number, each?: () => void) {
  const news: News[] = []
  const told: { to: string; msg: FromWorld }[] = []
  for (let i = 0; i < s * 10; i++) {
    each?.()
    w.tick(0.1)
    const d = w.drain()
    news.push(...d.all.news)
    told.push(...d.each)
  }
  return { news, told }
}
/** A player set down at (x, z), on the ground. */
function put(w: World, id: string, x: number, z: number) {
  const p = w.join(id, id === 'a' ? '甲' : '乙')
  Object.assign(p, { x, z, y: w.grid.floorUnder(x, z, HEIGHT) })
  return p
}
/** A bomb thrown 1.6 ahead. */
const throwBomb = (w: World, id: string) => {
  const p = w.players.get(id)!
  w.hear(id, { t: 'bomb', x: p.x + Math.sin(p.facing) * 1.6, y: p.y + 0.4, z: p.z + Math.cos(p.facing) * 1.6 })
}
const view: View = { time: 0, isNight: false, weather: 'clear', tablet: { x: 0, y: 0, z: 0 }, owner: { kind: 'player', id: 'a', name: '甲' }, body: null, near: [], events: [] }

describe('the land', () => {
  test('packs small, a square at a time, and back', () => {
    for (const c of [chunkOf(47, 47), chunkOf(20, 20), chunkOf(500, 500)]) {
      const cells = VILLAGE.chunk(c)
      const packed = packChunk(cells)
      expect(packed.length).toBeLessThan(5000)
      expect(unpackChunk(fromText(toText(packed)))).toEqual(cells)
    }
  })
  test('is made as it is looked at, and let go', () => {
    const grid = new Grid(VILLAGE.chunk)
    expect(grid.held).toBe(0)
    // (In the middle of a square: near its edge, a car of the next may reach in.)
    expect(grid.floorUnder(40.5, 40.5, HEIGHT)).toBeGreaterThan(VILLAGE_WATER_Y)
    expect(grid.held).toBe(1)
    grid.free(() => true)
    expect(grid.held).toBe(0)
    // Not known yet: nothing is there to see, and no one gets in.
    const none = new Grid(() => null)
    expect([none.get(5, 5, 5), none.isKnown(5, 5), none.isBlocked(5, 5, 5, 6, 6, 6)]).toEqual([0, false, true])
  })
  test('lies on the earth: every cell a latitude and a longitude, a metre there a metre here', () => {
    // (By PROJ, UTM zone 10 north.)
    for (const [lat, lon, x, z] of [[37.3559, -121.9345, 511.735, 512.033], [37.3549469, -121.9407747, 100.006, 900.002], [37.3573082, -121.9265148, 1024.005, 0.002]]) {
      const p = toWorld({ lat, lon })
      expect(p.x).toBeCloseTo(x, 2)
      expect(p.z).toBeCloseTo(z, 2)
      const back = toLatLon(p.x, p.z)
      expect(back.lat).toBeCloseTo(lat, 8)
      expect(back.lon).toBeCloseTo(lon, 8)
    }
    expect(MIDDLE.lat).toBeCloseTo(37.3559, 4)
    expect(MIDDLE.lon).toBeCloseTo(-121.9345, 4)
  })
})

describe('the sandbox', () => {
  test.each([
    ['a loop', 'while (true) {}'],
    ['a loop that catches', 'while (true) { try { while (true) {} } catch {} }'],
    ['memory', 'const a = []; while (true) a.push(new Array(1000).fill(7))'],
    ['a deep call', '(function f() { f() })()'],
    ['a pattern', `/^(a+)+$/.test('a'.repeat(40) + 'b')`],
  ])('stops %s', (_, code) => {
    expect(sandbox.start('bad', code, view).error).toBeTruthy()
    expect(sandbox.has('bad')).toBe(false)
    // And in a later turn.
    expect(sandbox.start('bad', `every(1, () => { ${code} })`, view).error).toBeUndefined()
    expect(sandbox.step('bad', view).error).toBeTruthy()
    sandbox.end('bad')
  })
  test('has nothing of the program in it', () => {
    const t = sandbox.start('look', `log([typeof fetch, typeof process, typeof require, typeof setTimeout, typeof send, typeof WebSocket].join())`, view)
    expect(t.asks).toEqual([{ do: 'log', text: 'undefined,undefined,undefined,undefined,undefined,undefined' }])
    sandbox.end('look')
  })
  test('says on which line it went wrong', () => {
    expect(sandbox.start('x', 'const a = 1\n\nfoo()', view).error).toMatch(/^第 3 行：.*foo/)
  })
  test('hears only so many asks a turn', () => {
    const t = sandbox.start('x', 'for (let i = 0; i < 5000; i++) log(i)', view)
    expect(t.asks.length).toBeLessThan(30)
    sandbox.end('x')
  })
})

describe('a machine', () => {
  test('is checked: whole, known, and not too large', () => {
    expect(piecesOf([['wood', 'block', 0, 0, 0, 0], ['wood', 'block', 0, 3, 0, 0]])).toMatch(/没有连/)
    expect(piecesOf([['gold', 'block', 0, 0, 0, 0]])).toMatch(/gold/)
    expect(piecesOf(Array.from({ length: 13 }, (_, i) => ['wood', 'block', 0, i, 0, 0]))).toMatch(/太大/)
    expect(piecesOf([['tablet', 'block', 0, 0, 0, 0]])).toMatch(/没有/)
    expect(piecesOf([['wood', 'block', 0, NaN, 0, 0]])).toMatch(/整数/)
  })
  test('falls apart where it is cut', () => {
    const c = cellOf('wood')
    const pieces: Piece[] = [[0, 0, 0, c], [1, 0, 0, c], [3, 0, 0, c]]
    expect(bodiesOf(pieces).map((b) => b.length)).toEqual([2, 1])
  })
})

describe('the examples', () => {
  test('all start, in the land and by a player', () => {
    const w = make()
    for (const t of w.tablets.values()) expect(t.error, t.code).toBeNull()
    const p = put(w, 'a', 47.5, 52.5)
    p.x = 48.5
    for (const e of Object.values(EXAMPLES)) {
      const y = w.grid.floorUnder(49.5, 51.5, HEIGHT)
      w.hear('a', { t: 'put', x: 49, y, z: 51, cell: cellOf('tablet') })
      const t = [...w.tablets.values()].at(-1)!
      expect(t.owner).toBe('甲')
      w.hear('a', { t: 'run', id: t.id, code: e.code })
      expect(w.drain().each.findLast((m) => m.msg.t === 'code')?.msg, e.name).toMatchObject({ error: null, isOn: true })
      const bag = { ...p.bag }
      w.hear('a', { t: 'raze', id: t.id })
      expect(p.bag.stone).toBe((bag.stone ?? 0) + 2)
      expect(p.bag.iron).toBe(50)
    }
  })

  test('the scarecrow shouts at who comes near, by name', () => {
    const w = make()
    const t = [...w.tablets.values()][0]
    put(w, 'a', t.x + 3.5, t.z + 0.5)
    const { news } = run(w, 1)
    expect(news.filter((n) => n.t === 'say').map((n) => n.t === 'say' && n.text)).toEqual(['甲，滚出我的麦田！'])
  })

  test('the drone brings a sheep home', () => {
    const w = make()
    const t = [...w.tablets.values()][1]
    put(w, 'a', 47.5, 47.5)
    const near = () => w.sheep.filter((s) => Math.hypot(s.x - t.x, s.z - t.z) < 6).length
    let grabbed = 0
    let most = 0
    run(w, 60, () => {
      if (t.body?.holding) grabbed++
      most = Math.max(most, near())
    })
    expect(t.error).toBeNull()
    expect(grabbed).toBeGreaterThan(5)
    expect(most).toBeGreaterThan(0)
  })

  test('the fort walks about, and fires at who is not its owner', () => {
    const w = make()
    const t = [...w.tablets.values()][2]
    put(w, 'a', 47.5, 47.5)
    const at = { x: t.body!.x, z: t.body!.z }
    let far = 0
    run(w, 40, () => (far = Math.max(far, Math.hypot(t.body!.x - at.x, t.body!.z - at.z))))
    expect(t.error).toBeNull()
    expect(far).toBeGreaterThan(3)
    const p = w.players.get('a')!
    Object.assign(p, { x: t.body!.x + 6, z: t.body!.z + 4 })
    p.y = w.grid.floorUnder(p.x, p.z, HEIGHT)
    const { news } = run(w, 6)
    expect(news.some((n) => n.t === 'shell')).toBe(true)
    expect(news.some((n) => n.t === 'blast')).toBe(true)
    expect(p.health < HEALTH_MAX || news.some((n) => n.t === 'died')).toBe(true)
    // Its own shells do it no harm.
    expect(partsOf(t.body!.pieces).leg).toBe(6)
  })

  test('the moon stone changes the rules round it', () => {
    const w = make()
    put(w, 'a', 48.5, 52.5)
    const y = w.grid.floorUnder(49.5, 51.5, HEIGHT)
    w.hear('a', { t: 'put', x: 49, y, z: 51, cell: cellOf('tablet') })
    const t = [...w.tablets.values()].at(-1)!
    w.hear('a', { t: 'run', id: t.id, code: EXAMPLES.moon.code })
    expect(t).toMatchObject({ gravity: 0.2, speed: 1.5 })
  })
})

describe('what players do', () => {
  test('dig takes its hits and fills the bag; put spends it', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 50.5)
    const y = p.y - 1
    const dirt = p.bag.dirt!
    w.tick(0.2)
    w.hear('a', { t: 'dig', x: 48, y, z: 50 })
    expect(w.grid.get(48, y, 50)).toBe(0)
    expect(p.bag.dirt).toBe(dirt + 1)
    w.hear('a', { t: 'put', x: 48, y, z: 50, cell: cellOf('brick') })
    expect(w.grid.get(48, y, 50)).toBe(cellOf('brick'))
    expect(p.bag.brick).toBe(39)
    for (let i = 0; i < 3; i++) w.tick(0.2), w.hear('a', { t: 'dig', x: 48, y, z: 50 })
    expect(w.grid.get(48, y, 50)).toBe(0)
    // Out of reach, or nonsense: nothing.
    w.hear('a', { t: 'dig', x: 20, y: 5, z: 20 })
    w.hear('a', { t: 'put', x: 48, y, z: 50, cell: 99999 })
    w.hear('a', { t: 'put', x: 48.5, y, z: 50, cell: 1 })
    w.hear('a', null as never)
    expect(w.grid.get(48, y, 50)).toBe(0)
  })

  test('a bomb opens the ground and hurts; powder goes off with it', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 52.5)
    const y = p.y
    w.grid.set(47, y, 55, cellOf('powder'))
    throwBomb(w, 'a')
    const { news } = run(w, 4)
    expect(news.filter((n) => n.t === 'blast').length).toBe(2)
    expect(w.grid.get(47, y - 1, 54)).toBe(0)
    expect(p.health).toBeLessThan(HEALTH_MAX + 1)
    expect(p.bombs).toBe(5)
  })

  test('a bomb goes to where it is thrown, as far as it goes, and not through a wall', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 52.5)
    const thrown = (z: number) => {
      w.hear('a', { t: 'bomb', x: 47.5, y: p.y, z })
      return run(w, 0.1).news.find((n) => n.t === 'bomb')!
    }
    const y = p.y
    for (let z = 50; z < 66; z++) for (let up = 0; up < 6; up++) for (let x = 46; x < 50; x++) w.grid.set(x, y + up, z, 0), w.grid.set(x, y - 1, z, cellOf('stone'))
    expect(thrown(57.5)).toMatchObject({ x: 47.5, y, z: 57.5, from: [47.5, y + CHEST_H, 52.5] })
    expect(thrown(64.5).z).toBeCloseTo(52.5 + THROW_REACH, 0)
    for (let up = 0; up < 5; up++) for (let x = 46; x < 50; x++) w.grid.set(x, y + up, 55, cellOf('stone'))
    expect(thrown(57.5).z).toBeLessThan(55)
    w.hear('a', { t: 'bomb', x: NaN, y, z: 57.5 })
    w.hear('a', { t: 'bomb' } as never)
    expect(p.bombs).toBe(3)
  })

  test('health lost is told, by how much and where; and the fall that ends it', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 52.5)
    const at = { x: p.x, z: p.z }
    throwBomb(w, 'a')
    const { news } = run(w, 4)
    const hurt = news.filter((n) => n.t === 'hurt')
    expect(hurt).toHaveLength(1)
    expect(hurt[0]).toMatchObject({ id: 'a', ...at })
    expect(hurt[0].damage).toBeGreaterThan(20)
    p.health = 1
    Object.assign(p, at)
    throwBomb(w, 'a')
    const more = run(w, 4).news
    expect(more.find((n) => n.t === 'hurt')).toMatchObject({ damage: 1 })
    expect(more.find((n) => n.t === 'died')).toMatchObject({ id: 'a', ...at })
  })

  describe('a fall', () => {
    /** A player falls `h` units onto the plain at the birthplace, told as the page tells it. */
    const fall = (h: number, o: { before?: (w: World) => void; onto?: number } = {}) => {
      const w = make()
      const p = put(w, 'a', 47.5, 52.5)
      const ground = p.y
      o.before?.(w)
      Object.assign(p, { y: ground + h, fallFrom: ground + h })
      const end = o.onto ?? ground
      for (let y = ground + h; y > end; y -= 1.3) w.hear('a', { t: 'me', x: p.x, y, z: p.z, facing: 0, isMoving: false })
      w.hear('a', { t: 'me', x: p.x, y: end, z: p.z, facing: 0, isMoving: false })
      return { w, p, news: w.drain().all.news }
    }
    const harm = (r: ReturnType<typeof fall>) => r.news.filter((n) => n.t === 'hurt').map((n) => n.damage)

    test('does what the dev panel asks, only by its own way in', () => {
    const w = make()
    const p = put(w, 'a', 60, 60)
    run(w, 0.2)
    // (As a player's word, on any server: nothing.)
    const was = { x: p.x, bag: { ...p.bag } }
    w.hear('a', { t: 'dev', do: 'go', x: 80.5, z: 40.5 })
    w.hear('a', { t: 'dev', do: 'fill' })
    expect({ x: p.x, bag: p.bag }).toEqual(was)
    for (const [x, z] of [[5, -1], [5, 1e6], [NaN, 5]]) w.dev('a', { do: 'go', x, z })
    expect(p.x).toBe(60)
    w.dev('a', { do: 'go', x: 80.5, z: 40.5 })
    expect([p.x, p.z, p.y]).toEqual([80.5, 40.5, w.grid.floorUnder(80.5, 40.5, HEIGHT)])
    expect(run(w, 0.1).told).toContainEqual({ to: 'a', msg: { t: 'back', x: p.x, y: p.y, z: p.z } })
    w.dev('a', { do: 'fill' })
    expect(MATERIAL_KEYS.every((k) => p.bag[k]! >= FILL_N)).toBe(true)
    // Ten times as fast, and hurt by nothing; and as anyone again.
    w.dev('a', { do: 'be', isSafe: true, speed: 99 })
    run(w, 2)
    w.hear('a', { t: 'me', x: p.x + 30, y: w.grid.floorUnder(p.x + 30, p.z, HEIGHT), z: p.z, facing: 0, isMoving: true })
    expect(p.x).toBe(110.5)
    throwBomb(w, 'a')
    run(w, 4)
    expect(p.health).toBe(HEALTH_MAX)
    w.dev('a', { do: 'be', isSafe: false, speed: 1 })
    throwBomb(w, 'a')
    run(w, 2.5)
    expect(p.health).toBeLessThan(HEALTH_MAX)
  })
  test('hurts by how high it was: not up to 3 units, then more for each, and one of 15 ends a life', () => {
      expect(harm(fall(3))).toEqual([])
      expect(harm(fall(5))).toEqual([17])
      expect(harm(fall(9))).toEqual([50])
      const { news } = fall(15)
      expect(news.find((n) => n.t === 'died')).toMatchObject({ id: 'a', cause: { what: 'fall', by: null } })
    })
    test('takes nothing in water, and less where a code stone makes it light', () => {
      const pond = (w: World) => {
        for (let y = 3; y < HEIGHT; y++) for (const x of [46, 47, 48]) for (const z of [51, 52, 53]) w.grid.set(x, y, z, 0)
      }
      expect(harm(fall(10, { before: pond, onto: VILLAGE_WATER_Y - 0.75 }))).toEqual([])
      expect(harm(fall(10, { before: (w) => void Object.assign([...w.tablets.values()][0], { x: 50, z: 52, gravity: 0.3 }) }))).toEqual([])
    })
    test('is the doing of whoever has the machine that dropped them', () => {
      const w = make()
      const p = put(w, 'a', 47.5, 52.5)
      const q = put(w, 'b', 49.5, 50.5)
      const ground = p.y
      q.bag = { iron: 50, stone: 9, crystal: 9 }
      w.hear('b', { t: 'put', x: 49, y: w.grid.floorUnder(49.5, 51.5, HEIGHT), z: 51, cell: cellOf('tablet') })
      const code = `build.block('iron', 0, 1, 0)
        build.part('propeller', 1, 1, 0)
        build.part('eye', 0, 1, 1)
        build.part('claw', 0, 0, 0)
        const top = me.position.y + 9
        every(0.5, () => {
          if (!me.claw.holding) { const a = me.eye.nearest('player', { except: me.owner }); if (a && me.position.y < top - 2) me.claw.grab(a) }
          else if (me.position.y > top - 1) me.claw.drop()
          else me.flyTo({ x: 47.5, y: top, z: 52.5 })
        })`
      const t = [...w.tablets.values()].at(-1)!
      w.hear('b', { t: 'run', id: t.id, code })
      expect(t.error).toBeNull()
      for (let i = 0; i < 150 && !p.heldBy; i++) w.tick(0.1)
      expect(p.heldBy).toBe(t.id)
      for (let i = 0; i < 150 && p.heldBy; i++) w.tick(0.1)
      expect(p.y).toBeGreaterThan(ground + 5)
      w.drain()
      p.health = 5
      for (let y = p.y; y > ground; y -= 1) w.hear('a', { t: 'me', x: p.x, y, z: p.z, facing: 0, isMoving: false })
      w.hear('a', { t: 'me', x: p.x, y: w.grid.floorUnder(p.x, p.z, ground + 1), z: p.z, facing: 0, isMoving: false })
      expect(w.drain().all.news.find((n) => n.t === 'died')).toMatchObject({ id: 'a', cause: { what: 'fall', by: { id: 'b', name: '乙' } } })
      expect(q.life.felled).toBe(1)
    })
    test('riding a machine down is none', () => {
      const w = make()
      const p = put(w, 'a', 47.5, 52.5)
      const t = [...w.tablets.values()][0]
      const y0 = p.y
      const pieces: Piece[] = [[0, 0, 0, cellOf('iron')]]
      t.body = { ...t.body!, pieces, x: 47, y: y0 + 11, z: 52 }
      Object.assign(p, { y: y0 + 12, fallFrom: y0 + 12 })
      // (As the page tells it: a quarter of a second behind the machine.)
      for (let y = y0 + 11; y >= y0; y -= 0.34) (t.body.y = y), w.hear('a', { t: 'me', x: 47.5, y: Math.min(y0 + 12, y + 1 + 0.85), z: 52.5, facing: 0, isMoving: false })
      w.hear('a', { t: 'me', x: 47.5, y: t.body.y + 1, z: 52.5, facing: 0, isMoving: false })
      expect(p.y).toBeLessThan(y0 + 2)
      expect(p.health).toBe(HEALTH_MAX)
    })
    test('walking down steps is no fall', () => {
      const w = make()
      const p = put(w, 'a', 47.5, 52.5)
      const y = p.y
      for (let i = 0; i < 6; i++) for (let up = 0; up < 6 - i; up++) w.grid.set(47, y + up, 52 + i, cellOf('stone'))
      Object.assign(p, { y: y + 6, fallFrom: y + 6 })
      for (let i = 1; i < 6; i++) run(w, 0.3), w.hear('a', { t: 'me', x: 47.5, y: y + 6 - i, z: 52.5 + i, facing: 0, isMoving: true })
      expect(p.z).toBe(57.5)
      expect(p.health).toBe(HEALTH_MAX)
    })
  })

  test('the fallen are told how, and of their life, and are nowhere until they ask to be up again', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 52.5)
    const q = put(w, 'b', 47.5, 56)
    run(w, 5)
    for (let i = 0; i < 2; i++) w.hear('b', { t: 'dig', x: 48, y: q.y - 1, z: 57 }), run(w, 1)
    expect(q.life).toMatchObject({ dug: 1, felled: 0 })
    p.health = 1
    q.facing = Math.PI
    throwBomb(w, 'b')
    const { news, told } = run(w, 4)
    const cause = { what: 'bomb', by: { id: 'b', name: '乙' } }
    expect(news.find((n) => n.t === 'died')).toMatchObject({ id: 'a', cause })
    const fell = told.find((m) => m.msg.t === 'fell')
    expect(fell).toMatchObject({ to: 'a', msg: { cause, life: { dug: 0, put: 0, felled: 0 } } })
    expect((fell!.msg as { life: { s: number } }).life.s).toBeGreaterThanOrEqual(7)
    expect(q.life.felled).toBe(1)
    expect(w.hello(q).players[0].isDown).toBe(true)
    const at = { x: p.x, z: p.z }
    w.hear('a', { t: 'me', x: p.x + 0.2, y: p.y, z: p.z, facing: 0, isMoving: true })
    throwBomb(w, 'a')
    expect(p).toMatchObject({ ...at, isDown: true, bombs: 6 })
    w.hear('a', { t: 'rise' })
    expect(run(w, 1).news.filter((n) => n.t === 'rose')).toHaveLength(1)
    expect(p).toMatchObject({ isDown: false, health: HEALTH_MAX, life: { dug: 0, felled: 0 } })
  })

  test('who will not tell where they are comes in downtown, by any of its roads where one can begin, once the world has it', () => {
    expect(wayDowntown([[10, 10], [4607, 0], [5632, 0], [5000, 768], [4680, 300]])).toBe(null)
    const roads = [[10, 10], [4720, -140], [4730, 650], [5500, 640]] as const
    expect([0, 0.49, 0.5, 0.99].map((v) => wayDowntown(roads, () => v))).toEqual([1, 1, 2, 2])
    for (const [x, y] of [...PLAN.places, ...PLAN.names.map(([, x, y]) => [x, y])]) expect(Math.min(x, y, 1 - x, 1 - y)).toBeGreaterThan(0)
  })
  test('one comes in by a road near where they are on the earth', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 52.5)
    expect(w.hello(p).isNew).toBe(true)
    w.tick(0.1)
    for (const road of [-1, 0.5, 99, null as never]) w.hear('a', { t: 'arrive', road })
    expect(p).toMatchObject({ x: 47.5, z: 52.5 })
    w.hear('a', { t: 'arrive', road: 1 })
    const [x, z] = VILLAGE.roads[1]
    expect(p).toMatchObject({ x: x + 0.5, z: z + 0.5 })
    expect(run(w, 0.2).told.find((m) => m.msg.t === 'back')).toMatchObject({ to: 'a', msg: { x: x + 0.5, z: z + 0.5 } })
    // Not twice in a breath.
    w.hear('a', { t: 'arrive', road: 0 })
    expect(p.x).toBe(x + 0.5)
    // Gone and come back: where they were, and new no more.
    const kept = w.leave('a')
    expect(w.hello(w.join('a', '甲', kept)).isNew).toBe(false)
  })
  test('the way in is not at the door, but not far; off the map there is none', () => {
    const roads: [number, number][] = [[560, 500], [590, 500], [620, 500], [560, 780], [530, 200]]
    const drawn = new Set(Array.from({ length: 50 }, (_, i) => wayIn(roads, { x: 560, z: 500 }, () => i / 50)))
    expect(drawn).toEqual(new Set([1, 2]))
    expect(wayIn(roads, { x: 700, z: 800 }, () => 0)).toBe(3)
    // From a worse zone, the nearest one can begin in.
    expect(wayIn(roads, { x: 530, z: 230 }, () => 0)).toBe(0)
    for (const [x, z] of [[50, LAND_FROM[1] - 1], [50, LAND_TO[1]], [NaN, 5]]) expect(wayIn(roads, { x, z })).toBeNull()
  })

  test('a stone is taken over by whoever writes over it, its machine with it', () => {
    const w = make()
    const t = [...w.tablets.values()][0]
    const p = put(w, 'b', t.x + 1.5, t.z + 1.5)
    const wood = p.bag.wood!
    w.hear('b', { t: 'open', id: t.id })
    expect(w.drain().each.find((m) => m.msg.t === 'code')?.msg).toMatchObject({ owner: '无名氏', code: EXAMPLES.scarecrow.code })
    w.hear('b', { t: 'run', id: t.id, code: 'log(me.owner.name)' })
    expect(t).toMatchObject({ owner: '乙', body: null, log: ['乙'] })
    expect(p.bag.wood).toBe(wood + 1)
    // A mistake leaves it as it was.
    w.hear('b', { t: 'run', id: t.id, code: 'oops(' })
    expect(t).toMatchObject({ code: 'log(me.owner.name)', isOn: true })
  })

  test('a stone blown up leaves its machine a ruin on the land', () => {
    const w = make()
    const t = [...w.tablets.values()][0]
    const at = { ...t.body! }
    // (Its stone alone goes.)
    ;(w as unknown as { ruin(t: unknown): void }).ruin(t)
    expect(kindOf(w.grid.get(at.x, at.y, at.z))).toBe('wood')
    expect(t.body).toBeNull()
  })

  test('a player who runs through a wall, or too fast, is put back', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 50.5)
    w.hear('a', { t: 'me', x: 80, y: p.y, z: 50.5, facing: 0, isMoving: true })
    expect(p.x).toBe(47.5)
    w.hear('a', { t: 'me', x: 47.5, y: p.y - 2, z: 50.5, facing: 0, isMoving: true })
    expect(w.drain().each.filter((m) => m.msg.t === 'back').length).toBe(2)
    w.hear('a', { t: 'me', x: 48, y: p.y, z: 50.5, facing: 0, isMoving: true })
    expect(p.x).toBe(48)
  })

  test('a player who runs is not put back', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 50.5)
    for (let x = 18; x < 80; x++) for (let z = 49; z < 52; z++) for (let y = 0; y < HEIGHT; y++) w.grid.set(x, y, z, 0)
    let x = 20
    p.x = x
    for (let i = 0; i < 80; i++) {
      w.tick(0.1)
      x += WALK.v * WALK.runTimes * 0.1
      w.hear('a', { t: 'me', x, y: p.y, z: 50.5, facing: 0, isMoving: true })
      expect(p.x).toBe(x)
    }
  })

  test('is kept, and comes back the same', () => {
    const w = make()
    put(w, 'a', 47.5, 50.5)
    w.setCell(50, 12, 50, cellOf('brick'))
    run(w, 12)
    const kept = structuredClone(w.save())
    const player = w.leave('a')
    const again = make(kept)
    // Only the squares that are not as the land began are kept.
    const squares = Object.keys(kept).filter((k) => k.startsWith('chunk:'))
    expect(squares).toContain(`chunk:${chunkOf(50, 50)}`)
    expect(squares.length).toBeLessThan(12)
    for (const k of squares) expect(again.grid.chunk(+k.slice(6))).toEqual(w.grid.chunk(+k.slice(6)))
    expect(again.grid.get(50, 12, 50)).toBe(cellOf('brick'))
    expect([...again.tablets.values()].map((t) => [t.id, t.isOn, t.body?.pieces.length])).toEqual([...w.tablets.values()].map((t) => [t.id, t.isOn, t.body?.pieces.length]))
    expect(again.join('a', '甲', player).x).toBe(47.5)
    // Its machines go on.
    const fort = [...again.tablets.values()][2]
    const x = fort.body!.x + fort.body!.z
    run(again, 20)
    expect(fort.body!.x + fort.body!.z).not.toBe(x)
  })

  test('is told a square at a time, as it is when it is told', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 50.5)
    const c = chunkOf(50, 50)
    expect(w.hello(p)).toMatchObject({ land: 'village' })
    expect(w.hello(p).changed).not.toContain(c)
    w.setCell(50, 12, 50, cellOf('brick'))
    expect(w.hello(p).changed).toContain(c)
    w.hear('a', { t: 'look', chunks: [c, chunkOf(500, 500), -1, 0.5, 9e9] })
    w.setCell(50, 13, 50, cellOf('stone'))
    const answer = w.drain().each.find((m) => m.msg.t === 'land')!.msg as Extract<FromWorld, { t: 'land' }>
    expect(answer.chunks.map(([q]) => q)).toEqual([c])
    const grid = new Grid(() => unpackChunk(fromText(answer.chunks[0][1])))
    expect([grid.get(50, 12, 50), grid.get(50, 13, 50)]).toEqual([cellOf('brick'), cellOf('stone')])
  })
  test('begins again on another land, and its players where they were, with what they had', () => {
    const w = make()
    const p = put(w, 'a', 20.5, 50.5)
    const at = { x: p.x, y: p.y, z: p.z }
    p.bag = { iron: 3 }
    w.setCell(50, 12, 50, cellOf('brick'))
    const kept = structuredClone(w.save())
    const player = w.leave('a')
    const other = new World(sandbox, { ...VILLAGE, id: 'other' }, kept, seeded(), () => NOON, undefined, BUILT)
    expect(other.grid.get(50, 12, 50)).toBe(0)
    expect(other.save()[`chunk:${chunkOf(50, 50)}`]).toBeNull()
    const again = other.join('a', '甲', player)
    expect(again).toMatchObject({ ...at, bag: { iron: 3 } })
    // Only who was never here is new, to be asked where on the earth they are.
    expect(other.hello(again).isNew).toBe(false)
    expect(other.hello(other.join('b', '乙')).isNew).toBe(true)
  })
  test('one comes back where they were last, or as near as they can stand', () => {
    const w = make()
    const world = w.save()
    const back = (land = VILLAGE, change?: (w: World) => void) => {
      const next = new World(sandbox, land, structuredClone(world), seeded(), () => NOON)
      change?.(next)
      return next.join('a', '甲', kept)
    }
    put(w, 'a', 20.5, 50.5)
    const kept = w.leave('a')!
    const { x, y, z } = kept
    expect(back()).toMatchObject({ x, y, z })
    // A block where they stood: on it. A tower: beside it.
    expect(back(VILLAGE, (n) => n.grid.set(20, y, 50, cellOf('brick')))).toMatchObject({ x, y: y + 1, z })
    const beside = back(VILLAGE, (n) => { for (let i = 0; i < 9; i++) n.grid.set(20, y + i, 50, cellOf('brick')) })
    expect(Math.hypot(beside.x - x, beside.z - z)).toBeLessThan(2)
    expect(Math.abs(beside.y - y)).toBeLessThanOrEqual(1)
    // The same place made again, two cells higher.
    const raised = (c: number) => {
      const cells = VILLAGE.chunk(c)
      return cells.map((_, i) => cells[i - (i % HEIGHT < 2 ? i % HEIGHT : 2)])
    }
    expect(back({ ...VILLAGE, id: 'other', chunk: raised })).toMatchObject({ x, y: y + 2, z })
  })
  test('what players made is carried over to another make of the same land, as high over its ground', () => {
    const w = make()
    put(w, 'a', 20.5, 50.5)
    const ground = w.grid.floorUnder(50.5, 50.5, HEIGHT)
    const other = w.grid.floorUnder(60.5, 50.5, HEIGHT)
    for (const y of [0, 1, 2]) w.setCell(50, ground + y, 50, cellOf('brick'))
    for (const y of [1, 2, 3]) w.setCell(60, other - y, 50, 0)
    const kept = structuredClone(w.save())
    // The same place, a cell higher all over.
    const raised = (c: number) => {
      const cells = VILLAGE.chunk(c)
      const up = new Uint16Array(cells.length)
      for (let i = 0; i < cells.length; i++) up[i] = i % HEIGHT ? cells[i - 1] : cells[i]
      return up
    }
    const next = new World(sandbox, { ...VILLAGE, id: 'other', chunk: raised, tablets: [] }, kept, seeded(), () => NOON, VILLAGE.chunk, BUILT)
    for (const y of [0, 1, 2]) expect(next.grid.get(50, ground + 1 + y, 50)).toBe(cellOf('brick'))
    // (A hole as deep as it was, open from its top.)
    for (const y of [0, 1, 2]) expect(next.grid.get(60, other - y, 50)).toBe(0)
    expect(next.grid.get(60, other - 3, 50)).not.toBe(0)
    const again = next.save()
    expect(again[`chunk:${chunkOf(50, 50)}`]).toBeInstanceOf(Uint8Array)
    expect(again.meta).toMatchObject({ land: 'other' })
    // (Kept once so, it is this land's own from then on.)
    expect(new World(sandbox, { ...VILLAGE, id: 'other', chunk: raised }, structuredClone(again), seeded(), () => NOON, undefined, BUILT).grid.get(50, ground + 1, 50)).toBe(cellOf('brick'))
  })
  test('a car goes whole, whichever part of it is broken', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 50.5)
    for (let x = 48; x < 50; x++) for (let z = 49; z < 54; z++) w.grid.set(x, p.y, z, 55 | ((49 - x + 3) << 6) | ((51 - z + 3) << 9))
    w.grid.set(49, p.y, 51, 54)
    const iron = p.bag.iron!
    for (let i = 0; i < 5; i++) w.tick(0.2), w.hear('a', { t: 'dig', x: 48, y: p.y, z: 51 })
    for (let x = 48; x < 50; x++) for (let z = 49; z < 54; z++) expect(w.grid.get(x, p.y, z)).toBe(0)
    expect(p.bag.iron).toBe(iron + 6)
  })

  test('a turn takes little time', () => {
    const w = make()
    put(w, 'a', 47.5, 47.5)
    const t0 = performance.now()
    run(w, 10)
    expect((performance.now() - t0) / 100).toBeLessThan(10)
  })
  test('night comes, and day', () => {
    // The sun there rises at 7:18 and sets at 16:55 on the 22nd of December, and at 5:48 and 20:32 on the 21st of June.
    const at = (day: string, clock: string) => {
      const [h, m] = clock.split(':').map(Number)
      return timeAt(Date.parse(`${day}T20:00Z`), h * 60 + m)
    }
    for (const [day, up, down] of [['2026-12-22', '7:18', '16:55'], ['2026-06-21', '5:48', '20:32']]) {
      const [rise, set] = [at(day, up), at(day, down)]
      expect([rise - 3 * 60_000, rise + 3 * 60_000, set - 3 * 60_000, set + 3 * 60_000].map(isNight)).toEqual([true, false, false, true])
      expect([at(day, '0:30'), at(day, '12:00'), at(day, '23:30')].map(dayAt)).toEqual([0, 1, 0])
      expect(dayAt(set)).toBeGreaterThan(0.2)
      expect(dayAt(set)).toBeLessThan(0.7)
    }
    expect(minutesAt(at('2026-06-21', '20:32'))).toBe(20 * 60 + 32)
    // The code stones hear of it.
    let now = at('2026-12-22', '16:50')
    const w = make(undefined, () => now)
    const p = put(w, 'a', 47.5, 47.5)
    expect(w.hello(p).now).toBe(now)
    const stone = [...w.tablets.values()][0]
    Object.assign(p, { x: stone.x + 1.5, z: stone.z + 1.5 })
    w.hear('a', { t: 'run', id: stone.id, code: `on('night', () => { log('夜'); log(world.isNight) })` })
    run(w, 1)
    expect(stone.log).toEqual([])
    now += 10 * 60_000
    run(w, 1)
    expect(stone.log).toEqual(['夜', 'true'])
  })
})

describe('the weather', () => {
  const answer = { current: { time: '2026-12-22T22:30', temperature_2m: 5.7, weather_code: 3, cloud_cover: 100, wind_speed_10m: 2.2, wind_direction_10m: 270, visibility: 14800, snow_depth: 0 } }
  const of = (more: object) => weatherFrom({ current: { ...answer.current, ...more } })!
  test('is what the forecast says', () => {
    expect(of({})).toEqual({ kind: 'overcast', temperature: 6, cloud: 1, fall: 0, fog: 0, white: 0, wind: [1.87, -1.16] })
    expect(of({ weather_code: 61, cloud_cover: 20 })).toMatchObject({ kind: 'rain', cloud: 0.75 })
    expect(of({ weather_code: 75 })).toMatchObject({ kind: 'snow', fall: 1, white: 1 })
    expect(of({ weather_code: 0, snow_depth: 0.05 })).toMatchObject({ kind: 'clear', white: 1 })
    expect(of({ weather_code: 45, visibility: 200 })).toMatchObject({ kind: 'fog', fog: 1 })
    expect(of({ wind_direction_10m: 0, wind_speed_10m: 90 }).wind).toEqual([9.51, 15.28])
  })
  test('is left as it was by an answer that is none', () => {
    for (const bad of [null, 'x', {}, { current: {} }, { error: true, reason: 'x' }, { current: { ...answer.current, weather_code: 1234 } }]) expect(weatherFrom(bad)).toBeNull()
  })
  test('is told to all, to who comes, and to the code; lightning only in a storm', () => {
    const w = make()
    const p = put(w, 'a', 48, 60)
    w.setWeather(sampleOf('rain'))
    expect(w.hello(p).weather.kind).toBe('rain')
    const rain = run(w, 30).news
    expect(rain.filter((n) => n.t === 'weather')).toHaveLength(1)
    expect(rain.some((n) => n.t === 'bolt')).toBe(false)
    w.setWeather(sampleOf('storm'))
    expect(run(w, 60).news.filter((n) => n.t === 'bolt').length).toBeGreaterThan(2)
    const r = sandbox.start('weather', `log(world.weather); on('weather', () => log('now ' + world.weather))`, view)
    expect(r.asks).toEqual([{ do: 'log', text: 'clear' }])
    expect(sandbox.step('weather', { ...view, weather: 'snow', events: [{ name: 'weather' }] }).asks).toEqual([{ do: 'log', text: 'now snow' }])
    sandbox.end('weather')
  })
})

describe('walking', () => {
  test('up a step by climbing it, by degrees, and only where it is made for them', () => {
    const w = make()
    const { grid } = w
    for (let x = 40; x < 50; x++) for (let z = 40; z < 50; z++) for (let y = 8; y < HEIGHT; y++) grid.set(x, y, z, 0)
    for (let x = 40; x < 50; x++) for (let z = 40; z < 50; z++) grid.set(x, 7, z, cellOf('stone'))
    for (let z = 40; z < 50; z++) grid.set(44, 8, z, cellOf('stone')), grid.set(45, 8, z, cellOf('stone'))
    const from = (): Walker => ({ x: 42.5, y: 8, z: 45, vy: 0, isGrounded: true, on: null })
    const p = from()
    let [most, slow] = [0, Infinity]
    for (let i = 0; i < 80; i++) {
      const was = { ...p }
      walk(p, 1, 0, false, true, 1 / 60, grid, [], { gravity: 1, speed: 1 })
      most = Math.max(most, p.y - was.y)
      slow = Math.min(slow, p.x - was.x)
    }
    expect(p.y).toBeCloseTo(9)
    // No leap from one frame to the next, and hardly stopped on the way.
    expect(most).toBeLessThan(0.12)
    expect(p.x).toBeGreaterThan(44.8)
    // Not for them: they stand before it, until they jump.
    const q = from()
    for (let i = 0; i < 60; i++) walk(q, 1, 0, false, false, 1 / 60, grid, [], { gravity: 1, speed: 1 })
    expect(q).toMatchObject({ y: 8, isGrounded: true })
    expect(q.x).toBeLessThan(44 - PLAYER_R + 0.01)
    for (let i = 0; i < 60; i++) walk(q, 1, 0, i === 0, false, 1 / 60, grid, [], { gravity: 1, speed: 1 })
    expect(q.x).toBeGreaterThan(44)
    // A slab is walked up all the same.
    for (let z = 40; z < 50; z++) grid.set(43, 8, z, cellOf('stone', 'slab'))
    const r = from()
    for (let i = 0; i < 32; i++) walk(r, 1, 0, false, false, 1 / 60, grid, [], { gravity: 1, speed: 1 })
    expect(r.y).toBeCloseTo(8.5)
    // Out of deep water onto its bank.
    for (let x = 40; x < 44; x++) for (let z = 40; z < 50; z++) for (let y = 4; y < 9; y++) grid.set(x, y, z, 0)
    for (let z = 40; z < 50; z++) grid.set(44, 6, z, cellOf('stone')), grid.set(44, 7, z, 0), grid.set(44, 8, z, 0), grid.set(45, 6, z, cellOf('stone')), grid.set(45, 7, z, 0), grid.set(45, 8, z, 0)
    const s: Walker = { x: 42.5, y: VILLAGE_WATER_Y - 0.75, z: 45, vy: 0, isGrounded: true, on: null }
    for (let i = 0; i < 140; i++) walk(s, 1, 0, false, true, 1 / 60, grid, [], { gravity: 1, speed: 1 })
    expect(s.x).toBeGreaterThan(44)
    expect(s.y).toBeGreaterThanOrEqual(7)
  })
  test('out of a narrow pit by its one step, whichever way they press toward it, walking or running', () => {
    const { grid } = make()
    for (let x = 40; x < 50; x++) for (let z = 40; z < 50; z++) for (let y = 5; y < HEIGHT; y++) grid.set(x, y, z, y < 10 ? cellOf('stone') : 0)
    // Two deep, and one deep beside it.
    for (const [x, y] of [[45, 9], [45, 8], [44, 9]]) grid.set(x, y, 45, 0)
    for (const speed of [1, WALK.runTimes])
      for (const isAuto of [true, false])
        for (let slant = -60; slant <= 60; slant += 15)
          for (const x of [45.3, 45.5, 45.7]) {
            const p: Walker = { x, y: 8, z: 45.5, vy: 0, isGrounded: true, on: null }
            const [dx, dz] = [-Math.cos((slant * Math.PI) / 180), Math.sin((slant * Math.PI) / 180)]
            let isOut = false
            for (let i = 0; i < 120 && !isOut; i++) {
              walk(p, dx, dz, !isAuto, isAuto, 1 / 60, grid, [], { gravity: 1, speed })
              isOut = p.isGrounded && p.y > 8.99
            }
            expect(isOut, `${speed} ${isAuto} ${slant} ${x}`).toBe(true)
          }
  })
  test('not up two, and never into a wall', () => {
    const w = make()
    const { grid } = w
    for (let x = 40; x < 50; x++) for (let z = 40; z < 50; z++) for (let y = 8; y < HEIGHT; y++) grid.set(x, y, z, 0)
    for (let x = 40; x < 50; x++) for (let z = 40; z < 50; z++) grid.set(x, 7, z, cellOf('stone'))
    for (let z = 40; z < 50; z++) grid.set(44, 8, z, cellOf('stone')), grid.set(46, 8, z, cellOf('stone')), grid.set(46, 9, z, cellOf('stone')), grid.set(46, 10, z, cellOf('stone'))
    const p: Walker = { x: 42.5, y: 8, z: 45, vy: 0, isGrounded: true, on: null }
    for (let i = 0; i < 80; i++) walk(p, 1, 0, false, true, 1 / 60, grid, [], { gravity: 1, speed: 1 })
    expect(p.y).toBeCloseTo(9)
    for (let i = 0; i < 200; i++) walk(p, 1, 0, false, true, 1 / 60, grid, [], { gravity: 1, speed: 1 })
    expect(p.x).toBeLessThan(46 - PLAYER_R + 0.01)
    expect(p.y).toBeCloseTo(8)
    // A machine's cell is stood on.
    const box = [{ id: 'm', x: 42, y: 8, z: 44.5, h: 1 }]
    Object.assign(p, { x: 42.5, y: 11, z: 45 })
    for (let i = 0; i < 60; i++) walk(p, 0, 0, false, true, 1 / 60, grid, box, { gravity: 1, speed: 1 })
    expect(p).toMatchObject({ on: 'm', isGrounded: true })
    expect(p.y).toBeCloseTo(9)
  })
  test('is inside the area', () => {
    expect(PART_SIZE % 16).toBe(0)
  })
})

describe('what the hands reach', () => {
  const p = { x: 10.2, y: 8, z: 10.9 }
  const ground = () => {
    const grid = new Grid()
    for (let x = 5; x < 16; x++) for (let z = 5; z < 16; z++) for (let y = 0; y < 8; y++) grid.set(x, y, z, cellOf('dirt'))
    return grid
  }
  test('is three by three, from under the feet to over the head', () => {
    const grid = ground()
    const reached: string[] = []
    for (let x = 6; x < 15; x++) for (let z = 6; z < 15; z++) for (let y = 4; y < 14; y++) if (canReach(grid, p, x, y, z)) reached.push([x, y, z].join())
    expect(reached).toHaveLength(9 * 4)
    for (const c of ['9,7,9', '11,7,11', '10,7,10', '9,10,11']) expect(reached).toContain(c)
  })
  test('is not through a wall, nor round a closed corner, but over a low one', () => {
    const grid = ground()
    const wall = cellOf('brick', 'wall')
    for (let y = 8; y < 11; y++) grid.set(11, y, 10, wall), grid.set(10, y, 11, wall)
    expect(canReach(grid, p, 11, 9, 10)).toBe(true)
    expect(canReach(grid, p, 11, 8, 11)).toBe(false)
    // Its top taken off, what is behind is reached over it, but not down there.
    grid.set(11, 10, 10, 0)
    expect(canReach(grid, p, 11, 10, 11)).toBe(true)
    expect(canReach(grid, p, 11, 8, 11)).toBe(false)
    // Nor through the ceiling, or a floor.
    grid.set(10, 10, 10, wall)
    for (const [x, z] of [[9, 9], [10, 9], [11, 9], [9, 10], [9, 11]]) grid.set(x, 10, z, wall)
    expect(canReach(grid, p, 10, 10, 10)).toBe(true)
    expect(canReach(grid, p, 10, 6, 10)).toBe(false)
  })
  test('is checked by the world, whatever the page asks', () => {
    const w = make()
    const p = put(w, 'a', 47.5, 52.5)
    for (let x = 45; x < 52; x++) for (let z = 50; z < 56; z++) for (let up = 0; up < 5; up++) w.grid.set(x, p.y + up, z, 0)
    const ask = (x: number, z: number) => (w.hear('a', { t: 'put', x, y: p.y, z, cell: cellOf('wood') }), !!w.grid.get(x, p.y, z))
    expect([ask(49, 52), ask(47, 54), ask(48, 53), ask(46, 52)]).toEqual([false, false, true, true])
    expect(p.bag.wood).toBe(78)
    w.tick(0.2)
    w.grid.set(49, p.y, 52, cellOf('straw'))
    w.hear('a', { t: 'dig', x: 49, y: p.y, z: 52 })
    expect(w.grid.get(49, p.y, 52)).toBeTruthy()
  })
})

describe('the hotbar', () => {
  const wood: Item = { what: 'block', kind: 'wood', shape: 'block' }
  test('has nine different things to begin with', () => {
    expect(new Set(HOTBAR_DEFAULT.map(keyOf)).size).toBe(HOTBAR_SLOTS)
    expect(HOTBAR_DEFAULT.map(itemName)).toEqual(['镐', '木', '石', '砖', '玻璃', '茅草屋顶', '灯', '代码碑', '炸弹'])
  })
  test('takes a thing in, or lets two change places', () => {
    const steel: Item = { what: 'block', kind: 'steel', shape: 'wall' }
    const put = placeItem(HOTBAR_DEFAULT, 3, steel)
    expect(put[3]).toEqual(steel)
    expect(put).toHaveLength(HOTBAR_SLOTS)
    const swapped = placeItem(HOTBAR_DEFAULT, 0, wood)
    expect([swapped[0], swapped[1]]).toEqual([wood, { what: 'pickaxe' }])
    expect(placeItem(HOTBAR_DEFAULT, 1, wood)).toEqual(HOTBAR_DEFAULT)
  })
  test('comes back as it was kept; one that no longer holds is the first one', () => {
    const own = placeItem(HOTBAR_DEFAULT, 0, wood)
    expect(readHotbar(JSON.stringify(own))).toEqual(own)
    for (const bad of [null, '', '{}', '[]', JSON.stringify([...own.slice(1), { what: 'block', kind: 'gold', shape: 'block' }]), JSON.stringify(Array(9).fill(wood))]) expect(readHotbar(bad)).toEqual(HOTBAR_DEFAULT)
  })
  test('counts what can be put down', () => {
    expect(countOf({ iron: 5, wood: 1 }, 'leg')).toBe(2)
    expect(countOf({ iron: 5, wood: 1 }, 'wheel')).toBe(1)
    expect(countOf({}, 'wood')).toBe(0)
  })
})

describe('what is heard', () => {
  /** Flat grass, its top at 8, with a pond (its bed at 4) from x = 20. */
  const flat = () => {
    const grid = new Grid(undefined, null, VILLAGE_WATER_Y)
    for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) for (let y = 0; y < (x < 20 ? 8 : 4); y++) grid.set(x, y, z, GRASS)
    return grid
  }
  const air = { day: 1, rain: 0, snow: 0, storm: 0, white: 0, windV: 2 }
  const heard = () => {
    const [sounds, arounds]: [string[], Around[]] = [[], []]
    return { sounds, arounds, ears: new Ears((name) => sounds.push(name), (a) => arounds.push(a)) }
  }

  test('of a heap picked up at once each is heard, just after the one before, and soon all are', () => {
    const heap = Array.from({ length: 20 }, () => pickupIn(0))
    const at = heap.map((p) => p.lateMs)
    expect(at[0]).toBe(0)
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(30)
    expect(at.at(-1)!).toBeLessThan(1000)
    expect(heap.slice(1).every((p) => p.k < 1)).toBe(true)
    // One by one, each is heard at once, and in full.
    expect([2000, 2200, 2400].map(pickupIn)).toEqual([{ lateMs: 0, k: 1 }, { lateMs: 0, k: 1 }, { lateMs: 0, k: 1 }])
  })
  test('a foot falls on what is under it', () => {
    const grid = flat()
    grid.set(5, 7, 5, cellOf('wood'))
    grid.set(6, 8, 5, cellOf('stone', 'slab'))
    grid.set(8, 8, 5, cellOf('wheat'))
    expect(groundAt(grid, { x: 3.5, y: 8, z: 5.5 }, 0)).toBe('plant')
    expect(groundAt(grid, { x: 5.5, y: 8, z: 5.5 }, 0)).toBe('wood')
    expect(groundAt(grid, { x: 6.5, y: 8.5, z: 5.5 }, 0)).toBe('stone')
    expect(groundAt(grid, { x: 8.5, y: 8, z: 5.5 }, 0)).toBe('plant')
    expect(groundAt(grid, { x: 22.5, y: 5.8, z: 5.5 }, 0)).toBe('water')
    // What the ground of the town is, each told from the others; what is hard is wet in the rain, but not under a roof.
    const on = (cell: number, rain = 0) => (grid.set(10, 7, 10, cell), groundAt(grid, { x: 10.5, y: 8, z: 10.5 }, 0, rain))
    expect([cellOf('asphalt'), cellOf('concrete'), cellOf('gravel'), DRY_GRASS, SOIL, cellOf('sand'), cellOf('panel')].map((c) => on(c))).toEqual(['asphalt', 'stone', 'gravel', 'dry', 'earth', 'sand', 'metal'])
    expect([cellOf('asphalt'), cellOf('brick'), GRASS].map((c) => on(c, 0.5))).toEqual(['wet', 'wet', 'plant'])
    grid.set(10, 11, 10, cellOf('panel'))
    expect(on(cellOf('asphalt'), 0.5)).toBe('asphalt')
    // On a machine's deck; and in snow, but not under a roof.
    expect(groundAt(grid, { x: 3.5, y: 12, z: 5.5 }, 0)).toBe('metal')
    expect(groundAt(grid, { x: 5.5, y: 8, z: 5.5 }, 1)).toBe('snow')
    grid.set(5, 11, 5, cellOf('straw'))
    expect(groundAt(grid, { x: 5.5, y: 8, z: 5.5 }, 1)).toBe('wood')
    expect([stuffOf(cellOf('brick')), stuffOf(cellOf('pine')), stuffOf(cellOf('cannon'))]).toEqual(['stone', 'wood', 'metal'])
  })
  test('walking, a jump and its end, and into the water', () => {
    const grid = flat()
    const { sounds, ears } = heard()
    const me: Walker & { stride: number } = { x: 14, y: 8, z: 5.5, vy: 0, isGrounded: true, on: null, stride: 0 }
    const go = (s: number, dx: number, isJump = false, v = WALK.v) => {
      for (let t = 0; t < s; t += 0.02) {
        walk(me, dx, 0, isJump && t === 0, true, 0.02, grid, [], { gravity: 1, speed: 1 })
        if (dx) me.stride += 0.02 * 11
        ears.walked(me, Math.abs(dx) * v, !me.isGrounded, me.vy, grid, 0, 0)
      }
      return sounds.splice(0)
    }
    expect(go(1, 0)).toEqual([])
    const steps = go(1.2, 1)
    expect(steps.length).toBeGreaterThanOrEqual(3)
    expect(new Set(steps)).toEqual(new Set(['step-plant']))
    me.x = 14
    expect(new Set(go(1.2, 1, false, WALK.v * WALK.runTimes))).toEqual(new Set(['run-plant']))
    expect(go(1, 0, true)).toEqual(['jump-plant', 'land-plant'])
    const wet = go(3.5, 1)
    expect(wet.filter((s) => s === 'splash')).toHaveLength(1)
    expect(wet.at(-1)).toBe('step-water')
  })
  test('rain, water near, and machines that go', () => {
    const grid = flat()
    const at = { x: 10, y: 8, z: 10 }
    expect(waterNear(grid, at)).toEqual({ k: 0 })
    const shore = waterNear(grid, { x: 19, y: 8, z: 10 })
    expect(shore.k).toBeGreaterThan(0.7)
    expect(shore.at!.x).toBeGreaterThan(19)
    const { sounds, arounds, ears } = heard()
    const now = (over: Partial<typeof air>, machines: Parameters<Ears['turn']>[3] = []) => (ears.turn(1, at, grid, machines, [], { ...air, ...over }), arounds.at(-1)!)
    expect(now({})).toMatchObject({ rain: 0, wheels: 0 })
    expect(now({ rain: 1 })).toMatchObject({ rain: 1 })
    const walker = { x: 12, y: 8, z: 10, far: 0, goingS: 0.2, pieces: [[0, 0, 0, cellOf('leg')], [1, 0, 0, cellOf('wheel')]] as Piece[] }
    expect(now({}, [walker]).wheels).toBeGreaterThan(0.8)
    walker.far = 1.2
    now({}, [walker])
    expect(sounds.filter((s) => !s.startsWith('bird-'))).toEqual(['leg'])
    walker.goingS = 0
    walker.pieces.push([0, 1, 0, cellOf('propeller')])
    expect(now({}, [walker])).toMatchObject({ wheels: 0, propeller: 0 })
  })
  /** Ten hours of it, a second at a time: what is round the player, and each bird that calls, and when (s). */
  const hours = (over: Partial<typeof air>) => {
    const arounds: Around[] = []
    const birds: { name: string; s: number }[] = []
    let s = 0
    const grid = new Grid()
    const ears = new Ears((name) => name.startsWith('bird-') && birds.push({ name: name.slice(5), s }), (a) => arounds.push(a))
    for (; s < 36_000; s++) ears.turn(1, { x: 10, y: 8, z: 10 }, grid, [], [], { ...air, ...over })
    return { arounds, birds }
  }
  test('the wind and the birds come once in some minutes, never two together; the rain goes on', () => {
    const { arounds, birds } = hours({ windV: 6 })
    const winds = arounds.flatMap((a, i) => (a.wind && !arounds[i - 1]?.wind ? [i] : []))
    const all = [...winds, ...birds.map((b) => b.s)].sort((a, b) => a - b)
    expect(all.length).toBeGreaterThan(80)
    expect(all.length).toBeLessThan(205)
    expect(all[0]).toBeGreaterThan(170)
    for (let i = 1; i < all.length; i++) expect(all[i] - all[i - 1]).toBeGreaterThanOrEqual(178)
    // The wind is not heard for long.
    expect(arounds.filter((a) => a.wind).length).toBeLessThanOrEqual(winds.length * 12)
    expect(hours({ rain: 1, storm: 1 }).arounds.every((a) => a.rain === 1)).toBe(true)
  })
  test('a flock near is no louder than the rest: one bleat, in its turn', () => {
    const bleats: number[] = []
    let s = 0
    const ears = new Ears((name) => (name === 'sheep' || name.startsWith('bird-')) && bleats.push(s), () => {})
    const grid = new Grid()
    const flock = Array.from({ length: 12 }, (_, i) => ({ x: 8 + i / 2, y: 8, z: 12 }))
    for (; s < 36_000; s++) ears.turn(1, { x: 10, y: 8, z: 10 }, grid, [], flock, air)
    for (let i = 1; i < bleats.length; i++) expect(bleats[i] - bleats[i - 1]).toBeGreaterThanOrEqual(178)
  })
  test('many kinds of bird by day, owls alone by night, none at dusk or in the rain', () => {
    const day = hours({}).birds.map((b) => b.name)
    const night = hours({ day: 0 }).birds.map((b) => b.name)
    for (const [names, about] of [[day, DAY_BIRDS], [night, NIGHT_BIRDS]] as const) {
      expect(new Set(names)).toEqual(new Set(about))
      expect(names.some((n, i) => n === names[i - 1])).toBe(false)
    }
    expect(hours({ day: 0.3 }).birds).toEqual([])
    expect(hours({ rain: 1 }).birds).toEqual([])
  })
})

describe('stamina', () => {
  const after = (s: ReturnType<typeof rested>, gait: 'run' | 'stand', seconds: number) => {
    for (let i = 0; i < seconds * 50; i++) spend(s, gait, 0.02)
    return s
  }
  test('running uses it up, and rest brings back as much as there can be', () => {
    const s = rested()
    expect(after(s, 'run', 60).left).toBeGreaterThan(80)
    expect(canRun(s)).toBe(true)
    expect(after(s, 'run', 330).left).toBe(0)
    expect(canRun(s)).toBe(false)
    expect(after(s, 'stand', 70)).toMatchObject({ left: s.most, isTired: false })
    expect(s.most).toBeLessThan(STAMINA_MAX)
  })
  test('run out, one runs again only once some is back', () => {
    const s = after(rested(), 'run', 386)
    expect(canRun(after(s, 'stand', 13))).toBe(false)
    expect(canRun(after(s, 'stand', 1))).toBe(true)
  })
})

describe('shadows', () => {
  // (Santa Clara keeps eight hours behind in winter, seven in summer.)
  const winter = (h: number, m: number) => sunAt(Date.UTC(2026, 11, 21, h + 8, m))
  const summer = (h: number, m: number) => sunAt(Date.UTC(2026, 5, 21, h + 7, m))
  test('fall from the sun where it stands over the place', () => {
    // Its highest: 90° less the latitude, and the earth's tilt less or more; in the south.
    expect(winter(12, 6).height).toBeCloseTo(29.2, 0)
    expect(summer(13, 10).height).toBeCloseTo(76.1, 0)
    expect(winter(12, 6).azimuth).toBeCloseTo(180, -0.5)
    // It rises in the south-east in winter, and sets in the south-west; in summer, in the north-east and north-west.
    expect(winter(7, 18).height).toBeCloseTo(-0.8, 0)
    expect(winter(7, 18).azimuth).toBeCloseTo(119, -0.5)
    expect(winter(16, 54).azimuth).toBeCloseTo(241, -0.5)
    expect(summer(5, 48).azimuth).toBeCloseTo(60, -0.5)
  })
  test('go the way of the map: at noon, to the north', () => {
    const [x, y, z] = wayToSun({ height: 30, azimuth: 180 })
    expect(Math.hypot(x, y, z)).toBeCloseTo(1)
    expect(y).toBeCloseTo(0.5)
    const north = toWorld({ lat: MIDDLE.lat + 0.001, lon: MIDDLE.lon })
    const [dx, dz] = [north.x - PART_SIZE / 2, north.z - PART_SIZE / 2]
    expect((-x * dx - z * dz) / Math.hypot(x, z) / Math.hypot(dx, dz)).toBeCloseTo(1, 3)
  })
  test('are the sun’s alone: it gives no light once it has set, and the moon none before', () => {
    expect(sunlightAt(40)).toBe(1)
    expect(sunlightAt(-1)).toBe(0)
    expect(moonlightAt(0)).toBe(0)
    expect(moonlightAt(-8)).toBe(1)
    for (let h = -10; h < 60; h += 0.5) expect(Math.min(sunlightAt(h), moonlightAt(h))).toBe(0)
  })
  test('begin at a thing’s foot: on half a cube it stands half a cube lower', () => {
    const over = (...down: number[]) => (n: number) => down[n - 1] ?? 0
    const [half, whole, post] = [cellOf('dirt', 'slab'), cellOf('dirt'), cellOf('iron', 'pillar')]
    expect(sinkOf(cellOf('tree'), over(half, whole))).toBe(0.5)
    expect(sinkOf(cellOf('tree'), over(whole))).toBe(0)
    // A lamp goes down with all of its post.
    expect(sinkOf(cellOf('lamp'), over(post, post, half))).toBe(0.5)
    // A wall's own blocks stay as they are.
    expect(sinkOf(cellOf('glass'), over(half))).toBe(0)
  })
})
