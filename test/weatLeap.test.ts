import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { World } from '@/weat/game'
import { GEAR, newStack, SWING, swingCost, type GearKind, type Weapon } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { asideOf, GUNS, mostAside, SHOT } from '@/weat/guns'
import type { News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { STRUCK_R } from '@/weat/shot'
import { FALLS_V, GRAVITY, WALK } from '@/weat/walk'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const [X, Z] = [47.5, 47.5]
/** One with that in hand on the village's square, and another before them. Of 0.5 alone: every blow is as hard as any. */
function make(holds: GearKind, dz = 1.1) {
  const w = new World(sandbox, VILLAGE, undefined, () => 0.5, () => 0, undefined, { isBuildable: false, hasRobots: false })
  const put = (id: string, z: number) => Object.assign(w.join(id, id), { x: X, z, y: w.grid.floorUnder(X, z, HEIGHT), sparedUntil: 0 })
  const [p, foe] = [put('a', Z), put('b', Z + dz)]
  p.pack[0] = newStack(holds, 0)
  const floor = p.y
  const at = (up: number) => w.hear('a', { t: 'me', x: p.x, y: floor + up, z: p.z, facing: 0, isMoving: false })
  at(0)
  return { w, p, foe, at }
}
const RISES = [0.3, 0.55]
const FALLS = [...RISES, 0.6, 0.4]
/** A blow at so many heights over the ground, one after another: what it did, and what it took. */
function struck(holds: GearKind, ups: number[], dz?: number) {
  const { w, p, foe, at } = make(holds, dz)
  // (More than any blow takes.)
  foe.health = 1000
  ups.forEach(at)
  w.drain()
  const was = p.stamina.left
  w.hear('a', { t: 'swing', facing: 0 })
  // (Told at once: with the world's next step no one has more health than there can be.)
  const [spent, harm] = [was - p.stamina.left, 1000 - foe.health]
  w.tick(0.01)
  return { w, p, at, harm, spent, news: w.drain().all.news as News[] }
}

describe('a blow struck coming down from a jump', () => {
  test('does more, a long or a heavy weapon the most, and takes more stamina', () => {
    for (const kind of ['knife', 'shovel', 'sledgehammer'] as const) {
      const w = GEAR[kind] as Weapon
      const [plain, rising, falling] = [struck(kind, []), struck(kind, RISES), struck(kind, FALLS)]
      expect(rising.harm).toBeCloseTo(plain.harm)
      expect(falling.harm / plain.harm).toBeCloseTo(1 + w.leap)
      expect(plain.spent).toBeCloseTo(swingCost(w))
      expect(falling.spent).toBeCloseTo(swingCost(w) * SWING.leapCost)
      expect(falling.news.find((n) => n.t === 'leapt')).toMatchObject({ id: 'a', isHit: true })
      expect(plain.news.some((n) => n.t === 'leapt')).toBe(false)
    }
    expect([GEAR.knife.leap, GEAR.shovel.leap > 0.5, GEAR.sledgehammer.leap > GEAR.shovel.leap]).toEqual([0.5, true, true])
  })
  test('is one, and a shot in the air is wide, from the moment the page has it so, whenever it last told where they were', () => {
    const up = (s: number) => WALK.jumpV * s - (GRAVITY * s * s) / 2
    const seen = (s: number, last: number) => {
      const { p, at } = make('knife')
      for (let t = last % 0.1; t < s; t += 0.1) at(up(t))
      at(up(s))
      return p.air
    }
    const [falls, down] = [(WALK.jumpV + FALLS_V) / GRAVITY, (2 * WALK.jumpV) / GRAVITY]
    for (let last = 0; last < 0.1; last += 0.01) {
      expect(seen(1 / 60, last)).toBe('rises')
      for (const s of [falls, down - 0.01]) expect(seen(s, last), `${s} ${last}`).toBe('falls')
    }
  })
  test('is none for one who steps off a slab, or is down again', () => {
    expect(struck('knife', [-0.2, -0.4]).news.some((n) => n.t === 'leapt')).toBe(false)
    expect(struck('knife', [...FALLS, 0]).news.some((n) => n.t === 'leapt')).toBe(false)
  })
  test('that strikes nothing leaves them staggering, and only that', () => {
    for (const [ups, isLeap] of [[FALLS, true], [[], false]] as const) {
      const { w, p, at, news } = struck('knife', [...ups], 6)
      expect(news.some((n) => n.t === 'leapt' && !n.isHit)).toBe(isLeap)
      at(0)
      const again = (s: number) => (w.tick(s), w.hear('a', { t: 'swing', facing: 0 }), p.swungAt)
      const first = p.swungAt
      expect(again(GEAR.knife.everyS) > first).toBe(!isLeap)
      expect(again(SWING.leapStaggerS) > first).toBe(true)
    }
  })
})

describe('a shot fired in the air', () => {
  test('misses half of all shots more often, till all miss, however far off, and never past what is shown', () => {
    let seed = 7
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
    const N = 20_000
    for (const [kind, stray] of [['pistol', 1], ['pistol', SHOT.strayRun], ['shotgun', 1], ['m14', 1], ['glock18', SHOT.strayRun]] as const)
      for (const far of [1.5, 6, 20, 45]) {
        const missed = (isInAir: boolean) => {
          let n = 0
          for (let i = 0; i < N; i++) {
            const aside = Math.abs(asideOf(GUNS[kind], stray, isInAir, rnd))
            if (aside > mostAside(GUNS[kind], stray, isInAir) + 1e-9) throw new Error('past what is shown')
            if (Math.sin(aside) * far > STRUCK_R) n++
          }
          return n / N
        }
        expect(Math.abs(missed(true) - Math.min(1, missed(false) + 0.5)), `${kind} ${far}`).toBeLessThan(0.02)
      }
  })
  test('is so on the way up and down, and not on the ground', () => {
    const wide = (ups: number[]) => {
      // (No one before them: a shot is told to end in the middle of whoever it strikes.)
      const { w, p, at } = make('pistol', -6)
      Object.assign(p.pack[0]!, { loaded: 5 })
      ups.forEach(at)
      w.drain()
      w.hear('a', { t: 'shoot', facing: 0 })
      w.tick(0.01)
      const [[x, , z]] = (w.drain().all.news.find((n) => n.t === 'shoots') as Extract<News, { t: 'shoots' }>).ends
      return Math.abs(Math.atan2(x - X, z - Z))
    }
    expect([wide([]), wide([...FALLS, 0])]).toEqual([wide([]), wide([])])
    expect(wide([])).toBeLessThan(0.02)
    for (const ups of [RISES, FALLS]) expect(wide(ups)).toBeGreaterThan(wide([]) + 0.001)
  })
})
