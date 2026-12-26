// The players of the other site are this one's too (worker/peer.ts): two sites, each with its own database, that ask each other.

import { createHash, generateKeyPairSync, sign } from 'node:crypto'

import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { d1, migrated } from './d1'

import { handleAuth, type AuthEnv } from '../worker/auth'

const SITE = 'https://games.wintery.io'
const PEER = 'https://peer.example'
const KEY = 'k'.repeat(32)
const base64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')

const site = () => {
  const db = migrated()
  return { db, env: { DB: d1(db), PEER_ORIGIN: PEER, PEER_KEY: KEY, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' } as unknown as AuthEnv & { SUPER_ADMIN_ID?: string } }
}
let here = site()
let there = site()
/** The Google account the browser is signed in to; whether the other site answers. */
let sub = 'g1'
let isPeerUp = true

beforeEach(() => {
  here = site()
  there = site()
  isPeerUp = true
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (String(url).startsWith(PEER)) return isPeerUp ? await handleAuth(new Request(url, init), there.env) : new Response('', { status: 502 })
    return Response.json({ id_token: `h.${base64url(JSON.stringify({ sub, aud: 'id', iss: 'accounts.google.com', exp: Date.now() / 1000 + 60 }))}.s` })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type Site = ReturnType<typeof site>
const addUser = ({ db }: Site, id: string, username: string) => void db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 1)').run(id, username, username)
const addGoogle = ({ db }: Site, userId: string, s: string) => void db.prepare('INSERT INTO google (sub, user_id) VALUES (?, ?)').run(s, userId)
const users = ({ db }: Site) => db.prepare('SELECT id, username FROM users ORDER BY id').all().map((u) => `${u.id} ${u.username}`)

/** A passkey, made for the account `userId` of `at`. */
function passkey(at: Site, userId: string, id = base64url(`passkey of ${userId}`)) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const { x, y } = publicKey.export({ format: 'jwk' })
  // (COSE: an EC2 key, ES256, P-256.)
  const cose = Buffer.concat([Buffer.from('a5010203262001215820', 'hex'), Buffer.from(x!, 'base64url'), Buffer.from('225820', 'hex'), Buffer.from(y!, 'base64url')])
  at.db.prepare('INSERT INTO passkeys (id, user_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, 0, NULL, 1)').run(id, userId, base64url(cose))
  return (challenge: string) => {
    const authenticatorData = Buffer.concat([createHash('sha256').update('wintery.io').digest(), Buffer.from([5, 0, 0, 0, 0])])
    const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: SITE }))
    const signature = sign('sha256', Buffer.concat([authenticatorData, createHash('sha256').update(clientData).digest()]), privateKey)
    // (`userHandle`: the account it was made for, on the site it was made on.)
    return { id, rawId: id, type: 'public-key', clientExtensionResults: {}, response: { authenticatorData: base64url(authenticatorData), clientDataJSON: base64url(clientData), signature: base64url(signature), userHandle: base64url(userId) } }
  }
}

const post = (path: string, body: object = {}) => handleAuth(new Request(SITE + path, { method: 'POST', headers: { Origin: SITE }, body: JSON.stringify(body) }), here.env)
/** Signs in to this site: the account's id, or the answer's status. */
async function withPasskey(key: ReturnType<typeof passkey>) {
  const { ticket, options } = (await (await post('/api/auth/passkey/sign-in'))!.json()) as { ticket: string; options: { challenge: string } }
  const res = (await post('/api/auth/passkey/sign-in/verify', { ticket, response: key(options.challenge) }))!
  return res.ok ? ((await res.json()) as { user: { id: string } }).user.id : res.status
}
/** Back from Google: the account's id, or where the page is sent. */
async function withGoogle(s: string) {
  sub = s
  const start = await handleAuth(new Request(`${SITE}/api/auth/google`), here.env)
  const state = new URL(start!.headers.get('Location')!).searchParams.get('state')
  const res = (await handleAuth(new Request(`${SITE}/api/auth/google/callback?code=c&state=${state}`, { headers: { Cookie: `gstate=${state}` } }), here.env))!
  const sid = res.headers.getSetCookie().find((c) => c.startsWith('sid='))
  if (!sid) return res.headers.get('Location')
  return ((await (await handleAuth(new Request(`${SITE}/api/me`, { headers: { Cookie: sid } }), here.env))!.json()) as { user: { id: string } }).user.id
}

test('a passkey of this site opens the account it is kept for, whichever it was made for', async () => {
  addUser(here, 'a', 'snow')
  addUser(there, 'b', 'snow')
  const key = passkey(there, 'b')
  here.db.prepare('INSERT INTO passkeys (id, user_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, 0, NULL, 1)').run(base64url('passkey of b'), 'a', there.db.prepare('SELECT public_key AS k FROM passkeys').get()!.k as string)
  here.env.SUPER_ADMIN_ID = 'a'
  expect(await withPasskey(key)).toBe('a')
})

