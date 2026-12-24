// What is kept of an error nothing caught (src/shared/errors.ts): what it says and where in the code, and nothing of who met it.

import { expect, test } from 'vitest'

import { framesOf, idOf, placeOf, problemOf, redacted } from '@/shared/errors'

test('what may be a player’s is taken out, and what is the code’s stays', () => {
  const cases: [string, string][] = [
    ["TypeError: Cannot read properties of undefined (reading 'pack')", "TypeError: Cannot read properties of undefined (reading 'pack')"],
    ['TypeError: fits is not a function', 'TypeError: fits is not a function'],
    ['no answer to use: 503', 'no answer to use: #'],
    ['stands at 1204.5, -88', 'stands at #, #'],
    ['weatV2 is not defined', 'weatV2 is not defined'],
    ['SyntaxError: Unexpected token \'h\', "hello wor"... is not valid JSON', "SyntaxError: Unexpected token '‹…›', \"‹…›\"... is not valid JSON"],
    ['said "come to my house" to a@b.co', 'said "‹…›" to ‹…›'],
    ['said 「今晚见」', 'said 「‹…›」'],
    ['GET https://x.io/api/weat?token=abc failed', 'GET https://x.io/api/weat failed'],
    ['player 5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30 is gone', 'player ‹…› is gone'],
    ['key sk_live_9f8a7b6c5d4e3f2a1b', 'key ‹…›'],
  ]
  for (const [text, kept] of cases) expect(redacted(text), text).toBe(kept)
  expect(redacted('winter cannot trade with 妹妹', ['winter', '妹妹', ''])).toBe('‹…› cannot trade with ‹…›')
  expect(redacted('x'.repeat(1000))).toHaveLength(300)
})

test('of a stack, the frames: by name, and by the file’s name alone', () => {
  const v8 = 'TypeError: winter said "x"\n    at World.tick (file:///home/a/games/worker/index.js:120:7)\n    at async Ae (https://x.io/_astro/Weat.B1x-_9.js:1:2345)\n    at https://x.io/_astro/a.js?v=1:3:4\n    at new Foo (<anonymous>)\n  winter was here'
  expect(framesOf(v8)).toEqual(['World.tick (index.js:120:7)', 'Ae (Weat.B1x-_9.js:1:2345)', '<anonymous> (a.js:3:4)'])
  expect(framesOf('tick@https://x.io/_astro/a.js:1:2\n@https://x.io/_astro/b.js:3:4\nnothing')).toEqual(['tick (a.js:1:2)', '<anonymous> (b.js:3:4)'])
  expect(framesOf(undefined)).toEqual([])
  expect(framesOf(new Error('x').stack)[0]).toMatch(/\(errors\.test\.ts:\d+:\d+\)$/)
})

test('a page is told by its words alone', () => {
  expect([placeOf('/weat/'), placeOf('/api/gandengyan/AB12/ws'), placeOf('/weat/admin/?user=u1#users')]).toEqual(['/weat/', '/api/gandengyan/‹…›/ws', '/weat/admin/'])
})

test('it is known again by where it was and what it says, not by the build', () => {
  const one = problemOf('server', 'world', new TypeError('stands at 5'))
  expect(one.text).toBe('TypeError: stands at #')
  expect(idOf(problemOf('server', 'world', new TypeError('stands at 7')))).toBe(idOf(one))
  expect(idOf({ ...one, stack: 'other' })).toBe(idOf(one))
  expect(new Set([one, { ...one, place: 'x' }, { ...one, side: 'browser' as const }, { ...one, text: 'y' }].map(idOf)).size).toBe(4)
})
