// What an admin changes of a player (src/weat/changes.ts), in the world and out of it, and what the world notes of its players.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { type Change, changeHeld, changeOf, COINS_MOST, SAFE_PLACES } from '@/weat/changes'
import { World } from '@/weat/game'
import { ATTRIBUTE_KINDS, freePoints, levelMost, levelOf, POINTS_MAX } from '@/weat/attributes'
import { bestKit } from '@/weat/bestKit'
import { CODEX_ENTRIES } from '@/weat/codex'
import { BENCH_MOST } from '@/weat/forge'
import { countOf, gearOf, isAlike, newPack, newStack, type Pack, stackOf } from '@/weat/gear'
import type { Gun } from '@/weat/guns'
import { rested } from '@/weat/stamina'
import { healthMost, staminaMost } from '@/weat/stats'
import { makeAllFull, type Whole } from '@/weat/whole'
import { HEIGHT } from '@/weat/grid'
import { newStore } from '@/weat/home'
import { Sandbox } from '@/weat/sandbox'
import { isSteady, zoneAt } from '@/weat/zones'
import { giverAt } from '@/weat/errands'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const [X, Z] = [47.5, 47.5]
const make = () => new World(sandbox, VILLAGE, undefined, () => 0.5, () => 0, undefined, { isBuildable: false, hasRobots: false })
const put = (w: World, id: string) => Object.assign(w.join(id, id), { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0 })
const toldTo = (w: World, id: string) => w.drain().each.filter((e) => e.to === id).map((e) => e.msg)

describe('what may be asked for', () => {
  test('is only a change that can be', () => {
    const take = { do: 'take', from: 'pack', slot: 0, kind: 'knife', q: 0, n: 1 }
    expect(changeOf(take)).toEqual(take)
    expect(changeOf({ ...take, from: 'worn', slot: 'head', kind: 'beanie' })).toMatchObject({ slot: 'head' })
    for (const wrong of [null, {}, { ...take, n: 0 }, { ...take, n: -1 }, { ...take, slot: 27 }, { ...take, slot: 'head' }, { ...take, from: 'constructor' }, { ...take, kind: 'none' }, { ...take, q: 9 }, { do: 'coins', n: 1.5 }, { do: 'coins', n: COINS_MOST + 1 }, { do: 'move' }, { do: 'give', gifts: [] }]) expect(changeOf(wrong), JSON.stringify(wrong)).toBe(null)
  })
  test('a safe place is one where the robots never grow stronger', () => {
    expect(SAFE_PLACES.length).toBeGreaterThan(0)
    for (const id of SAFE_PLACES) expect(isSteady(zoneAt(giverAt(id).x, giverAt(id).z)!)).toBe(true)
  })
})

describe('of one who is not there', () => {
  const kept = () => ({ pack: newPack(0) as Pack, coins: 10, worn: { head: 'beanie' as const }, store: newStore() })
  const change = (p: ReturnType<typeof kept>, c: Exclude<Change, { do: 'move' | 'full' }>) => changeHeld(p, c, 0)
  test('coins are never fewer than none', () => {
    const p = kept()
    expect(change(p, { do: 'coins', n: -11 })).toBe('coins')
    expect(change(p, { do: 'coins', n: -10 })).toBe('ok')
    expect(p.coins).toBe(0)
  })
  test('a thing is taken only if it is still there, and only so many of it', () => {
    const p = kept()
    p.store.cupboard[2] = newStack('bandage', 0, 3)
    const some = { do: 'take', from: 'cupboard', slot: 2, kind: 'bandage', q: 0, n: 2 } as const
    expect(change(p, some)).toBe('ok')
    expect(p.store.cupboard[2]!.n).toBe(1)
    expect(change(p, some)).toBe('gone')
    expect(change(p, { ...some, n: 1 })).toBe('ok')
    expect(p.store.cupboard[2]).toBe(null)
    expect(change(p, { do: 'take', from: 'worn', slot: 'head', kind: 'beanie', q: 0, n: 1 })).toBe('ok')
    expect(p.worn).toEqual({})
  })
})

