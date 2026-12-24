// The wall of The Creator's machines round all of the land (cordon.ts, cordonLand.ts): whole, and before its end is ever
// seen; no one gets past it, on foot or by car; and those that hold it (cordonArmy.ts) fire at whoever comes too near.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'

import { CORDON_IN, CORDON_LINES, CORDON_SIDES, isByCordon, isWithinCordon, placeBy, sidesNear, type Side } from '@/weat/cordon'
import { placesOn } from '@/weat/cordonArmy'
import { GUARD } from '@/weat/cordonGuns'
import { CROSSINGS, openGround } from '@/weat/cordonLand'
import { HEALTH_MAX } from '@/weat/day'
import { World } from '@/weat/game'
import { Grid, HEIGHT, isLand } from '@/weat/grid'
import type { News } from '@/weat/net'
import { OPEN_LANES } from '@/weat/openLanes'
import { Sandbox } from '@/weat/sandbox'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { floorAt, isBlockedAt } from '@/weat/walk'
import { isHere, wholeLand } from './weatWholeLand'

const land = survivorsLand(await wholeLand())
const grid = new Grid(land.chunk, solidsOf(land))
const groundAt = openGround(land)
let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
}, 120_000)

const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
/** Every so many metres of the wall that is on the parts that are here. */
const along = (every: number) => CORDON_SIDES.flatMap((side) => Array.from({ length: Math.floor(side.l / every) }, (_, i) => ({ side, at: i * every + every / 2 }))).filter(({ side, at }) => { const p = placeBy(side, at); return isHere(p.x, p.z, 16) })

describe('the wall', () => {
  test('goes round all of the land, so far in from where it ends', () => {
    for (const line of CORDON_LINES) expect(line.at(-1)).toEqual(line[0])
    for (const side of CORDON_SIDES)
      for (let at = 1; at < side.l; at += 16) {
        const [out, inside] = [placeBy(side, at, -0.5), placeBy(side, at, 0.5)]
        expect(isWithinCordon(inside.x, inside.z)).toBe(true)
        expect(isWithinCordon(out.x, out.z)).toBe(false)
        // (What is beyond it is there to be seen.)
        const last = placeBy(side, at, 1 - CORDON_IN)
        expect(isLand(last.x, last.z)).toBe(true)
      }
  })
  test('stands on all of the open ground on its way', () => {
    const places = along(4)
    expect(places.length).toBeGreaterThan(100)
    let n = 0
    for (const { side, at } of places) {
      const { x, z } = placeBy(side, at)
      const ground = groundAt(x, z)
      if (!ground) continue
      n++
      expect(isBlockedAt(grid, [], x, floorAt(grid, [], x, z, ground.y + 0.1).y + 0.1, z), `${x}, ${z}`).toBe(true)
    }
    expect(n).toBeGreaterThan(80)
  })
  test('leaves no lane that goes through it, nor one that leads to nowhere', () => {
    expect(CROSSINGS.length).toBeGreaterThan(100)
    for (const { at, to } of OPEN_LANES) {
      expect(to.length).toBeGreaterThan(0)
      for (let i = 0; i < at.length; i += 2) expect(isWithinCordon(at[i], at[i + 1])).toBe(true)
    }
  })
})

/** A piece of it in the open, on level ground, with room on both sides. */
const SPOT = (() => {
  for (const { side, at } of along(8)) {
    const all = [-8, -4, 0, 4, 8, 12, 20].flatMap((within) => [-6, 0, 6].map((d) => { const p = placeBy(side, at + d, within); return groundAt(p.x, p.z)?.y }))
    if (all.some((y) => y === undefined || Math.abs(y - all[0]!) > 0.4)) continue
    const isBare = [3, 6, 10, 14, 20].every((within) => { const p = placeBy(side, at, within); return !isBlockedAt(grid, [], p.x, floorAt(grid, [], p.x, p.z, all[0]! + 0.5).y + 0.02, p.z) })
    if (isBare) return { side, at }
  }
  throw new Error('nowhere')
})() as { side: Side; at: number }

