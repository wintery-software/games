import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import * as T from 'three'
import { beforeEach, describe, expect, it } from 'vitest'

import { buildChunk } from '@/weat/chunk'
import { chunkOf, columnAt, columnOf, Grid, HEIGHT } from '@/weat/grid'
import { cellOf, heightOf } from '@/weat/kinds'
import { LAND_URL, readLand } from '@/weat/land'
import { Builder } from '@/weat/model'
import { lookOfStand, type StandKind } from '@/weat/ruinModel'
import { isUnderRoof, type Shelter, shelterOf } from '@/weat/shelter'
import { survivorsLand } from '@/weat/shut'
import { buildingAt, isUnder, outsideOf, Veil, wayAt } from '@/weat/veil'
import { WALK } from '@/weat/walk'

const GROUND_Y = 13
const toCamera = new T.Vector3(1, 0.816, 1).normalize()
const right = new T.Vector3(1, 0, -1).normalize()

const shelterAt = (kind: StandKind, x: number, z: number, turn: number) => {
  const b = new Builder(0.5)
  b.in(x, GROUND_Y, z, turn, () => lookOfStand(kind).draw(b))
  return shelterOf(b.corners, { x, y: GROUND_Y, z })
}

describe('what one stands in', () => {
  it('is known by its shape, whichever way it is turned', () => {
    for (const turn of [0, 0.4, 1.2, 2.9, 4]) {
      const tent = shelterAt('tent', 100, 100, turn)!
      const at = (u: number, v: number, y = GROUND_Y) => isUnderRoof(tent, { x: 100 + u * Math.cos(turn) + v * Math.sin(turn), y, z: 100 - u * Math.sin(turn) + v * Math.cos(turn) })
      expect([at(0, 0), at(1.5, 1.8), at(-1.5, -2)]).toEqual([true, true, true])
      // (Before it, beside it, and on its roof.)
      expect([at(0, 3.2), at(2.8, 0), at(0, 0, GROUND_Y + 2.6)]).toEqual([false, false, false])
    }
  })
  it('is nothing with no room under it, nor what only reaches over', () => {
    for (const kind of ['barrier', 'block', 'sandbags', 'crates', 'trestle'] as const) expect(shelterAt(kind, 100, 100, 0)).toBeNull()
    for (const kind of ['signal', 'lamp', 'pole'] as const) {
      const it = shelterAt(kind, 100, 100, 0)
      for (let v = 0; v < 9; v += 0.25) expect(!!it && isUnderRoof(it, { x: 100, y: GROUND_Y, z: 100 + v })).toBe(false)
    }
  })
})

