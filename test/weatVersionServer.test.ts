// Weat's version number, as the worker reads it (worker/weatVersion.ts).

import { expect, test } from 'vitest'

import { weatVersion } from '../worker/weatVersion'

test('it is read from the build, and asks again after no answer', async () => {
  const weat = { number: '0.7.3', commit: 'abc' }
  const answers = [new Response('', { status: 404 }), Response.json({ version: 'x', protocol: 1, weat })]
  const env = { ASSETS: { fetch: async () => answers.shift()! } as unknown as Fetcher }
  expect([await weatVersion(env), await weatVersion(env), await weatVersion(env)]).toEqual([null, weat, weat])
})
