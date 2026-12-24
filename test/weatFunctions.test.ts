// The numbers the game's functions go by (src/weat/numbers.ts), and what the admin page shows of each (src/weat/functions).

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { afterEach, describe, expect, it } from 'vitest'

import { attributeText, objectText, valueText } from '@/weat/auditText'
import { FUNCTIONS, NUMBER_DEFAULTS } from '@/weat/functions'
import { type Curve, givenOf, textOf } from '@/weat/functions/kinds'
import { World } from '@/weat/game'
import { boundsOf, firstOf, functionIds, mayBe, type NumberEdits, numberEditsOf, numberKeys, setNumbers, withNumbers } from '@/weat/numbers'
import PRESETS from '@/weat/numbers.json'
import THINGS from '@/weat/things.json'
import { Sandbox } from '@/weat/sandbox'
import { fallHarm } from '@/weat/walk'
import './weatEconomy'
import { VILLAGE } from './weatVillage'

afterEach(() => setNumbers({}))

/** Chance that goes the same way each time. */
const chance = () => {
  let at = 7
  return () => (at = (at * 16807) % 2147483647) / 2147483647
}
const inputsOf = (f: (typeof FUNCTIONS)[number]) => {
  const inputs = f.trial?.inputs ?? []
  const all = (of: (i: (typeof inputs)[number]) => number) => Object.fromEntries(inputs.map((i) => [i.key, of(i)]))
  return [givenOf({ inputs }), all((i) => ('options' in i ? i.options[0].value : i.from)), all((i) => ('options' in i ? i.options.at(-1)!.value : i.to))]
}
/** All that is drawn and told of a function, with the numbers as they are: each a number that can be shown, none less than none. */
function look(f: (typeof FUNCTIONS)[number], draws: number) {
  const wrong: string[] = []
  const see = (where: string, v: number | string | null, isLoss = false) => {
    if (typeof v === 'number' && (!Number.isFinite(v) || (v < 0 && !isLoss))) wrong.push(`${where}: ${v}`)
  }
  const seeCurve = (c: Curve) => {
    const lines = c.lines()
    expect(lines.length).toBeLessThanOrEqual(4)
    for (let i = 0; i <= 20; i++) {
      const x = c.x.from + ((c.x.to - c.x.from) * i) / 20
      for (const l of lines) see(`${c.name} ${l.name} (${x})`, l.of(c.x.isWhole ? Math.round(x) : x))
    }
  }
  f.curves?.forEach(seeCurve)
  for (const b of f.bars ?? []) for (const { name, value } of b.of()) see(`${b.name} ${name}`, value)
  for (const given of inputsOf(f)) {
    if (f.trial?.curve) seeCurve(f.trial.curve(given))
    for (const { name, value } of f.trial?.facts?.(given) ?? []) see(`${name} ${JSON.stringify(given)}`, value)
    const rnd = chance()
    for (let i = 0; i < draws; i++) for (const name of f.trial?.draw?.of(given, rnd) ?? []) if (!name || name.includes('undefined') || name.includes('NaN')) wrong.push(`draw ${name}`)
  }
  return wrong
}

it('shows every function whose numbers may be set, and names each number', () => {
  // (One whose every number is set elsewhere has none here.)
  expect(FUNCTIONS.filter((f) => Object.keys(f.params).length).map((f) => f.id).toSorted()).toEqual(functionIds().toSorted())
  for (const f of FUNCTIONS) {
    expect(Object.keys(f.params).toSorted(), f.id).toEqual(numberKeys(f.id).toSorted())
    for (const [, key] of f.formula.join().matchAll(/\{(\w+)\}/g)) expect(Object.keys({ ...f.params, ...f.others }), f.id).toContain(key)
    // (Its id is in the address, between slashes.)
    expect(f.id).toMatch(/^[\w-]+$/)
  }
})

describe.each(FUNCTIONS.map((f) => [f.id, f] as const))('%s', (id, f) => {
  const keys = numberKeys(id)
  const at = (of: (key: string) => number): NumberEdits => ({ [id]: Object.fromEntries(keys.map((key) => [key, of(key)])) })
  const edits: [string, NumberEdits][] = [
    ['as by default', {}],
    ['all at their least', at((key) => boundsOf(id, key).min)],
    ['all at their most', at((key) => boundsOf(id, key).max)],
    ...keys.flatMap((key): [string, NumberEdits][] => [[`${key} at its least`, { [id]: { [key]: boundsOf(id, key).min } }], [`${key} at its most`, { [id]: { [key]: boundsOf(id, key).max } }]]),
  ]
  it('is a number that can be, wherever in their bounds its numbers are', () => {
    for (const [name, e] of edits) expect(withNumbers(e, () => look(f, 3)), name).toEqual([])
  })
})

it('has by default what numbers.json and things.json say, and nothing is there that no function goes by', () => {
  expect(NUMBER_DEFAULTS).toEqual({ ...PRESETS, ...THINGS })
})

it('is as edited, and as it was once more', () => {
  expect(fallHarm(6, 1)).toBeCloseTo(25)
  setNumbers({ fall: { safe: 5 } })
  expect(fallHarm(6, 1)).toBeCloseTo(100 / 12)
  // (A draft is drawn, and nothing of it stays.)
  expect(withNumbers({ fall: { safe: 6 } }, () => fallHarm(6, 1))).toBe(0)
  expect(fallHarm(6, 1)).toBeCloseTo(100 / 12)
  setNumbers({})
  expect(fallHarm(6, 1)).toBeCloseTo(25)
})

it('keeps only what is not as by default, and takes nothing else', () => {
  expect(numberEditsOf({ fall: { safe: 5, each: firstOf('fall', 'each') } })).toEqual({ fall: { safe: 5 } })
  expect(numberEditsOf({ fall: { safe: firstOf('fall', 'safe') } })).toEqual({})
  for (const wrong of [null, [], { fall: { safe: -1 } }, { fall: { safe: Infinity } }, { fall: { safe: NaN } }, { fall: { safe: '5' } }, { fall: { other: 1 } }, { other: {} }, { fall: 3 }, { levels: { first: 10.5 } }]) expect(numberEditsOf(wrong)).toBeNull()
  // (Kept by a version that knew others.)
  expect(numberEditsOf({ fall: { safe: 5, other: 1 }, other: { a: 1 } }, true)).toEqual({ fall: { safe: 5 } })
  expect(mayBe('toString', 'length', 1)).toBe(false)
})

it('are told in words, in the log too', () => {
  expect([objectText('function', 'fall', null), attributeText('function', 'safe', 'fall'), valueText('function', 'safe', 5, 'fall')]).toEqual(['坠落伤害', '安全高度', '5 米'])
  expect(textOf({ isShare: true }, 0.125)).toBe('12.5%')
})

it('are told by the world to everyone, once, and to whoever comes later', async () => {
  const w = new World(await Sandbox.make(variant), VILLAGE, undefined, undefined, () => 0, undefined, { isBuildable: false, hasRobots: false })
  expect(w.hello(w.join('a', '甲')).numbers).toEqual({})
  w.drain()
  const numbers = { fall: { safe: 5 } }
  w.setNumbers(numbers)
  w.setNumbers(structuredClone(numbers))
  expect(w.drain().all.news.filter((n) => n.t === 'numbers')).toEqual([{ t: 'numbers', numbers }])
  expect(fallHarm(6, 1)).toBeCloseTo(100 / 12)
  expect(w.hello(w.join('b', '乙')).numbers).toEqual(numbers)
})
