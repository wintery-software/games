// Fences and walls along a line (fences.ts): whole from end to end, as they look and as they are in the way; and robots go
// round them.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, expect, test } from 'vitest'

import { drive, DRIVE, type Driven } from '@/weat/driving'
import { FENCE_LINES } from '@/weat/allianceBase'
import { isByCordon } from '@/weat/cordon'
import { isOldFence, stretchesAlong } from '@/weat/fences'
import FENCES from '@/weat/fences.json'
import { World } from '@/weat/game'
import { chunkOf, CHUNK, Grid, HEIGHT, isLand } from '@/weat/grid'
import type { Stand } from '@/weat/ruin'
import { Sandbox } from '@/weat/sandbox'
import { survivorsLand } from '@/weat/shut'
import { MUZZLE_H } from '@/weat/shot'
import { metAt, solidsOf } from '@/weat/solids'
import { isBlockedAt } from '@/weat/walk'
import { isHere, wholeLand } from './weatWholeLand'

const made = await wholeLand()
const land = survivorsLand(made)
const grid = new Grid(land.chunk, solidsOf(land))
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
}, 120_000)

type Line = readonly (readonly [x: number, z: number])[]
const pairs = (l: number[]): Line => Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2], l[i * 2 + 1]] as const)
const LINES = [...FENCES.fences.map((l) => ['railing', pairs(l)] as const), ...FENCES.walls.map((l) => ['lowWall', pairs(l)] as const), ...FENCE_LINES]
const SQUARES = new Set(LINES.flatMap(([, l]) => l.slice(1).flatMap(([x, z], i) => {
  const [a, b] = l[i]
  const n = Math.ceil(Math.hypot(x - a, z - b))
  // (One may end on the land's very edge.)
  return Array.from({ length: n + 1 }, (_, k) => [Math.floor(a + ((x - a) * k) / n), Math.floor(b + ((z - b) * k) / n)] as const).filter((at) => isLand(...at) && isHere(...at)).map((at) => chunkOf(...at))
})))
const stretches = [...SQUARES].flatMap((c) => land.standsOf!(c).filter((s) => s.stretch)) as Extract<Stand, { stretch: object }>[]
/** The left and the right end of one: where it is, and how high. */
const endsOf = (s: (typeof stretches)[number]) => [-1, 1].map((k, i) => ({ x: s.x + (Math.cos(s.turn) * s.stretch.l * k) / 2, z: s.z - (Math.sin(s.turn) * s.stretch.l * k) / 2, y: s.y + s.stretch.rise[i] }))

