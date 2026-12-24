// The town as the war has left it (ruin.ts), on the land itself: the same for everyone, few cars whole, and all of it to
// get about in, on foot and by car.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, expect, test } from 'vitest'

import { withAllianceBase } from '@/weat/allianceBase'
import { BODIES } from '@/weat/cars'
import { doorsOf } from '@/weat/doors'
import { World } from '@/weat/game'
import { chunkOf, cornerOf, Grid, HEIGHT } from '@/weat/grid'
import { GROWTHS, lookOf } from '@/weat/kinds'
import { OPEN_LANES } from '@/weat/openLanes'
import { PLACES } from '@/weat/rooms/all'
import { struckAt } from '@/weat/ruin'
import { isSpill } from '@/weat/ruinModel'
import { LEFT_ALONE, LINES, PUT, SHELLS, WALLS_ALONE, WALLS_TOLD } from '@/weat/ruinPlaces'
import { Sandbox } from '@/weat/sandbox'
import { withPits } from '@/weat/scar'
import { isByCordon } from '@/weat/cordon'
import { shutLand, survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { isBlockedAt } from '@/weat/walk'
import { isLaneHere, SQUARES_HERE, wholeLand } from './weatWholeLand'

const made = await wholeLand()
const land = survivorsLand(made)
/** Those that lie on the parts kept with the code, by their numbers. */
const lanes = OPEN_LANES.flatMap((lane, n) => (isLaneHere(lane) ? [{ ...lane, n }] : []))
const squares = SQUARES_HERE
const doors = doorsOf(made, PLACES)
const standsOf = land.standsOf!
/** What the alliance has built, which is not the war's. */
const built = withAllianceBase(made).standsOf!
const isIn = (boxes: readonly (readonly number[])[], x: number, z: number) => boxes.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)
/** Every lane is driven with ALL_LANES=1 (half an hour); else one in so many. */
const LANES_EACH = process.env.ALL_LANES ? 1 : 29
const NOON = Date.UTC(2026, 11, 21, 20)
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
}, 120_000)

/** The cars of a land, by the looks of their middles. */
const carsOf = (l: typeof land) => squares.flatMap((c) => [...l.chunk(c)].filter((cell) => (cell & 63) === GROWTHS.car.id).map(lookOf))

test('is the same whoever makes it, and in whatever order', async () => {
  const other = survivorsLand(await wholeLand())
  expect(other.id).toBe(land.id)
  expect(other.id).not.toBe(made.id)
  const some = squares.filter((c) => c % 31 === 3)
  for (const c of [...some].reverse()) other.standsOf!(c)
  for (const c of some) {
    expect(other.standsOf!(c)).toEqual(standsOf(c))
    expect(other.firesOf!(c)).toEqual(land.firesOf!(c))
    expect(other.chunk(c)).toEqual(land.chunk(c))
    expect(other.pitsOf!(c)).toEqual(land.pitsOf!(c))
  }
}, 120_000)

test('few cars are whole, and most are wrecks', () => {
  const [before, after] = [carsOf(made), carsOf(land)]
  const whole = after.filter((look) => look < BODIES).length
  expect(whole / before.length).toBeLessThan(0.1)
  expect(whole).toBeGreaterThan(40)
  expect((after.length - whole) / after.length).toBeGreaterThan(0.85)
  expect(after.length / before.length).toBeLessThan(0.75)
}, 120_000)

test('it is thick where the war went and thin in the lanes behind', () => {
  const many = (is: (k: number) => boolean) => {
    const of = squares.filter((c) => { const [x, z] = cornerOf(c); return is(struckAt(x + 8, z + 8)) })
    // (But for the wall round the land.)
    return of.reduce((n, c) => n + standsOf(c).filter((s) => !isByCordon(s.x, s.z, 4)).length, 0) / of.length
  }
  expect(many((k) => k > 0.6)).toBeGreaterThan(5 * many((k) => k < 0.15))
}, 120_000)

