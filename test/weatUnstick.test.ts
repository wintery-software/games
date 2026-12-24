import { describe, expect, test } from 'vitest'
import { doorsOf } from '@/weat/doors'
import { END_LIFE_EVERY_MS, UNSTICK_EVERY_MS, World } from '@/weat/game'
import { HEIGHT } from '@/weat/grid'
import type { FromWorld } from '@/weat/net'
import { parkPlanes } from '@/weat/parkPlanes'
import { entryOf } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { farOfLane } from '@/weat/traffic'
import { PLAYER_H, PLAYER_R } from '@/weat/walk'
import { through } from './weatVillage'
import { wholeLand } from './weatWholeLand'

const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const none = { start: () => ({ asks: [], error: null }), step: () => ({ asks: [], error: null }), end: () => {} } as never
const land = parkPlanes(await wholeLand())
let now = Date.UTC(2026, 11, 21, 20)
const make = () => new World(none, land, undefined, seeded(), () => now, undefined, { isBuildable: false, hasZombies: false })
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

/** One who has been in one place for a while. */
function stand(w: World, at: { x: number; z: number } = land.birthplace) {
  const p = w.join('a', '甲')
  Object.assign(p, { x: at.x, z: at.z, y: w.grid.floorUnder(at.x, at.z, HEIGHT), sparedUntil: 0 })
  run(w, 11)
  return p
}
function run(w: World, s: number) {
  const told: FromWorld[] = []
  for (let i = 0; i < Math.round(s * 10); i++) {
    w.tick(0.1)
    told.push(...w.drain().each.map((e) => e.msg))
  }
  return told
}
const ask = (w: World, s = 3) => (w.hear('a', { t: 'unstick' }), run(w, s))
const refusals = (told: FromWorld[]) => told.flatMap((m) => (m.t === 'no' ? [m.said] : []))

describe('put free of where one is stuck', () => {
  test('close by, on open ground one can walk away from, off the streets', () => {
    const w = make()
    const rnd = seeded(7)
    const p = stand(w)
    for (let i = 0; i < 12; i++) {
      const at = { x: 200 + rnd() * 600, z: 200 + rnd() * 600 }
      now += UNSTICK_EVERY_MS
      Object.assign(p, { x: at.x, z: at.z, y: w.grid.floorUnder(at.x, at.z, HEIGHT) })
      const told = ask(w)
      expect(told.some((m) => m.t === 'back' && m.x === p.x && m.z === p.z), `${at.x}, ${at.z}`).toBe(true)
      expect(far(p, at)).toBeGreaterThan(2)
      expect(far(p, at)).toBeLessThan(130)
      expect(w.grid.isBlocked(p.x - PLAYER_R, p.y, p.z - PLAYER_R, p.x + PLAYER_R, p.y + PLAYER_H, p.z + PLAYER_R)).toBe(false)
      expect(p.y).toBe(w.grid.floorUnder(p.x, p.z, HEIGHT))
      expect(farOfLane(p.x, p.z)).toBeGreaterThanOrEqual(5)
    }
  }, 60_000)
  test('not again for a while, however one comes back', () => {
    const w = make()
    const p = stand(w)
    expect(refusals(ask(w))).toEqual([])
    const at = { x: p.x, z: p.z }
    now += 60_000
    expect(refusals(ask(w))).toEqual([['weat.no.justFreed', { minutes: 4 }]])
    const kept = structuredClone(w.leave('a')!)
    w.join('a', '甲', kept)
    expect(refusals(ask(w))).toEqual([['weat.no.justFreed', { minutes: 4 }]])
    expect(w.players.get('a')).toMatchObject(at)
    now += 4 * 60_000
    expect(refusals(ask(w))).toEqual([])
    expect(w.players.get('a')!.x === at.x && w.players.get('a')!.z === at.z).toBe(false)
  })
  test('not out of a fight, nor away from a zombie', () => {
    const w = make()
    const p = stand(w)
    const at = { x: p.x, z: p.z }
    w.hear('a', { t: 'swing', facing: 0 })
    expect(refusals(ask(w))).toEqual([['weat.no.fighting']])
    run(w, 10)
    // Come from elsewhere, with one after them.
    const z = w.horde.add('walker', p.x + 9, p.y, p.z)
    Object.assign(z, { prey: 'a', knownAt: 1e9, lookAt: 1e9 })
    p.stays = { x: p.x - 20, z: p.z, from: 0 }
    w.hear('a', { t: 'me', x: p.x + 0.1, y: p.y, z: p.z, facing: 0, isMoving: true })
    expect(refusals(ask(w))).toEqual([['weat.no.fighting']])
    expect(far(p, at)).toBeLessThan(1)
    // Stuck there all along, though it is after them.
    run(w, 10)
    z.prey = 'a'
    expect(refusals(ask(w))).toEqual([])
    expect(far(p, at)).toBeGreaterThan(2)
  })
  test('in a room, by its door', () => {
    const w = make()
    const door = doorsOf(land, PLACES).find((d) => !planOf(d.place).isPrivate)!
    const p = stand(w)
    Object.assign(p, { x: door.x + door.nx * 0.5, y: Math.max(door.y, w.grid.floorUnder(door.x + door.nx, door.z + door.nz, HEIGHT)), z: door.z + door.nz * 0.5 })
    w.hear('a', { t: 'enter' })
    through(w, p)
    expect(p.inside).not.toBeNull()
    const { x, y, z } = entryOf(planOf(p.inside!.place), p.inside!.slot)
    Object.assign(p, { x: x + 0.7, z: z + 0.2 })
    const told = ask(w)
    expect(told.filter((m) => m.t === 'back')).toEqual([{ t: 'back', x, y, z }])
    expect(p.inside).not.toBeNull()
    expect(p).toMatchObject({ x, y, z })
  })
})

describe('a life ended by one’s own word', () => {
  test('all they have on them is left there, and it is not done again for a while', () => {
    const w = make()
    const p = stand(w)
    p.coins = 70
    p.worn = { body: 'hoodie' }
    const at = { x: p.x, z: p.z }
    w.hear('a', { t: 'endLife' })
    expect(p.isDown).toBe(true)
    expect(p).toMatchObject({ coins: 0, worn: {} })
    const left = [...w.drops.values()]
    expect(left.map((d) => d.kind).sort()).toEqual(['coins', 'hoodie', 'knife'])
    for (const d of left) expect(far(d, at)).toBeLessThan(2)
    expect(run(w, 0.1).find((m) => m.t === 'fell')).toMatchObject({ cause: { what: 'player', by: { id: 'a' } }, life: { felled: 0 } })
    w.hear('a', { t: 'rise' })
    run(w, 1)
    w.hear('a', { t: 'endLife' })
    expect(refusals(run(w, 0.1))).toEqual([['weat.no.justEnded', { minutes: 5 }]])
    expect(p.isDown).toBe(false)
    now += END_LIFE_EVERY_MS
    // (Out of all harm still, just up again: their own word goes before that.)
    w.hear('a', { t: 'endLife' })
    expect(p.isDown).toBe(true)
  })
})
