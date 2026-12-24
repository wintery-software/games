// What an admin changes of a player (src/weat/changes.ts), in the world and out of it, and what the world notes of its players.

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { type Change, changeHeld, changeOf, COINS_MOST, SAFE_PLACES } from '@/weat/changes'
import { World } from '@/weat/game'
import { countOf, newPack, newStack, type Pack } from '@/weat/gear'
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
  const change = (p: ReturnType<typeof kept>, c: Exclude<Change, { do: 'move' }>) => changeHeld(p, c, 0)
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

describe('in the world', () => {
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