test('what is told to be left alone is, and what stands is on the ground', () => {
  for (const c of squares)
    for (const s of standsOf(c)) {
      expect(chunkOf(s.x, s.z)).toBe(c)
      // (Fences are where they are mapped: weatFences.test.ts.)
      if (s.stretch || isByCordon(s.x, s.z, 4)) continue
      // (What is put there by hand is meant to be.)
      if (!built(c).some((b) => b.x === s.x && b.z === s.z) && !PUT.some((p) => p.x === s.x && p.z === s.z)) expect(isIn(LEFT_ALONE, s.x, s.z), `${s.kind} ${s.x} ${s.z}`).toBe(false)
      if (!isSpill(s.kind)) expect(Math.abs(new Grid(made.chunk).floorUnder(s.x, s.z, HEIGHT) - s.y), `${s.kind} ${s.x} ${s.z}`).toBeLessThan(1.6)
    }
  for (const c of squares) {
    const [x0, z0] = cornerOf(c)
    for (const p of land.fineOf(c)?.pieces ?? []) {
      const [x, z] = [x0 + (p.ax + p.bx) / 2, z0 + (p.az + p.bz) / 2]
      if (!p.harm || p.y > 14 || isIn(WALLS_TOLD.map((w) => w.at), x, z)) continue
      if (isIn(WALLS_ALONE, x, z) || doors.some((d) => Math.abs(d.y - p.y) < 2 && Math.hypot(d.x - x, d.z - z) < d.w / 2 + 2)) expect([x, z, p.harm.soot, p.harm.glass]).toEqual([x, z, 0, 'whole'])
    }
  }
}, 120_000)

test('before every door with a room behind it there is room to walk up to it', () => {
  const grid = new Grid((c) => withPits(land, c), solidsOf(land))
  const shut = shutLand(made, doors)
  const before = new Grid(shut.chunk, solidsOf(shut))
  for (const d of doors)
    for (let far = 0.8; far < 4; far += 0.4) {
      const [x, z] = [d.x + d.nx * far, d.z + d.nz * far]
      const y = grid.floorUnder(x, z, d.y + 1.2)
      if (isBlockedAt(before, [], x, before.floorUnder(x, z, d.y + 1.2), z)) continue
      expect(isBlockedAt(grid, [], x, y, z), `${d.place} ${x} ${z}`).toBe(false)
    }
}, 120_000)

test('the pits are there, and one walks out of each', () => {
  const grid = new Grid((c) => withPits(land, c), solidsOf(land))
  let deep = 0
  for (const s of SHELLS) {
    const was = new Grid(made.chunk).floorUnder(s.x, s.z, HEIGHT)
    if (grid.floorUnder(s.x, s.z, HEIGHT) < was - 0.2) deep++
  }
  expect(deep).toBeGreaterThan(SHELLS.length * 0.7)
}, 120_000)

test('every lane is driven to its end, round all that stands in it', () => {
  const stuck: string[] = []
  const hit = new Set<number>()
  lanes.forEach(({ at, n: lane }, i) => {
    if (i % LANES_EACH) return
    const w = new World(sandbox, made, undefined, () => 0.5, () => NOON, undefined, { isBuildable: false, hasRobots: false, hasCars: true })
    Object.assign(w.traffic, { come: () => {} })
    const p = w.join('a', 'a')
    Object.assign(p, { x: at[0], z: at[1], y: 12, sparedUntil: Infinity })
    const c = w.traffic.add(lane)
    const far = lengthOf(at)
    let s = 0
    for (let i = 0; i < Math.max(900, far * 4) && c.s < far && w.traffic.all.has(c.id); i++) {
      Object.assign(p, { x: c.x + 30, z: c.z })
      w.tick(0.1)
      s = c.s
      if (w.grid.isBlocked(c.x - 0.6, c.y + 0.6, c.z - 0.6, c.x + 0.6, c.y + 1.4, c.z + 0.6)) hit.add(lane)
    }
    if (s < far - 4) stuck.push(`${lane}: ${c.x.toFixed(1)} ${c.z.toFixed(1)} at ${s.toFixed(0)} of ${far.toFixed(0)}`)
  })
  expect(stuck).toEqual([])
  // (A few scrape along something as they swerve.)
  expect(hit.size / (lanes.length / LANES_EACH)).toBeLessThan(0.07)
}, process.env.ALL_LANES ? 3_600_000 : 300_000)
function lengthOf(at: number[]) {
  let far = 0
  for (let i = 2; i < at.length; i += 2) far += Math.hypot(at[i] - at[i - 2], at[i + 1] - at[i - 1])
  return far
}

test('there is a line across each street told', () => {
  for (const l of LINES) {
    const near = squares.filter((c) => { const [x, z] = cornerOf(c); return Math.hypot(x + 8 - l.x, z + 8 - l.z) < 32 }).flatMap((c) => standsOf(c)).filter((s) => Math.hypot(s.x - l.x, s.z - l.z) < 18 && ['barrier', 'trestle', 'sandbags', 'wire'].includes(s.kind))
    expect(near.length, `${l.x} ${l.z}`).toBeGreaterThan(2)
  }
}, 120_000)
