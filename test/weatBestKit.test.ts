import { expect, test } from 'vitest'
import { affixCategory, affixesMost, affixQuality } from '../src/weat/affixes'
import { bestKit, gunSort, packWith } from '../src/weat/bestKit'
import { WEAR_PLACES } from '../src/weat/clothes'
import { addTo, countOf, GEAR_KINDS, gearIn, type GearKind, gearOf, isGraded, move, newPack, newStack, PACK_SLOTS, stackOf } from '../src/weat/gear'
import type { Gun } from '../src/weat/guns'

const NOW = 1e12
const { stacks, worn } = bestKit(NOW)
const guns = stacks.filter((s) => gearOf(s.kind).is === 'gun')

test('the best of each sort is one gun of each, full and with a sight, and all else of the best quality', () => {
  if (process.env.SHOW) console.log(stacks.map((s) => `${s.kind} ×${s.n} q${s.q ?? '-'} ${s.loaded ?? ''} ${(s.affixes ?? []).map((a) => a.id)}`).join('\n'), worn)
  expect(new Set(guns.map((s) => gunSort(gearOf(s.kind) as Gun))).size).toBe(guns.length)
  expect(guns.length).toBe(6)
  expect(stacks.filter((s) => gearOf(s.kind).is === 'weapon')).toHaveLength(1)
  for (const s of stacks) {
    if (isGraded(s.kind)) expect(s.q).toBe(4)
    const { is } = gearOf(s.kind)
    if (is !== 'gun' && is !== 'weapon') continue
    expect(s.affixes).toHaveLength(affixesMost(is, 4))
    expect(new Set(s.affixes!.map((a) => affixCategory(a.id))).size).toBe(s.affixes!.length)
    expect(s.affixes!.every((a) => affixQuality(a) === 4)).toBe(true)
  }
  for (const s of guns) {
    const g = gearIn(s) as Gun
    expect(s.loaded).toBe(g.holds)
    expect(s.affixes!.some((a) => affixCategory(a.id) === 'sight')).toBe(true)
    expect(countOf(stacks, g.ammo)).toBeGreaterThan(0)
  }
  expect(Object.keys(worn)).toEqual([...WEAR_PLACES])
})

test('it goes into a full pack, plain weapons making way and nothing else lost', () => {
  const had = [...newPack(NOW).filter(Boolean), newStack('bat', NOW, 1, 2), ...Array.from({ length: 25 }, () => newStack('water', NOW, 5))]
  const { pack, left } = packWith(stacks, had)
  expect(pack).toHaveLength(PACK_SLOTS)
  expect(countOf(pack, 'knife')).toBe(0)
  expect(countOf(pack, 'bat')).toBe(1)
  expect(countOf(pack, 'water') + countOf(left, 'water')).toBe(125)
  // Again: the same, filled up.
  pack[0]!.loaded = 0
  const again = packWith(bestKit(NOW).stacks, pack)
  expect(again.left).toEqual([])
  expect(again.pack.map((s) => s?.kind).sort()).toEqual(pack.map((s) => s?.kind).sort())
  expect(again.pack[0]!.loaded).toBe((gearIn(again.pack[0]!) as Gun).holds)
})

test('of all that is used up 99 go in one place, and the dev panel gives as many; whoever had more there keeps them all', () => {
  const isOne = (k: GearKind) => ['weapon', 'gun', 'clothing'].includes(gearOf(k).is)
  for (const k of GEAR_KINDS) expect([k, stackOf(k)]).toEqual([k, isOne(k) ? 1 : 99])
  for (const s of stacks) expect([s.kind, s.n]).toEqual([s.kind, stackOf(s.kind)])
  // (Kept from when 200 rounds went in one place.)
  const old = () => newPack(NOW).map((s, i) => (i === 1 ? newStack('pistolRounds', NOW, 200) : s))
  expect(countOf(packWith(stacks, old()).pack, 'pistolRounds')).toBe(200)
  const pack = old()
  addTo(pack, newStack('pistolRounds', NOW, 5))
  expect(countOf(pack, 'pistolRounds')).toBe(205)
  move(pack, 1, 4)
  expect(pack[4]).toMatchObject({ kind: 'pistolRounds', n: 200 })
})