test('each stretch begins where the last one ends, but for the ends of the line', () => {
  const ends = stretches.flatMap((s) => endsOf(s).map((e, i) => ({ ...e, isEnd: i ? s.stretch.isLast : s.stretch.isFirst })))
  const key = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`
  const by = Map.groupBy(ends, (e) => key(e.x, e.z))
  const loose = ends.filter((e) => {
    // (One that goes on into a part that is not kept with the code ends with the land, and one that meets the wall round the land with that.)
    if (e.isEnd || !isHere(e.x, e.z, 3) || isByCordon(e.x, e.z, 12)) return false
    const near = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((k) => by.get(key(e.x + i, e.z + k)) ?? []))
    return !near.some((o) => o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 0.02)
  })
  expect(loose).toEqual([])
  // (Every line is as long as it was told.)
  const long = LINES.flatMap(([, l]) => l.slice(1).flatMap(([x, z], i) => {
    const [far, n] = [Math.hypot(x - l[i][0], z - l[i][1]), 100]
    return Array.from({ length: n }, (_, k) => (isHere(l[i][0] + ((x - l[i][0]) * (k + 0.5)) / n, l[i][1] + ((z - l[i][1]) * (k + 0.5)) / n) ? far / n : 0))
  })).reduce((sum, far) => sum + far, 0)
  expect(stretches.reduce((n, s) => n + s.stretch.l, 0)).toBeGreaterThan(long * 0.995)
})

test('nothing is left of what the cells had for them', () => {
  for (const c of SQUARES) {
    const cells = land.chunk(c)
    for (let i = 0; i < cells.length; i++) if (i % HEIGHT < HEIGHT - 1 && isOldFence(cells[i])) expect(isOldFence(cells[i + 1]) || !cells[i - 1], `${c} ${i}`).toBe(false)
  }
})

test('there is no getting through one, anywhere along it, but by its ends', () => {
  const open: string[] = []
  for (const s of stretches) {
    if (s.kind === 'lowWall') continue
    const n = Math.ceil(s.stretch.l / 0.2)
    for (let k = 0; k <= n; k++) {
      const u = (k / n - 0.5) * s.stretch.l
      const [x, z] = [s.x + Math.cos(s.turn) * u, s.z - Math.sin(s.turn) * u]
      const y = s.y + Math.max(...s.stretch.rise)
      if (!isBlockedAt(grid, [], x, y + 0.05, z)) open.push(`${s.kind} ${x.toFixed(1)} ${z.toFixed(1)}`)
    }
  }
  expect(open).toEqual([])
})

test('a car at its fastest is stopped by one, at any slant', () => {
  const flat = new Grid(() => {
    const cells = new Uint16Array(CHUNK * CHUNK * HEIGHT)
    for (let i = 0; i < cells.length; i += HEIGHT) cells[i] = 14 | (1 << 11)
    return cells
  }, solidsOf({ isFine: () => false, standsOf: (c: number) => stretchesAlong('railing', [[20, 60], [100, 60]], () => ({ y: 1, under: [60, 0, 60] })).filter((s) => chunkOf(s.x, s.z) === c) } as never))
  for (let off = 0; off <= 1.2; off += 0.2) {
    const facing = off
    const c: Driven = { x: 60 - Math.sin(facing) * 12, y: 1, z: 60 - Math.cos(facing) * 12, facing, tilt: 0, v: DRIVE.v, steer: 0 }
    for (let t = 0; t < 3; t += 0.05) drive(c, 0, { gas: 1, steer: 0, isBraking: false }, 1, 0.05, flat, [])
    expect(c.z, `${off}`).toBeLessThan(60)
  }
})

test('a robot goes round the end of one to whoever is behind it, and strikes no one through it', () => {
  const world = new World(sandbox, made, undefined, Math.random, () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: true, hasCars: false })
  Object.assign(world.horde, { come: () => {} })
  // The lot by the long slanted fence whose south end is open: two cells from it, either side.
  const at = (u: number, side: number) => ({ x: 442.4 + 0.283 * u + 0.959 * side, z: 107.6 - 0.959 * u + 0.283 * side })
  const [a, b] = [at(9, 1.2), at(9, -1.2)]
  const y = (p: { x: number; z: number }) => grid.floorUnder(p.x, p.z, 25)
  const p = world.join('a', 'a')
  Object.assign(p, { ...a, y: y(a), gender: 'female', isNew: false, isComing: false, sparedUntil: 0 })
  p.fallFrom = p.y
  const z = world.horde.add('patrol' as never, b.x, y(b), b.z)
  // (It has seen them through the bars.)
  z.prey = 'a'
  let [south, harmedAt] = [0, 0]
  const { health } = p
  for (let t = 0; t < 30 && !harmedAt; t += 0.1) {
    world.tick(0.1)
    south = Math.max(south, z.z)
    if (p.health < health) harmedAt = t
  }
  expect(south).toBeGreaterThan(107)
  expect(harmedAt).toBeGreaterThan(3)
}, 60_000)

test('one sees and shoots between its bars, and no wall lets either through', () => {
  for (const s of stretches) {
    const [nx, nz] = [Math.sin(s.turn), Math.cos(s.turn)]
    const [low, high] = [Math.min(...s.stretch.rise), Math.max(...s.stretch.rise)]
    // (A gate drawn aside behind it is another thing.)
    const across = (up: number) => solidsOf(land).at(Math.floor(s.x), Math.floor(s.z)).filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < s.stretch.l && Math.abs(Math.sin(Math.atan2(o.sin, o.cos) + s.turn)) < 1e-3).map((o) => metAt(o, { x: s.x - nx, y: s.y + up, z: s.z - nz, dx: nx, dz: nz, rise: 0 })).some((far) => far < 1.5)
    if (s.kind === 'lowWall') expect(across(low + 0.5), `${s.x} ${s.z}`).toBe(true)
    else expect(across(high + MUZZLE_H), `${s.kind} ${s.x} ${s.z}`).toBe(false)
    if (s.kind === 'campFence') expect(across(low + 0.5), `${s.x} ${s.z}`).toBe(true)
  }
})