describe('those that hold it', () => {
  test('stand behind it or on it, a gun every 32 m, and all of them where no player gets', () => {
    for (const side of CORDON_SIDES.slice(0, 6)) {
      const all = placesOn(side, 0, side.l)
      expect(all.filter((p) => p.kind === 'sentry').length).toBe(Math.ceil(side.l / 32))
      for (const p of all) if (p.kind !== 'sentry') expect(isWithinCordon(p.x, p.z)).toBe(false)
      expect(new Set(all.map((p) => p.key)).size).toBe(all.length)
    }
  })

  const world = () => new World(sandbox, land, undefined, seeded(), () => Date.UTC(2026, 11, 21, 20), undefined, { isBuildable: false, hasRobots: true })
  const put = (w: World, within: number) => {
    const { x, z } = placeBy(SPOT.side, SPOT.at, within)
    const p = w.join('a', '甲')
    w.hear('a', { t: 'here' })
    Object.assign(p, { x, z, y: floorAt(w.grid, [], x, z, groundAt(x, z)!.y + 0.5).y, sparedUntil: 0, isComing: false, gender: 'female' })
    return p
  }
  /** (Nothing but the army comes.) */
  const run = (w: World, s: number, each?: () => void) => {
    const news: News[] = []
    for (let i = 0; i < s * 10; i++) {
      each?.()
      w.horde.clearIf((z) => !z.post)
      w.tick(0.1)
      news.push(...w.drain().all.news)
    }
    return news
  }
  const isPost = (w: World) => [...w.horde.all.values()].filter((z) => z.post)

  test('are there once a player is near enough to see them, and gone once none is', () => {
    const w = world()
    const p = put(w, 40)
    run(w, 6)
    const all = isPost(w)
    expect(all.filter((z) => z.kind === 'sentry').length).toBeGreaterThan(1)
    expect(all.filter((z) => z.kind !== 'sentry').length).toBeGreaterThan(8)
    // (Someone who comes back to life near them does not send them away.)
    w.horde.clear(p, 90)
    expect(isPost(w)).toHaveLength(all.length)
    Object.assign(p, placeBy(SPOT.side, SPOT.at, 200))
    run(w, 2)
    expect(isPost(w).filter((z) => { const [a] = sidesNear(z.x, z.z, 16); return a.side === SPOT.side && Math.abs(a.along - SPOT.at) < 40 })).toHaveLength(0)
  })
  test('let be whoever keeps away, warn one who comes near, and then fire', () => {
    const w = world()
    const p = put(w, GUARD.wallM + 4)
    const away = run(w, 12)
    expect(away.some((n) => n.t === 'robotShot')).toBe(false)
    expect(p.health).toBe(HEALTH_MAX)
    Object.assign(p, placeBy(SPOT.side, SPOT.at, 6))
    const near = run(w, 6)
    const [aims, fires] = [near.findIndex((n) => n.t === 'robotBlow' && n.what === 'aim'), near.findIndex((n) => n.t === 'robotShot')]
    expect(aims).toBeGreaterThanOrEqual(0)
    expect(fires).toBeGreaterThan(aims)
    expect(near.some((n) => n.t === 'hurt')).toBe(true)
  })
  test('fire at one who struck them from farther off, bring in nothing, and are made up for only after a while', () => {
    const w = world()
    const p = put(w, 20)
    run(w, 6)
    const xp = p.xp
    const [z] = isPost(w).filter((o) => o.kind !== 'sentry').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
    w.horde.knock(z, 1e6, { x: 0, z: 0 }, 0, 'a')
    const n = isPost(w).length
    const news = run(w, 8)
    expect(news.some((o) => o.t === 'robotShot')).toBe(true)
    expect(p.xp).toBe(xp)
    expect(isPost(w)).toHaveLength(n)
  })
  test('hold their places: thrown off one, a robot goes back to it; a gun is not moved', () => {
    const w = world()
    put(w, 30)
    run(w, 6)
    const [gun, one] = [isPost(w).find((z) => z.kind === 'sentry')!, isPost(w).find((z) => z.kind === 'humanoid')!]
    const was = { x: gun.x, y: gun.y, z: gun.z }
    w.horde.knock(gun, 1, { x: 9, z: 9 }, 2)
    w.horde.knock(one, 1, { x: 6, z: 6 })
    run(w, 0.6)
    expect({ x: gun.x, y: gun.y, z: gun.z }).toEqual(was)
    run(w, 14)
    expect(Math.hypot(one.x - one.post!.x, one.z - one.post!.z)).toBeLessThan(0.6)
  })
  test('no one is put beyond it: who left there comes in within', () => {
    const w = world()
    const { x, z } = placeBy(SPOT.side, SPOT.at, -20)
    const kept = { ...w.join('a', '甲'), x, z, y: w.grid.floorUnder(x, z, HEIGHT), land: land.id }
    const p = world().join('a', '甲', kept as never)
    expect(isWithinCordon(p.x, p.z)).toBe(true)
    expect(isByCordon(p.x, p.z, 4)).toBe(false)
  })
  test('nothing breaks up the ground it stands on', () => {
    const w = world()
    const { x, z } = placeBy(SPOT.side, SPOT.at, 2)
    const p = put(w, 10)
    run(w, 1)
    w.blast(x, p.y + 0.3, z, 3, null, { what: 'bomb', by: null })
    const on = placeBy(SPOT.side, SPOT.at)
    expect(isBlockedAt(w.grid, [], on.x, p.y + 0.1, on.z)).toBe(true)
  })
})
