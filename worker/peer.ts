// The players of Weat (weat.wintery.io) are this site's too, and the other way round. Each site has its own accounts, and asks the
// other, server to server, about a passkey, a Google account or a username it does not know:
//
//   POST /api/auth/peer     { passkey: id } | { google: sub } | { username }, with `Authorization: Bearer <PEER_KEY>`
//     200 { user: { id, username, name }, peerId, google, passkey: { publicKey, counter, transports } | null }
//         `peerId`: their account on the site that asks, if the two are joined; `google`: the Google accounts linked to it;
//         `passkey`: of one asked for
//     404 { error: 'unknown' }      no one's. Any other answer tells nothing, as if there were none
//     404 { error: 'not found' }    a wrong key, or this is off
//
// It says whose something is, never that whoever shows it is that player: that is proved to this site first (auth.ts). They are
// then signed in, asked nothing: to the account here joined to theirs, or with the same Google account (which joins the two), or
// to a new one with the same id, username and name. A username or a passkey's id the same is no proof: anyone may make one so.
// An admin's account takes nothing on the other site's word.
//
// It is all off without PEER_ORIGIN (the other site's address) and PEER_KEY (a secret the two sites share, of 32 characters or more).

import { sha256, type AuthEnv } from './auth'

const ANSWER_MS = 4000
const KEY_LENGTH_MIN = 32

/** What a player signs in with, as the tables keep it. */
export type Credential = { sub: string } | { id: string; publicKey: string; counter: number; transports: string | null }
export type PeerAccount = {
  user: { id: string; username: string; name: string }
  peerId: string | null
  google: string[]
  passkey: { publicKey: string; counter: number; transports: string | null } | null
}

const isOn = (env: AuthEnv) => !!env.PEER_ORIGIN && !!env.PEER_KEY && env.PEER_KEY.length >= KEY_LENGTH_MIN

/** Whose it is on the other site; null: no one's (or this is off). Throws if the other site gives no answer. */
export async function askPeer(env: AuthEnv, about: { passkey: string } | { google: string } | { username: string }): Promise<PeerAccount | null> {
  if (!isOn(env)) return null
  const res = await fetch(`${env.PEER_ORIGIN}/api/auth/peer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'account-peer', Authorization: `Bearer ${env.PEER_KEY}` },
    body: JSON.stringify(about),
    // (The key goes to that address alone. A Worker of this compatibility date has no 'error'.)
    redirect: 'manual',
    signal: AbortSignal.timeout(ANSWER_MS),
  })
  const said = (await res.json().catch(() => null)) as (PeerAccount & { error?: string }) | null
  if (res.status === 200 && said?.user?.id && Array.isArray(said.google)) return said
  if (res.status === 404 && said?.error === 'unknown') return null
  throw new Error(`peer: no answer (${res.status})`)
}

/** The other site asks. */
export async function answerPeer(request: Request, env: AuthEnv): Promise<Response> {
  const key = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  // (Hashes compared, so that the time it takes tells nothing of the key.)
  if (request.method !== 'POST' || !isOn(env) || (await sha256(key)) !== (await sha256(env.PEER_KEY!))) return Response.json({ error: 'not found' }, { status: 404 })
  const about = ((await request.json().catch(() => null)) ?? {}) as { passkey?: unknown; google?: unknown; username?: unknown }
  const value = about.passkey ?? about.google ?? about.username
  if (typeof value !== 'string') return Response.json({ error: 'bad request' }, { status: 400 })
  const [columns, whose] = about.passkey
    ? [', k.public_key AS publicKey, k.counter, k.transports', 'passkeys k JOIN users u ON u.id = k.user_id LEFT JOIN account_peers p ON p.user_id = u.id WHERE k.id = ?']
    : ['', about.google ? 'google g JOIN users u ON u.id = g.user_id LEFT JOIN account_peers p ON p.user_id = u.id WHERE g.sub = ?' : 'users u LEFT JOIN account_peers p ON p.user_id = u.id WHERE u.username = ?']
  const found = await env.DB.prepare(`SELECT u.id, u.username, u.name, p.peer_id AS peerId${columns} FROM ${whose}`)
    .bind(value)
    .first<PeerAccount['user'] & { peerId: string | null } & Partial<NonNullable<PeerAccount['passkey']>>>()
  if (!found) return Response.json({ error: 'unknown' }, { status: 404 })
  const google = (await env.DB.prepare('SELECT sub FROM google WHERE user_id = ?').bind(found.id).all<{ sub: string }>()).results.map((g) => g.sub)
  const { id, username, name, peerId, publicKey, counter = 0, transports = null } = found
  return Response.json({ user: { id, username, name }, peerId, google, passkey: publicKey ? { publicKey, counter, transports } : null } satisfies PeerAccount, { headers: { 'Cache-Control': 'no-store' } })
}

/** The id of their account here: the one joined to that of the other site, here or there, or the one begun here from it; else the oldest with the same Google account that is joined to none. */
export async function accountOf(env: AuthEnv, { user, peerId, google }: PeerAccount) {
  const here = await env.DB.prepare(
    `SELECT u.id FROM users u LEFT JOIN account_peers p ON p.user_id = u.id
     WHERE p.peer_id = ?1 OR u.id IN (?1, ?2) OR (p.peer_id IS NULL AND u.id IN (SELECT user_id FROM google WHERE sub IN (SELECT value FROM json_each(?3))))
     ORDER BY p.peer_id IS ?1 DESC, u.id = ?1 DESC, u.id IS ?2 DESC, u.created_at LIMIT 1`,
  )
    .bind(user.id, peerId, JSON.stringify(google))
    .first<{ id: string }>()
  return here?.id ?? null
}

/** The account may be signed in to by this too from now on. */
export const keep = (env: AuthEnv, userId: string, c: Credential) =>
  'sub' in c
    ? env.DB.prepare('INSERT INTO google (sub, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(c.sub, userId)
    : env.DB.prepare('INSERT INTO passkeys (id, user_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(c.id, userId, c.publicKey, c.counter, c.transports, Date.now())

/** The account here and that of the other site are one player's. False, and nothing done, if either is joined to another. */
export async function join(env: AuthEnv, userId: string, peerId: string, credential: Credential) {
  // (Begun here from it, they are one already.)
  if (userId !== peerId) {
    await env.DB.prepare('INSERT INTO account_peers (user_id, peer_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(userId, peerId, Date.now()).run()
    if (!(await env.DB.prepare('SELECT 1 FROM account_peers WHERE user_id = ? AND peer_id = ?').bind(userId, peerId).first())) return false
  }
  await keep(env, userId, credential).run()
  return true
}
