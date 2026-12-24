// A long list a page at a time (src/shared/paging.ts), and the numbers its pages are told by (src/components/Pages.tsx).

import { expect, test } from 'vitest'

import { numbersOf } from '@/components/Pages'
import { pageFrom, pageOf, pagesOf } from '@/shared/paging'

test('a list is cut into pages, and has one though it is empty', () => {
  expect([0, 1, 20, 21].map((n) => pagesOf(n, 20))).toEqual([1, 1, 1, 2])
  expect(pageOf([1, 2, 3, 4, 5], 2, 2)).toEqual([3, 4])
  expect(pageOf([1, 2, 3], 9, 2)).toEqual([])
})
test('whatever is written in the address, it is a page', () => {
  expect([null, '', '3', '0', '-1', '1.5', 'x', '1e9'].map(pageFrom)).toEqual([1, 1, 3, 1, 1, 1, 1, 1])
})
test('the first, the last and those about the one shown are told, never one alone left out', () => {
  expect(numbersOf(1, 2)).toEqual([1, 2])
  expect(numbersOf(1, 5)).toEqual([1, 2, 3, 4, 5])
  expect(numbersOf(1, 20)).toEqual([1, 2, 3, 4, null, 20])
  expect(numbersOf(4, 20)).toEqual([1, 2, 3, 4, 5, null, 20])
  expect(numbersOf(10, 20)).toEqual([1, null, 9, 10, 11, null, 20])
  expect(numbersOf(20, 20)).toEqual([1, null, 17, 18, 19, 20])
})
