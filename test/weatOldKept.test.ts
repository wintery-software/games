import { describe, expect, test } from 'vitest'
import { renewKept } from '@/weat/oldKept'

const small = (loaded?: number) => ({ kind: 'p365', q: 4, n: 1, ...(loaded !== undefined && { loaded }), affixes: [{ id: 'matchLoad', by: 0.2 }] })
const knife = { kind: 'knife', n: 1 }

describe('a gun no longer in the game', () => {
  test('is gone from wherever it was kept, its rounds left in its place', () => {
    const player = { pack: [knife, small(10), null, small(0), small()], store: { cupboard: [small(3), null] }, codex: ['gear:knife', 'gear:p365', 'gear:p365:4', 'robot:humanoid'], chunk: new Uint8Array(3) }
    renewKept(player)
    const rounds = (n: number) => ({ kind: 'pistolRounds', n })
    expect(player.pack).toEqual([knife, rounds(10), null, null, null])
    expect(player.store.cupboard).toEqual([rounds(3), null])
    expect(player.codex).toEqual(['gear:knife', 'robot:humanoid'])
  })
  test('is gone from a box and from the ground', () => {
    const room = { box: { left: [small(0), knife, small(2)], until: 5 } }
    renewKept(room)
    expect(room.box).toEqual({ left: [knife, { kind: 'pistolRounds', n: 2 }], until: 5 })
    const [full, empty] = [{ x: 1, stack: small(4) }, { x: 1, stack: small(0) }]
    renewKept(full)
    renewKept(empty)
    expect([full.stack, empty.stack]).toEqual([{ kind: 'pistolRounds', n: 4 }, null])
  })
  test('is gone with the rounds only it fired', () => {
    const player = { pack: [{ kind: 'kar98k', n: 1, loaded: 5 }, { kind: 'mauserRounds', n: 40 }, { kind: 'sks', n: 1, loaded: 3 }] }
    renewKept(player)
    expect(player.pack).toEqual([null, null, { kind: 'shortRifleRounds', n: 3 }])
  })
})

test('what was met and what was suffered before the machines has its new name', () => {
  const player = { codex: ['zombie:walker', 'effect:virus', 'gear:knife'], effects: { virus: null, bleeding: 4 }, spans: { virus: 9 } }
  renewKept(player)
  expect(player).toEqual({ codex: ['robot:humanoid', 'effect:nerveDamage', 'gear:knife'], effects: { nerveDamage: null, bleeding: 4 }, spans: { nerveDamage: 9 } })
})
