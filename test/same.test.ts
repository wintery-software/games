import { expect, test } from 'vitest'

import { isSame } from '@/shared/same'

test('two values of JSON are the same whatever order their keys come in, but not their items', () => {
  expect(isSame({ a: 1, b: [{ c: null, d: 'x' }] }, { b: [{ d: 'x', c: null }], a: 1 })).toBe(true)
  for (const [a, b] of [[[1, 2], [2, 1]], [{ a: 1 }, { a: 1, b: 2 }], [{ a: undefined }, { b: 1 }], [[], {}], [null, {}], [1, '1']]) expect(isSame(a, b), JSON.stringify([a, b])).toBe(false)
})
