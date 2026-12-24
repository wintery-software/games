// An account's username (worker/auth.ts): chosen as the account is made, with Google too, and never changed.

import { afterEach, expect, test, vi } from 'vitest'

import { d1, migrated } from './d1'

import { handleAuth, type AuthEnv } from '../worker/auth'
import { SYSTEM_ID } from '../worker/system'

const SITE = 'https://games.wintery.io'

afterEach(() => vi.unstubAllGlobals())

test('a new account with Google is made once its username and name are given, and only the name changes', async () => {
  const db = migrated()
  const env = { DB: d1(db), GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' } as unknown as AuthEnv
  const cookies = new Map<string, string>()
  const ask = async (path: string, body?: object) => {
    const Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ')
    const res = await handleAuth(new Request(SITE + path, { method: body ? 'POST' : 'GET', headers: { Origin: SITE, Cookie }, body: body && JSON.stringify(body) }), env)
    for (const c of res?.headers.getSetCookie() ?? []) cookies.set(c.split('=')[0], c.split(';')[0].split('=')[1])
    return res
  }
  const claims = { sub: 'g1', aud: 'id', iss: 'accounts.google.com', exp: Date.now() / 1000 + 60 }
  vi.stubGlobal('fetch', async () => Response.json({ id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s` }))
  const withGoogle = async () => {
    await ask('/api/auth/google?back=/settings/')
    return (await ask(`/api/auth/google/callback?code=c&state=${cookies.get('gstate')}`))!.headers.get('Location')
  }
  const users = () => db.prepare('SELECT username, name FROM users WHERE id <> ?').all(SYSTEM_ID).map((u) => ({ ...u }))

  const make = async (username: string, name: string) => (await ask('/api/auth/google/new', { username, name }))!.status

  expect(await withGoogle()).toBe('/settings/?signin=new')
  expect(users()).toEqual([])
  expect(await make('1', '甲')).toBe(400)
  expect(await make('snow', ' ')).toBe(400)
  expect(await make('Snow', '甲')).toBe(200)
  expect(await make('other', '乙')).toBe(410)
  expect((await ask('/api/me/name', { name: '乙' }))!.status).toBe(200)
  // No way to change it: not an address of the accounts'.
  expect(await ask('/api/me/username', { username: 'other' })).toBeNull()
  // The same Google account again: signed in, asked nothing.
  expect(await withGoogle()).toBe('/settings/')
  expect(users()).toEqual([{ username: 'snow', name: '乙' }])
  // Another, wanting the username that is taken.
  cookies.delete('sid')
  claims.sub = 'g2'
  expect(await withGoogle()).toBe('/settings/?signin=new')
  expect(await make('snow', '丙')).toBe(409)
})

test('on a local server a username alone signs in, but never `system`', async () => {
  const db = migrated()
  const env = { DB: d1(db), DEV_ORIGINS: SITE } as unknown as AuthEnv
  const ask = async (path: string, body: object) => (await handleAuth(new Request(SITE + path, { method: 'POST', headers: { Origin: SITE }, body: JSON.stringify(body) }), env))!
  expect((await ask('/api/auth/dev', { username: 'winter' })).status).toBe(200)
  for (const username of ['system', ' System ']) expect((await ask('/api/auth/dev', { username })).status).toBe(400)
  expect((await ask('/api/auth/passkey/new', { username: 'system', name: '甲' })).status).toBe(409)
  expect(db.prepare('SELECT username FROM users').all().map((u) => u.username)).toEqual(['system', 'winter'])
  expect(db.prepare('SELECT user_id FROM sessions').all().some((s) => s.user_id === SYSTEM_ID)).toBe(false)
})