describe('everything of theirs at its most', () => {
  const NOW = 1e12
  const someone = (): Whole => ({ pack: [{ ...newStack('knife', NOW), left: 3 }, { ...newStack('pistol', NOW, 1, 3), left: 9 }, newStack('water', 0, 1), ...Array(24).fill(null)], worn: { head: 'beanie' }, store: newStore(), coins: 10, effects: { bleeding: 5 }, health: 3, stamina: { ...rested(), left: 1, most: 20 }, xp: 0, points: { craft: 1 } })
  test('is so, and nothing they had is lost', () => {
    const p = someone()
    expect(makeAllFull(p, NOW, 500)).toBe(true)
    expect(levelOf(p.xp!)).toEqual({ level: levelMost(), into: 0, need: 0 })
    expect(p.points).toEqual(Object.fromEntries(ATTRIBUTE_KINDS.map((k) => [k, POINTS_MAX])))
    expect(freePoints(p.xp!, p.points!)).toBe(0)
    expect([p.coins, p.bench, p.effects, p.stamina]).toEqual([500, BENCH_MOST, {}, rested(staminaMost({ xp: p.xp! }).value)])
    expect(p.health).toBe(healthMost({ effects: {}, points: p.points, xp: p.xp! }).value)
    expect(new Set(p.codex)).toEqual(new Set(CODEX_ENTRIES))
    expect(p.pack[0]).toEqual(newStack('knife', NOW))
    expect(p.pack[1]).toMatchObject({ kind: 'pistol', q: 3, loaded: (gearOf('pistol') as Gun).holds })
    expect(p.pack[2]!.n).toBe(stackOf('water'))
    expect(countOf([...p.pack, ...p.store!.dress], 'beanie')).toBe(p.worn.head === 'beanie' ? 0 : 1)
    const { stacks } = bestKit(NOW)
    for (const s of stacks) expect([...p.pack, ...p.store!.cupboard].some((o) => o && isAlike(o, s)), s.kind).toBe(true)
  })
  test('once more, it adds nothing', () => {
    const p = someone()
    makeAllFull(p, NOW, 500)
    const was = structuredClone(p)
    expect(makeAllFull(p, NOW, 500)).toBe(true)
    expect(p).toEqual(was)
  })
  test('with no room for all of it nothing is changed', () => {
    const p = someone()
    p.pack.fill(newStack('knife', NOW))
    p.store!.cupboard.fill(newStack('knife', NOW))
    const was = structuredClone(p)
    expect(makeAllFull(p, NOW, 500)).toBe(false)
    expect(p).toEqual(was)
  })
  test('is not for an admin to ask', () => expect(changeOf({ do: 'full' })).toBe(null))
})

describe('in the world', () => {
  test('one there is told of it all at once', () => {
    const w = make()
    const p = put(w, 'a')
    w.drain()
    w.takeNotes()
    expect(w.change('a', { do: 'full' })).toBe('ok')
    expect(toldTo(w, 'a')).toContainEqual(expect.objectContaining({ t: 'met' }))
    expect([levelOf(p.xp).level, p.coins]).toEqual([levelMost(), COINS_MOST])
    expect(w.takeNotes()).toEqual([expect.objectContaining({ id: 'a', is: 'coins', by: { why: 'admin' } })])
  })
  test('things and coins are there at once, and the coins are noted', () => {
    const w = make()
    const p = put(w, 'a')
    const had = p.coins
    expect(w.change('a', { do: 'give', gifts: [{ kind: 'bandage', n: 2 }] })).toBe('ok')
    expect(countOf(p.pack, 'bandage')).toBe(2)
    expect(w.change('a', { do: 'coins', n: 30 })).toBe('ok')
    expect(p.coins).toBe(had + 30)
    expect(toldTo(w, 'a')).toEqual(expect.arrayContaining([expect.objectContaining({ t: 'got', kind: 'bandage', n: 2 }), expect.objectContaining({ t: 'got', coins: 30 })]))
    expect(w.takeNotes()).toEqual([{ id: 'a', at: 0, is: 'coins', coins: 30, by: { why: 'admin' } }])
    expect(w.takeNotes()).toEqual([])
  })
  test('one stuck is put where there is a way on', () => {
    const w = make()
    const p = put(w, 'a')
    p.y = -40
    expect(w.change('a', { do: 'move', to: null })).toBe('ok')
    expect(p.y).toBeGreaterThan(0)
    expect(Math.hypot(p.x - X, p.z - Z)).toBeLessThan(20)
  })
  test('nothing is changed of one who is down', () => {
    const w = make()
    Object.assign(put(w, 'a'), { isDown: true })
    expect(w.change('a', { do: 'coins', n: 1 })).toBe('down')
  })
  test('one muted is told so, and heard by no one, until it is over', () => {
    const w = make()
    put(w, 'a')
    put(w, 'b')
    const says = () => {
      w.drain()
      w.hear('a', { t: 'chat', channel: 'near', text: '你好' })
      const all = w.drain().each
      return { heard: all.some((e) => e.to === 'b' && e.msg.t === 'chat'), told: all.filter((e) => e.to === 'a').map((e) => e.msg) }
    }
    w.mutes.set('a', null)
    const { heard, told } = says()
    expect(heard).toBe(false)
    expect(JSON.stringify(told)).toContain('weat.no.muted')
    w.mutes.set('a', -1)
    expect(says().heard).toBe(true)
  })
  test('a life that ends is noted, with the coins lost in it', () => {
    const w = make()
    const p = put(w, 'a')
    p.coins = 12
    p.health = 0.5
    Object.assign(p.effects, { bleeding: 60 })
    for (let i = 0; i < 30; i++) w.tick(0.1)
    expect(p.isDown).toBe(true)
    expect(w.takeNotes()).toEqual([expect.objectContaining({ is: 'coins', coins: -12, by: { why: 'lost' } }), expect.objectContaining({ is: 'fell', cause: expect.objectContaining({ what: 'effect' }), life: expect.objectContaining({ slain: 0 }) })])
  })
})
