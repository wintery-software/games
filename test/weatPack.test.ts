import { describe, expect, test } from 'vitest'
import { addTo, HAND_SLOTS, move, movesTogether, newPack, newStack, PACK_SLOTS, type GearKind, type Pack } from '@/weat/gear'
import { raised, readS } from '@/weat/rows'

const NOW = Date.UTC(2026, 11, 23, 20)
const empty = (): Pack => Array(PACK_SLOTS).fill(null)
const placeIn = (pack: Pack, kind: GearKind) => pack.findIndex((s) => s?.kind === kind)

describe('where a thing goes by itself', () => {
  test('what one wants at hand goes to the first places, all else behind them', () => {
    const pack = newPack(NOW)
    for (const kind of ['rice', 'parts', 'pistolRounds', 'hoodie', 'steak', 'bandage', 'bat', 'pistol', 'water', 'tomato'] as const) expect(addTo(pack, newStack(kind, NOW), NOW)).toBe(0)
    expect((['bandage', 'bat', 'pistol', 'water', 'tomato'] as const).map((k) => placeIn(pack, k))).toEqual([1, 2, 3, 4, 5])
    expect((['rice', 'parts', 'pistolRounds', 'hoodie', 'steak'] as const).map((k) => placeIn(pack, k))).toEqual([9, 10, 11, 12, 13])
  })
  test('with no room there, it goes where there is some', () => {
    const [back, front] = [empty(), empty()]
    for (let i = HAND_SLOTS; i < PACK_SLOTS; i++) back[i] = newStack('hoodie', NOW)
    for (let i = 0; i < HAND_SLOTS; i++) front[i] = newStack('bat', NOW)
    expect([addTo(back, newStack('rice', NOW)), placeIn(back, 'rice')]).toEqual([0, 0])
    expect([addTo(front, newStack('bandage', NOW)), placeIn(front, 'bandage')]).toEqual([0, HAND_SLOTS])
    expect(addTo(Array(PACK_SLOTS).fill(newStack('bat', NOW)), newStack('rice', NOW, 2))).toBe(2)
  })
  test('on others like it first, wherever they were put; in a store, in the first place', () => {
    const [pack, store] = [empty(), empty()]
    pack[2] = newStack('rice', NOW)
    addTo(pack, newStack('rice', NOW), NOW)
    expect(pack.map((s) => s?.n ?? 0).filter(Boolean)).toEqual([2])
    addTo(store, newStack('rice', NOW), NOW, true)
    expect(placeIn(store, 'rice')).toBe(0)
  })
})

describe('words told in one place', () => {
  const word = (x: number, y: number, up: number | null = null) => ({ x, y, w: 60, h: 15, up })
  test('lie one over another, the last where it is told', () => {
    const words = [word(100, 200), word(110, 200), word(95, 198), word(105, 200)]
    const ups = raised(words)
    expect(ups[3]).toBe(0)
    const feet = words.map((w, i) => w.y - ups[i]).sort((a, b) => a - b)
    for (let i = 1; i < feet.length; i++) expect(feet[i] - feet[i - 1]).toBeGreaterThanOrEqual(15)
  })
  test('none goes past another as more are told under them', () => {
    // (The coins are told higher up; what is under them is pushed up by the last, and pushes them.)
    const [rice, coins] = [word(100, 180, 0), word(100, 160, 0)]
    const [riceUp, coinsUp, knifeUp] = raised([rice, coins, word(100, 190)])
    expect(knifeUp).toBe(0)
    expect(180 - riceUp).toBeLessThan(190 - 15)
    expect(160 - coinsUp).toBeLessThan(180 - riceUp - 15)
  })
  test('those far apart stay where they are', () => expect(raised([word(100, 200), word(300, 200), word(100, 100)])).toEqual([0, 0, 0]))
  test('the more there are, the longer they stay, up to a point', () => {
    expect([1, 2, 6].map(readS)).toEqual([1, 1.5, 3.5])
    expect(readS(40)).toBe(readS(10))
  })
})

describe('several things picked in the pack', () => {
  const packOf = (at: Record<number, GearKind>): Pack => Array.from({ length: PACK_SLOTS }, (_, i) => (at[i] ? newStack(at[i], 0) : null))
  const moved = (pack: Pack, picked: number[], from: number, to: number) => {
    for (const m of movesTogether(pack, picked, from, to)) move(pack, m.from, m.to)
    return Object.fromEntries(pack.flatMap((s, i) => (s ? [[i, s.kind]] : [])))
  }
  test('go together to the empty places after the one they are let go of on', () => {
    expect(moved(packOf({ 0: 'knife', 1: 'apple', 2: 'water', 11: 'bat' }), [2, 0, 1], 0, 10)).toEqual({ 10: 'knife', 11: 'bat', 12: 'apple', 13: 'water' })
  })
  test('only the one dragged takes a place that is taken, and gives its own', () => {
    expect(moved(packOf({ 0: 'knife', 1: 'apple', 10: 'bat' }), [0, 1], 1, 10)).toEqual({ 1: 'bat', 10: 'apple', 11: 'knife' })
  })
  test('go to the places before it once there are none after, and stay where there is none at all', () => {
    expect(moved(packOf({ 0: 'knife', 1: 'apple' }), [0, 1], 0, PACK_SLOTS - 1)).toEqual({ [PACK_SLOTS - 1]: 'knife', [PACK_SLOTS - 2]: 'apple' })
    const full = packOf(Object.fromEntries(Array.from({ length: PACK_SLOTS }, (_, i) => [i, i ? 'knife' : 'bat'])))
    expect(movesTogether(full, [0, 1], 0, 5)).toEqual([{ from: 0, to: 5 }])
  })
})
