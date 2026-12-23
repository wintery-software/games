// An account's username (worker/auth.ts): one is given at the start, and the player changes it once.

import { expect, test } from 'vitest'

import { d1, migrated } from './d1'

import { handleAuth, type AuthEnv } from '../worker/auth'

test('a username changes once; one that is taken is not that once', async () => {
  const origin = 'http://localhost:1'
  const env = { DB: d1(migrated()), DEV_ORIGINS: origin } as unknown as AuthEnv
  let Cookie = ''
  const ask = async (path: string, body: object) => {
    const res = (await handleAuth(new Request(origin + path, { method: 'POST', headers: { Cookie }, body: JSON.stringify(body) }), env))!
    Cookie = res.headers.get('Set-Cookie')?.split(';')[0] ?? Cookie
    return { status: res.status, user: ((await res.json()) as { user?: object }).user }
  }
  await ask('/api/auth/dev', { username: 'taken' })
  expect((await ask('/api/auth/dev', { username: 'first' })).user).toMatchObject({ usernameChangedAt: null })
  expect((await ask('/api/me/username', { username: 'taken' })).status).toBe(409)
  expect((await ask('/api/me/username', { username: 'second' })).user).toMatchObject({ username: 'second', usernameChangedAt: expect.any(Number) })
  expect((await ask('/api/me/username', { username: 'third' })).status).toBe(403)
  expect((await ask('/api/me/name', { name: '乙' })).status).toBe(200)
})
