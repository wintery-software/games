// Razor wire (ruinModel.ts `isWire`): whoever is on foot gets through it, slowly and cut by it as long as they are in it;
// robots too. To all else it is in the way.

import { expect, test } from 'vitest'

import { lookOf } from '@/weat/look'
import { effectOf, withWire } from '@/weat/effectKinds'
import { World } from '@/weat/game'
import { HEIGHT, SQUARES } from '@/weat/grid'
import type { News } from '@/weat/net'
import { NOTHING } from '@/weat/play'
import { groundAt } from '@/weat/rising'
import { survivorsLand } from '@/weat/shut'
import { pace } from '@/weat/stats'
import { floorAt, isBlockedAt, isInWire, WALK, walk, type Walker } from '@/weat/walk'
import { isHere, wholeLand } from './weatWholeLand'

const made = await wholeLand()
const land = survivorsLand(made)
const rolls = Array.from({ length: SQUARES }, (_, c) => land.standsOf!(c)).flat().filter((s) => s.kind === 'wire' && isHere(s.x, s.z))
const none = { start: () => ({ asks: [], error: null }), step: () => ({ asks: [], error: null }), end: () => {} } as never
const make = () => new World(none, made, undefined, () => 0.5, () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: false })

const { grid } = make()
/** So far (m) before the middle of a roll, across it. */
const before = (s: (typeof rolls)[number], far: number) => {
  const [x, z] = [s.x + Math.sin(s.turn) * far, s.z + Math.cos(s.turn) * far]
  return { x, z, y: floorAt(grid, [], x, z, s.y + 0.6).y }
}
/** One with level, open ground to both sides. */
const roll = rolls.find((s) => [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].every((far) => { const p = before(s, far); return Math.abs(p.y - s.y) < 0.05 && !isBlockedAt(grid, [], p.x, p.y, p.z) }))!

function run(w: World, s: number) {
  const news: News[] = []
  for (let i = 0; i < s * 10; i++) w.tick(0.1), news.push(...w.drain().all.news)
  return news
}
function put(w: World, far: number) {
  const p = w.players.get('a') ?? w.join('a', '甲')
  return Object.assign(p, before(roll, far), { sparedUntil: 0, isComing: false, gender: 'female' as const, look: lookOf('a') })
}

test('there is wire about, of which one stands on none, and which is in the way of all but those on foot', () => {
  expect(rolls.length).toBeGreaterThan(30)
  expect(roll).toBeDefined()
  for (const s of rolls) {
    const { x, z } = before(s, 0)
    expect(grid.isBlocked(x - 0.2, s.y + 0.1, z - 0.2, x + 0.2, s.y + 1.5, z + 0.2), `${x} ${z}`).toBe(true)
    expect(grid.floorUnder(x, z, HEIGHT), `${x} ${z}`).toBeLessThan(s.y + 0.6)
    expect(isInWire(grid, { x, y: s.y, z })).toBe(true)
    // (No one comes to life in it.)
    expect(groundAt(grid, x, z)).toBeNull()
  }
})

test('one walks through a roll of it in some two seconds, however fast one comes, and jumps over none', () => {
  for (const isJump of [false, true]) {
    const me: Walker = { ...before(roll, -2), vy: 0, isGrounded: true, on: null }
    const [dx, dz] = [Math.sin(roll.turn), Math.cos(roll.turn)]
    let inS = 0
    for (let t = 0; t < 10 && Math.hypot(me.x - before(roll, -2).x, me.z - before(roll, -2).z) < 4; t += 1 / 60) {
      const isIn = isInWire(grid, me)
      if (isIn) inS += 1 / 60
      walk(me, dx, dz, isJump, true, 1 / 60, grid, [], { gravity: 1, speed: (isIn ? 1 : WALK.runTimes) * pace({ ...NOTHING, effects: withWire({}, isIn) }).value })
    }
    expect(Math.hypot(me.x - before(roll, 2).x, me.z - before(roll, 2).z)).toBeLessThan(0.3)
    expect(inS).toBeGreaterThan(1.2)
    expect(inS).toBeLessThan(2.6)
  }
})

test('it cuts as long as one is in it, and no longer; a while of it does not kill', () => {
  const w = make()
  const p = put(w, 0)
  const most = p.health
  const news = run(w, 3)
  expect(p.effects).toHaveProperty('wire', null)
  expect(most - p.health).toBeCloseTo(-effectOf('wire').health! * 3, -1)
  expect(news.filter((n) => n.t === 'hurt').length).toBe(4)
  put(w, 2)
  run(w, 0.1)
  const { health } = p
  expect(p.effects).not.toHaveProperty('wire')
  run(w, 3)
  expect(p.health).toBe(health)
})

test('stood in to the end, it is what one died of', () => {
  const w = make()
  const p = put(w, 0)
  const died = run(w, 20).find((n) => n.t === 'died')
  expect(died).toMatchObject({ id: 'a', cause: { what: 'effect', effect: 'wire' } })
  expect(p.effects).toEqual({})
})

test('it does nothing to one just up again', () => {
  const w = make()
  const p = put(w, 0)
  p.effects = { proof: 5 }
  const { health } = p
  run(w, 4)
  expect(p.health).toBe(health)
  expect(p.effects).not.toHaveProperty('wire')
  run(w, 3)
  expect(p.health).toBeLessThan(health)
})

test('the world lets one walk in and out of it', () => {
  const w = make()
  const p = put(w, -1)
  for (let far = -1; far <= 1; far += 0.1) {
    const at = before(roll, far)
    w.hear('a', { t: 'me', ...at, facing: 0, isMoving: true })
    expect(p.x).toBeCloseTo(at.x)
    w.tick(0.1)
  }
})

test('robots come through it after one, slower, and are cut as well', () => {
  const w = make()
  Object.assign(w.rules, { hasRobots: true })
  Object.assign(w.horde, { come: () => {} })
  const p = put(w, 3)
  p.isSafe = true
  const at = before(roll, -1.5)
  const z = w.horde.add('humanoid', at.x, at.y, at.z)
  z.facing = roll.turn
  const was = z.health
  let inS = 0
  for (let i = 0; i < 150 && Math.hypot(z.x - p.x, z.z - p.z) > 1.2; i++) w.tick(0.1), grid.hasWire(z.x - 0.24, z.y, z.z - 0.24, z.x + 0.24, z.y + 1.7, z.z + 0.24) && (inS += 0.1)
  expect(Math.hypot(z.x - p.x, z.z - p.z)).toBeLessThan(1.2)
  expect(inS).toBeGreaterThan(2)
  expect(was - z.health).toBeGreaterThan(8)
  expect(z.health).toBeGreaterThan(0)
})