test('a player of the other site signs in with what they have there, and has the same account here', async () => {
  addUser(there, 'b', 'snow-2')
  const key = passkey(there, 'b')
  addGoogle(there, 'b', 'g1')
  expect(await withPasskey(key)).toBe('b')
  expect(users(here)).toEqual(['b snow-2'])
  expect(await withGoogle('g1')).toBe('b')
  // Known here from now on.
  isPeerUp = false
  expect(await withPasskey(key)).toBe('b')
  expect(await withGoogle('g1')).toBe('b')
})

test('the same Google account joins two accounts, once', async () => {
  addUser(here, 'a', 'snow')
  addGoogle(here, 'a', 'g1')
  addUser(there, 'b', 'rain')
  addGoogle(there, 'b', 'g1')
  addUser(there, 'c', 'hail')
  addGoogle(there, 'c', 'g2')
  addGoogle(here, 'a', 'g2')
  expect(await withPasskey(passkey(there, 'b'))).toBe('a')
  expect(here.db.prepare('SELECT user_id, peer_id FROM account_peers').all().map((r) => ({ ...r }))).toEqual([{ user_id: 'a', peer_id: 'b' }])
  // (`a` is another's already: `c` has one of their own.)
  expect(await withPasskey(passkey(there, 'c'))).toBe('c')
})

test('the account joined to theirs is theirs, whichever site has it so', async () => {
  addUser(here, 'a', 'snow')
  addUser(there, 'b', 'rain')
  there.db.prepare("INSERT INTO account_peers VALUES ('b', 'a', 1)").run()
  expect(await withPasskey(passkey(there, 'b'))).toBe('a')
})

test('nothing but that opens an account of this site: not its username, nor a false signature, nor an admin’s', async () => {
  addUser(here, 'a', 'snow')
  addUser(there, 'b', 'snow')
  const key = passkey(there, 'b')
  expect(await withPasskey(key)).toBe(404)
  addGoogle(there, 'b', 'g1')
  expect(await withGoogle('g1')).toBe('/?signin=new')
  addUser(there, 'c', 'hail')
  passkey(there, 'c')
  const other = site()
  addUser(other, 'c', 'hail')
  const forged = passkey(other, 'c')
  expect(await withPasskey(forged)).toBe(400)
  // The super admin's, and an admin's.
  addGoogle(here, 'a', 'g9')
  addGoogle(there, 'b', 'g9')
  here.env.SUPER_ADMIN_ID = 'a'
  expect(await withPasskey(key)).toBe(404)
  addGoogle(there, 'b', 'g3')
  expect(await withGoogle('g3')).toBe('/?signin=google')
  delete here.env.SUPER_ADMIN_ID
  here.db.prepare("INSERT INTO admins (user_id, added_at) VALUES ('a', 1)").run()
  expect(await withPasskey(key)).toBe(404)
  expect(users(here)).toEqual(['a snow'])
  expect(here.db.prepare('SELECT * FROM passkeys').all()).toEqual([])
  expect(here.db.prepare('SELECT * FROM account_peers').all()).toEqual([])
})

test('a username of the other site is taken; one that does not answer keeps no one from a new account, and its passkeys are not said to be no one’s', async () => {
  addUser(there, 'b', 'snow')
  const key = passkey(there, 'b')
  const make = async () => (await post('/api/auth/passkey/new', { username: 'snow', name: '甲' }))!.status
  expect(await make()).toBe(409)
  isPeerUp = false
  expect(await make()).toBe(200)
  expect(await withPasskey(key)).toBe(503)
  // With no key set, there is no other site.
  delete here.env.PEER_KEY
  expect(await withPasskey(key)).toBe(404)
})

test('only the other site is answered, by the key', async () => {
  addUser(here, 'a', 'snow')
  addGoogle(here, 'a', 'g1')
  const ask = async (body: object, key?: string) => {
    const res = (await handleAuth(new Request(`${SITE}/api/auth/peer`, { method: 'POST', headers: key === undefined ? {} : { Authorization: `Bearer ${key}` }, body: JSON.stringify(body) }), here.env))!
    return [res.status, await res.json()]
  }
  const user = { id: 'a', username: 'snow', name: 'snow' }
  expect(await ask({ google: 'g1' }, KEY)).toEqual([200, { user, peerId: null, google: ['g1'], passkey: null }])
  expect(await ask({ username: 'rain' }, KEY)).toEqual([404, { error: 'unknown' }])
  expect(await ask({ username: { a: 1 } }, KEY)).toEqual([400, { error: 'bad request' }])
  for (const key of [undefined, '', 'wrong']) expect(await ask({ username: 'snow' }, key)).toEqual([404, { error: 'not found' }])
  here.env.PEER_KEY = 'short'
  expect(await ask({ username: 'snow' }, 'short')).toEqual([404, { error: 'not found' }])
})
