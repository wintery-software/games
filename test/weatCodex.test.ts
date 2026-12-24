import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { BIKE_KINDS } from '@/weat/bikes'
import { TAXI_KINDS } from '@/weat/cars'
import { CODEX, CODEX_ENTRIES } from '@/weat/codex'
import { EFFECT_KINDS } from '@/weat/effectKinds'
import { type Kept, type Player, World } from '@/weat/game'
import { addTo, GEAR_KINDS, isGraded, newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import type { FromWorld } from '@/weat/net'
import { QUALITIES } from '@/weat/quality'
import { Sandbox } from '@/weat/sandbox'
import { ROBOT_KINDS } from '@/weat/robots'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const make = (kept?: Kept) => new World(sandbox, VILLAGE, kept, () => 0.5, () => NOON, undefined, { isBuildable: false, hasRobots: false })
const [X, Z] = [47.5, 47.5]
function put(w: World, kept?: Player) {
  const p = w.join('a', '甲', kept)
  Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0 })
  w.drain()
  return p
}
/** What the player is told they have met, in a second. */
function met(w: World) {
  const told: FromWorld[] = []
  for (let i = 0; i < 10; i++) w.tick(0.1), told.push(...w.drain().each.map((e) => e.msg))
  return told.flatMap((m) => (m.t === 'met' ? m.entries : []))
}

test('every kind there is has its place in the codex, once, and a thing that comes in qualities in each of them', () => {
  const all = [...[...ROBOT_KINDS, ...TAXI_KINDS].map((k) => `robot:${k}`), ...BIKE_KINDS.map((k) => `vehicle:${k}`), ...GEAR_KINDS.flatMap((k) => (isGraded(k) ? QUALITIES : [0]).map((q) => (q ? `gear:${k}:${q}` : `gear:${k}`))), ...EFFECT_KINDS.map((k) => `effect:${k}`)]
  expect([...CODEX_ENTRIES].sort()).toEqual(all.sort())
  for (const { key, kinds } of CODEX) expect(kinds.length, key).toBeGreaterThan(0)
})

describe('what a player has met', () => {
  test('begins with what they begin with', () => {
    const w = make()
    expect(w.hello(put(w)).codex).toEqual(['gear:knife'])
  })
  test('a thing taken up, an effect come under, and a robot killed: each told once', () => {
    const w = make()
    const p = put(w)
    addTo(p.pack, newStack('bandage', NOON, 2))
    w.dev('a', { do: 'effect', effect: 'fed', s: 60 })
    expect(met(w).sort()).toEqual(['effect:fed', 'gear:bandage'])
    w.dev('a', { do: 'effect', effect: 'fed', s: 60 })
    expect(met(w)).toEqual([])
    const z = w.horde.add('hound', p.x, p.y, p.z + 1)!
    z.health = 1
    w.hear('a', { t: 'swing', facing: 0 })
    expect(met(w)).toContain('robot:hound')
  })
  test('a thing of a better quality is met in that quality alone, whatever affixes it has', () => {
    const w = make()
    const p = put(w)
    addTo(p.pack, newStack('katana', NOON, 1, 3, [{ id: 'honedEdge', by: 0.15 }]))
    addTo(p.pack, newStack('bread', NOON, 1, 1))
    addTo(p.pack, newStack('water', NOON, 1, 4))
    w.dev('a', { do: 'effect', effect: 'fed', s: 60 })
    expect(met(w).sort()).toEqual(['effect:fed', 'gear:bread:1', 'gear:katana:3', 'gear:water'])
    addTo(p.pack, newStack('bread', NOON))
    w.dev('a', { do: 'effect', effect: 'fed', s: 60 })
    expect(met(w)).toEqual(['gear:bread'])
  })
  test('what they had met before the qualities were told apart stays, and what they have now is met as good as it is', () => {
    const w = make()
    const p = put(w)
    addTo(p.pack, newStack('katana', NOON, 1, 2))
    p.store!.fridge[0] = newStack('milk', NOON, 1, 4)
    const kept = { ...structuredClone(w.leave('a')!), codex: ['gear:knife', 'gear:katana', 'robot:hound'] as Player['codex'] }
    const again = make()
    expect(put(again, kept).codex.sort()).toEqual(['gear:katana', 'gear:katana:2', 'gear:knife', 'gear:milk:4', 'robot:hound'])
  })
  test('stays with them through a fall, and as they go and come back', () => {
    const w = make()
    const p = put(w)
    addTo(p.pack, newStack('katana', NOON))
    w.dev('a', { do: 'effect', effect: 'poison', s: 60 })
    met(w)
    p.effects.bleeding = 9
    p.health = 0.01
    met(w)
    expect(p.isDown).toBe(true)
    expect(p.pack.some((s) => s?.kind === 'katana')).toBe(false)
    const again = make()
    expect(again.hello(put(again, structuredClone(w.leave('a')!))).codex).toEqual(expect.arrayContaining(['gear:knife', 'gear:katana', 'effect:poison']))
  })
  test('what they had before there was a codex is in it, what they keep at home too', () => {
    const w = make()
    const p = put(w)
    p.store!.fridge[0] = newStack('milk', NOON)
    p.worn = { head: 'cap' }
    const { codex: _codex, ...before } = structuredClone(w.leave('a')!)
    const again = make()
    expect(put(again, before).codex.sort()).toEqual(['gear:cap', 'gear:knife', 'gear:milk'])
  })
})