describe('what hides the player', () => {
  let grid: Grid
  let veil: Veil
  const topAt = (x: number, z: number) => grid.floorUnder(x + 0.5, z + 0.5, HEIGHT)
  /** Two storeys from (110, 110) to (120, 120), and a house by itself from (130, 104). */
  beforeEach(() => {
    grid = new Grid()
    veil = new Veil(toCamera.clone())
    for (let x = 90; x < 150; x++) for (let z = 90; z < 150; z++) for (let y = 0; y < GROUND_Y; y++) grid.set(x, y, z, cellOf('dirt'))
    for (let x = 110; x < 120; x++)
      for (let z = 110; z < 120; z++)
        for (let y = GROUND_Y; y < 20; y++) {
          const isWall = x === 110 || z === 110 || x === 119 || z === 119
          if (isWall || y === 16 || y === 19) grid.set(x, y, z, cellOf('brick'))
        }
    for (let x = 130; x < 134; x++) for (let z = 104; z < 108; z++) for (let y = GROUND_Y; y < 18; y++) grid.set(x, y, z, cellOf('wood'))
  })
  const stand = (x: number, y: number, z: number, s = 1, crowns: Parameters<typeof isUnder>[0][] = [], shelters: Shelter[] = [], dt = 0.05) => {
    for (let t = 0; t < s; t += dt) veil.move(dt, 10, { x, y, z, isGrounded: true }, right, grid, topAt, () => crowns, () => shelters)
  }
  /** The floor and the ceiling, once they are where they are to be. */
  const storey = () => {
    const { veilFloor, veilFloorK, veilCeiling, veilCeilingK } = veil.uniforms
    expect([veilFloorK.value.x, veilCeilingK.value.x]).toEqual([1, 1])
    return [veilFloor.value.x, veilCeiling.value.x]
  }
  const built = () => veil.uniforms.veilBuilt.value.filter((b) => b.x > 0)
  const faces = (way: 'up' | 'side') => {
    const n = veil.caps.geometry.getAttribute('normal')
    return Array.from({ length: n.count / 6 }, (_, i) => n.getY(i * 6)).filter((y) => (way === 'up' ? y === 1 : y === 0)).length
  }

  it('is all of a building, and none of the next', () => {
    const { columns, foot } = buildingAt(topAt, 110, 114, GROUND_Y + 1.6, { x: 108, z: 112 })
    expect(columns).toHaveLength(100)
    expect(foot).toBe(GROUND_Y)
  })
  it('is seen through while they are behind it, and whole again after', () => {
    stand(108.5, GROUND_Y, 108.5)
    expect(built()).toHaveLength(1)
    expect(built()[0].x).toBe(1)
    expect(built()[0].z).toBe(0)
    // The tops of the walls, all round.
    expect(faces('up')).toBe(36)
    stand(100.5, GROUND_Y, 140.5, 2)
    expect(veil.isOn).toBe(false)
  })
  it('depends on where the camera is', () => {
    stand(121.5, GROUND_Y, 121.5)
    const back = new Veil(toCamera.clone().multiply(new T.Vector3(-1, 1, -1)))
    veil = back
    stand(121.5, GROUND_Y, 121.5)
  })
  it('knows the player is inside, and how high their storey is', () => {
    stand(114.5, GROUND_Y, 114.5)
    expect(built()[0].z).toBe(1)
    expect(storey()).toEqual([GROUND_Y, 16])
    // (Upstairs.)
    stand(114.5, 17, 114.5, 2)
    expect(storey()).toEqual([17, 19])
  })
  it('closes the ground that stands against it', () => {
    // (Higher than the building's foot, on one side.)
    for (let x = 112; x < 118; x++) grid.set(x, GROUND_Y, 109, cellOf('dirt'))
    stand(108.5, GROUND_Y, 108.5)
    expect(faces('side')).toBe(6)
  })
  it('is found again as it is built on', () => {
    stand(108.5, GROUND_Y, 108.5)
    for (let z = 112; z < 115; z++) for (let y = GROUND_Y; y < 18; y++) grid.set(120, y, z, cellOf('brick'))
    veil.touch()
    stand(108.5, GROUND_Y, 108.5, 0.1)
    expect(built()).toHaveLength(1)
    // (Without closing first.)
    expect(built()[0].x).toBe(1)
    expect(faces('up')).toBe(39)
  })
  it('is a tree too', () => {
    const crown = { at: new T.Vector3(103, 17, 103), r: 2, up: 2 }
    stand(100, GROUND_Y, 100, 1, [crown])
    expect(veil.uniforms.veilTreesK.value.filter((k) => k === 1)).toHaveLength(1)
    expect(built()).toHaveLength(0)
    expect(isUnder(crown, { x: 106, y: GROUND_Y, z: 106 }, toCamera)).toBe(false)
  })
  it('is what they stand in, opened while they are in it', () => {
    const tent = shelterAt('tent', 100, 100, 0.4)!
    stand(100, GROUND_Y, 100, 1, [], [tent])
    expect(veil.uniforms.veilOpenedK.value).toEqual([1, 0])
    expect(veil.isIn(chunkOf(100, 100))).toBe(true)
    // (Behind it they are only outlined.)
    stand(94, GROUND_Y, 94, 2, [], [tent])
    expect(veil.isOn).toBe(false)
  })
  it('is not the ground round a pit, nor a building past it that hides nothing', () => {
    for (let x = 104; x < 107; x++) for (let z = 124; z < 127; z++) for (let y = GROUND_Y - 2; y < GROUND_Y; y++) grid.set(x, y, z, 0)
    // (Paved, as what is dug through first may be.)
    for (let x = 90; x < 150; x++) for (let z = 90; z < 150; z++) if (grid.get(x, GROUND_Y - 1, z)) grid.set(x, GROUND_Y - 1, z, cellOf('brick'))
    const inPit = (x: number, z: number) => {
      for (let t = 0; t < 1; t += 0.05) veil.move(0.05, 10, { x, y: GROUND_Y - 2, z, isGrounded: true }, right, grid, topAt, () => [], () => [], GROUND_Y)
    }
    inPit(106.5, 126.5)
    expect(built()).toHaveLength(0)
    // (One that does hide them is still seen through, and by itself.)
    for (let y = GROUND_Y - 2; y < GROUND_Y; y++) grid.set(108, y, 108, 0)
    inPit(108.5, 108.5)
    expect(built()).toHaveLength(1)
    expect(built()[0].y).toBe(GROUND_Y)
  })
  it('is what is over a way under the ground, and before it: not a hole dug there', () => {
    // From x 100 to 105 and z 96 to 140, four deep, with a roof on it but from z 120 to 126.
    const paved = cellOf('concrete') | (1 << 11)
    for (let x = 100; x < 105; x++)
      for (let z = 96; z < 140; z++) {
        grid.set(x, GROUND_Y - 5, z, paved)
        for (let y = GROUND_Y - 4; y < (z >= 120 && z < 126 ? GROUND_Y : GROUND_Y - 1); y++) grid.set(x, y, z, 0)
      }
    const inWay = (x: number, z: number, s = 1) => {
      for (let t = 0; t < s; t += 0.05) veil.move(0.05, 10, { x, y: GROUND_Y - 4, z, isGrounded: true }, right, grid, topAt, () => [], () => [], GROUND_Y)
    }
    const { wayK } = veil.uniforms
    inWay(102.5, 110.5)
    expect(wayK.value).toBe(1)
    const way = wayAt(grid, { x: 102.5, z: 110.5 }, GROUND_Y - 4, GROUND_Y)
    // All of it that is near, as high as its roof, or as the ground where it has none; and nothing beside it.
    expect(way.size).toBe(5 * 44)
    expect(way.get(columnOf(102, 110))).toEqual({ floor: GROUND_Y - 4, top: GROUND_Y - 1, isOpen: false })
    expect(way.get(columnOf(102, 123))).toEqual({ floor: GROUND_Y - 4, top: GROUND_Y, isOpen: true })
    // A lamp on the ground before it goes with the ground; one behind it stays.
    expect([veil.leftAt(107, GROUND_Y + 0.5, 113), veil.leftAt(98, GROUND_Y + 0.5, 110)]).toEqual([0, 1])
    // On along it, under the open sky too, and however the camera turns, it is the same.
    const outside = veil.outside.geometry
    inWay(102.5, 113.5, 0.1)
    expect([wayK.value, veil.outside.geometry === outside]).toEqual([1, true])
    inWay(102.5, 123.5)
    expect(wayK.value).toBe(1)
    // (One dug by hand.)
    for (let z = 96; z < 140; z++) for (let x = 100; x < 105; x++) grid.set(x, GROUND_Y - 5, z, cellOf('stone'))
    veil.touch()
    inWay(102.5, 110.5, 3)
    expect(wayK.value).toBe(0)
  })
  it('knows where the room in a way begins, from wherever it is looked at, and leaves out what is on its walls', () => {
    // A passage with a corner, a step and a part under the open sky.
    const rooms: Parameters<typeof outsideOf>[0] = new Map([...Array(12).keys()].flatMap((i) => [0, 1, 2].map((j) => (i < 8 ? [100 + i, 100 + j] : [105 + j, 95 + i])).map(([x, z]) => [columnOf(x, z), { floor: i > 3 ? 8.5 : 8, top: i > 5 ? 13 : 11, isOpen: i > 5 }] as const)))
    const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(outsideOf(rooms), 3))
    const outside = new T.Mesh(g, new T.MeshBasicMaterial())
    outside.updateMatrixWorld()
    const isRoom = (p: T.Vector3) => {
      const room = rooms.get(columnOf(Math.floor(p.x), Math.floor(p.z)))
      // (Or in the way's own floor, a step higher.)
      return !!room && p.y < room.top
    }
    let met = 0
    for (let turn = 0.1; turn < 6.2; turn += 0.7) {
      const d = new T.Vector3(Math.cos(turn) * 0.866, 0.5, Math.sin(turn) * 0.866)
      for (const i of rooms.keys()) {
        // From the middle of the floor out to the camera: the last of the room on the way is where it is met from there.
        const [x, z] = [columnAt(i)[0] + 0.5, columnAt(i)[1] + 0.5]
        const inner = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => rooms.has(columnOf(Math.floor(x) + a, Math.floor(z) + b)))
        if (!inner) continue
        const from = new T.Vector3(x, rooms.get(i)!.floor + 0.05, z)
        const eye = from.clone().addScaledVector(d, 60)
        const hits = new T.Raycaster(eye, d.clone().negate(), 0, 59.99).intersectObject(outside)
        expect(hits.length).toBeGreaterThan(0)
        const s = 60 - hits.at(-1)!.distance
        // It is in the room there, and all the way from it to the floor.
        for (let k = 0.05; k < s; k += 0.05) expect(isRoom(from.clone().addScaledVector(d, k))).toBe(true)
        met++
      }
    }
    expect(met).toBeGreaterThan(50)
  })
  it('comes by and by, and stays, on the way through a passage and out under the sky, as the camera turns', () => {
    const paved = cellOf('concrete') | (1 << 11)
    for (let x = 100; x < 105; x++)
      for (let z = 96; z < 140; z++) {
        grid.set(x, GROUND_Y - 5, z, paved)
        for (let y = GROUND_Y - 4; y < (z >= 116 && z < 126 ? GROUND_Y : GROUND_Y - 1); y++) grid.set(x, y, z, 0)
      }
    const way = toCamera.clone()
    veil = new Veil(way)
    const { wayK } = veil.uniforms
    let [was, most, turned] = [0, 0, 0]
    for (let i = 0; i < 900; i++) {
      const z = 100.5 + Math.abs(((i * WALK.v) / 60) % 70 - 35)
      if (i > 300 && i < 500) way.applyAxisAngle(new T.Vector3(0, 1, 0), 0.01), turned++
      veil.move(1 / 60, 10, { x: 102.5, y: GROUND_Y - 4, z, isGrounded: true }, right, grid, topAt, () => [], () => [], GROUND_Y)
      most = Math.max(most, Math.abs(wayK.value - was))
      if (i > 60) expect(wayK.value).toBe(1)
      was = wayK.value
    }
    expect(turned).toBeGreaterThan(100)
    expect(most).toBeLessThan(0.2)
  })
  it('knows the player is inside on the stairs up through a floor', () => {
    // (No roof over them there, and the stairs no higher than their knees.)
    for (let x = 112; x < 118; x++) for (const z of [114, 115]) for (let y = 16; y < 20; y++) grid.set(x, y, z, 0)
    stand(114.5, 15, 114.5)
    expect(built()).toHaveLength(1)
    expect(built()[0].z).toBe(1)
  })
  it('closes walls alone, and no floor cut through its middle from the stairs', () => {
    for (let x = 112; x < 118; x++) for (const z of [114, 115]) for (let y = 16; y < 20; y++) grid.set(x, y, z, 0)
    stand(114.5, 16.5, 114.5)
    const at = veil.caps.geometry.getAttribute('position')
    const n = veil.caps.geometry.getAttribute('normal')
    const inner = Array.from({ length: at.count / 6 }, (_, i) => i * 6).filter((i) => n.getY(i) === 1 && at.getX(i) >= 111 && at.getX(i) < 119 && at.getZ(i) >= 111 && at.getZ(i) < 119)
    expect(built()[0].z).toBe(1)
    expect(inner).toEqual([])
  })
  it('takes a storey away, or gives it back, by and by', () => {
    stand(114.5, GROUND_Y, 114.5)
    const { veilCeiling, veilCeilingK } = veil.uniforms
    /** How far the floor of the storey over them is gone: its top, as the shader has it. */
    const gone = () => [0, 1, 2, 3].reduce((sum, i) => sum + (17 > veilCeiling.value.getComponent(i) ? veilCeilingK.value.getComponent(i) : 0), 0)
    for (const [y, end] of [[17, 0], [GROUND_Y, 1]]) {
      let [was, most] = [gone(), 0]
      expect(was).toBeCloseTo(1 - end)
      for (let i = 0; i < 120; i++) {
        stand(114.5, y, 114.5, 1 / 60, [], [], 1 / 60)
        most = Math.max(most, Math.abs(gone() - was))
        was = gone()
      }
      expect(was).toBeCloseTo(end)
      expect(most).toBeLessThan(0.2)
    }
  })
  it('is drawn with the squares of what is seen through alone, all of them', () => {
    stand(108.5, GROUND_Y, 108.5, 3)
    const seen = built().length
    expect(seen).toBeGreaterThan(0)
    for (let x = 110; x < 120; x++) for (let z = 110; z < 120; z++) expect(veil.isIn(chunkOf(x, z))).toBe(true)
    expect(veil.isIn(chunkOf(180, 180))).toBe(false)
  })
  it('opens within a step or two', () => {
    stand(108.5, GROUND_Y, 108.5, 1.5 / WALK.v)
    expect(built()[0].x).toBeGreaterThan(0.8)
    expect(heightOf(grid.get(112, GROUND_Y, 110))).toBe(1)
  })
})

it('tells what stands on a roof from the building, for it to go altogether as that is seen through', () => {
  const land = survivorsLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`)))))
  const grid = new Grid(land.chunk)
  // (Over the flats by Coleman Avenue, with their rows of condensers.)
  const c = chunkOf(560, 415)
  const { land: drawn } = buildChunk(grid, c, land.linesOf(c), land.fineOf(c), { all: land.tones, trims: land.trims }, null, [], land.grimeOf!(c))
  const [at, soil] = [drawn.getAttribute('position'), drawn.getAttribute('soil')]
  const on = Array.from({ length: at.count }, (_, i) => i).filter((i) => soil.getZ(i) === 1)
  expect(on.length).toBeGreaterThan(20 * 5)
  expect(on.length).toBeLessThan(at.count / 2)
  for (const i of on) expect(at.getY(i)).toBeGreaterThan(grid.floorUnder(at.getX(i), at.getZ(i), HEIGHT) - 0.8)
})
