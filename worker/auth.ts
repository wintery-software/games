// Accounts: everyone signs in, with a passkey (WebAuthn) or with Google (OpenID Connect). A browser
// signed in holds a random token in an HttpOnly cookie; the database keeps only its hash.
//
//   GET  /api/me                              { user: { id, username, name, chips, totalChips, claims } | null, google, dev }
//   POST /api/auth/dev                        { username }: on a local server only, signed in by username alone
//   POST /api/me/username                     { username }: a new username; 409 if another account has it, 429
//                                             within USERNAME_DAYS of the last one chosen
//   POST /api/auth/passkey/new                { name }: options for a new passkey (a new account, or
//                                             another passkey for the one signed in)
//   POST /api/auth/passkey/new/verify         { ticket, response }
//   POST /api/auth/passkey/sign-in            options for signing in with any passkey of this site
//   POST /api/auth/passkey/sign-in/verify     { ticket, response }
//   GET  /api/auth/google?back=/path          to Google, and back to /api/auth/google/callback, then to `back`
//                                             (with ?signin=new for one with no account yet)
//   POST /api/auth/google/new                 { name }: the new account, for the one just back from Google
//   POST /api/auth/sign-out

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { isoBase64URL, isoUint8Array } from '@simplewebauthn/server/helpers'

export interface AuthEnv {
  DB: D1Database
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** On a local server, the addresses its pages are at, comma-separated (in .env, never deployed). */
  DEV_ORIGINS?: string
}

/** Where the site is served. */
const SITE = 'https://games.wintery.io'
/**
 * The passkeys' domain (WebAuthn's relying party): the whole of wintery.io, not this site alone, so
 * the same passkey signs in to every wintery.io product. Never change it: every passkey made is
 * bound to it. (A dev address keeps its own: localhost, the tailnet's name.)
 */
const PASSKEY_DOMAIN = 'wintery.io'

/**
 * `id`: a UUID, never changed. `username`: unique on the site, for finding a player; `name`: shown at the tables, shared by
 * any number, chosen as the account is made and never changed. `totalChips`: its own and those at its tables' seats (worker/seats.ts). `claims`: how many times the account has been given chips again (worker/seats.ts, claim).
 */
export type User = { id: string; username: string; name: string; chips: number; totalChips: number; claims: number }
const USER_COLUMNS = 'u.id, u.username, u.name, u.chips, u.chips + COALESCE((SELECT SUM(chips) FROM seats WHERE user_id = u.id), 0) AS totalChips, u.claims'

const COOKIE = 'sid'
/** Back from Google with no account yet: the ticket for making one. */
const GOOGLE_NEW_COOKIE = 'gnew'
const SESSION_DAYS = 365
const TICKET_MS = 10 * 60_000
/** A name: 1 to 12 characters, none of them control characters. */
export const NAME_MAX = 12

const now = () => Date.now()

function random(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

function cookie(request: Request, name: string) {
  const m = (request.headers.get('Cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))
  return m ? decodeURIComponent(m[1]) : null
}

/**
 * The address the page is at: passkeys belong to it, and Google comes back to it. The site's own.
 * On a local server, one of DEV_ORIGINS: the local server hands the Worker the site's address in
 * place of the one asked for (and as the Origin of the page's own requests), so the page says where
 * it is (`origin` in the body, or the query) and the first is taken if it says nothing. Null for a
 * request from any other site.
 */
async function siteOrigin(request: Request, env: AuthEnv) {
  const url = new URL(request.url)
  const origin = request.headers.get('Origin')
  const dev = env.DEV_ORIGINS ? env.DEV_ORIGINS.split(',').map((o) => o.trim()) : []
  if (dev.length) {
    if (origin && origin !== url.origin && !dev.includes(origin)) return null
    const said = url.searchParams.get('origin') ?? (request.method === 'POST' ? ((await request.clone().json().catch(() => ({}))) as { origin?: unknown }).origin : null)
    return typeof said === 'string' && dev.includes(said) ? said : dev[0]
  }
  return origin === SITE || (!origin && url.origin === SITE) ? SITE : null
}

function setCookie(origin: string, name: string, value: string, maxAge: number) {
  const secure = origin.startsWith('https:') ? '; Secure' : ''
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

/** A name as given, cleaned; null if it will not do. */
export function cleanName(raw: unknown) {
  if (typeof raw !== 'string') return null
  // eslint-disable-next-line no-control-regex
  const name = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ')
  const n = [...name].length
  return n >= 1 && n <= NAME_MAX ? name : null
}

/** A username: a letter, then 2 to 15 letters, digits or underscores, in lowercase. */
const USERNAME = /^[a-z][a-z0-9_]{2,15}$/
/** How long after choosing a username the account may choose another (its first, given at the start, is no choice). */
const USERNAME_DAYS = 30

/** A username as given, in lowercase; null if it will not do. */
export function cleanUsername(raw: unknown) {
  const username = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return USERNAME.test(username) ? username : null
}

const userById = (env: AuthEnv, id: string) => env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users u WHERE u.id = ?`).bind(id).first<User>()

/** The account a request comes from, by its cookie. */
export async function userOf(request: Request, env: AuthEnv): Promise<User | null> {
  const token = cookie(request, COOKIE)
  if (!token) return null
  return await env.DB.prepare(`SELECT ${USER_COLUMNS} FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?`)
    .bind(await sha256(token), now())
    .first<User>()
}

/** Signs the browser in as this account: the cookie to set. */
async function signIn(origin: string, env: AuthEnv, userId: string) {
  const token = random(32)
  await env.DB.prepare('INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), userId, now() + SESSION_DAYS * 86400_000)
    .run()
  return setCookie(origin, COOKIE, token, SESSION_DAYS * 86400)
}

/** How many digits follow the `u` of a new account's username. */
const USERNAME_DIGITS = 9

/** A username for a new account: `u`, then USERNAME_DIGITS random digits, the first not 0. */
export function newUsername() {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  const low = 10 ** (USERNAME_DIGITS - 1)
  return `u${low + (n % (9 * low))}`
}

/** A new account (its username one of its own until the player chooses one); its id. */
async function newUser(env: AuthEnv, name: string, id: string = crypto.randomUUID()) {
  // One statement each: the unique column, not a look first, keeps a username another account has out; a new one is
  // drawn until one is free.
  for (;;) {
    const done = await env.DB.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (username) DO NOTHING RETURNING id')
      .bind(id, newUsername(), name, now())
      .first<{ id: string }>()
    if (done) return id
  }
}

async function newTicket(env: AuthEnv, kind: string, challenge: string, data: object) {
  const id = random(16)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM tickets WHERE expires_at < ?').bind(now()),
    env.DB.prepare('INSERT INTO tickets (id, kind, challenge, data, expires_at) VALUES (?, ?, ?, ?, ?)').bind(id, kind, challenge, JSON.stringify(data), now() + TICKET_MS),
  ])
  return id
}

/** A ticket, once: it is used up whether or not what it was for succeeds. */
async function takeTicket(env: AuthEnv, kind: string, id: unknown) {
  if (typeof id !== 'string') return null
  const t = await env.DB.prepare('DELETE FROM tickets WHERE id = ? AND kind = ? AND expires_at > ? RETURNING challenge, data')
    .bind(id, kind, now())
    .first<{ challenge: string; data: string }>()
  return t ? { challenge: t.challenge, data: JSON.parse(t.data) as Record<string, string> } : null
}

const json = (body: unknown, init: ResponseInit = {}) => Response.json(body, init)
const bad = (why = 'bad request', status = 400) => json({ error: why }, { status })

/** Answers an /api/me or /api/auth request; null for any other path. */
export async function handleAuth(request: Request, env: AuthEnv): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname
  if (!path.startsWith('/api/auth/') && path !== '/api/me' && path !== '/api/me/username') return null
  // A POST only from the site's own pages (cookies are SameSite=Lax; this closes the rest).
  const origin = await siteOrigin(request, env)
  if (!origin) return bad('origin', 403)
  const rpID = origin === SITE ? PASSKEY_DOMAIN : new URL(origin).hostname

  if (path === '/api/me' && request.method === 'GET') {
    return json(
      { user: await userOf(request, env), google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), dev: !!env.DEV_ORIGINS },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }

  // A local server only (DEV_ORIGINS is never set on the site): the account by this username, or a new one, named so.
  if (path === '/api/auth/dev' && request.method === 'POST') {
    if (!env.DEV_ORIGINS) return bad('not found', 404)
    const username = cleanUsername(((await request.json().catch(() => ({}))) as { username?: unknown }).username)
    if (!username) return bad('username')
    const [, found] = await env.DB.batch<User>([
      env.DB.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (username) DO NOTHING').bind(crypto.randomUUID(), username, username, now()),
      env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users u WHERE u.username = ?`).bind(username),
    ])
    const user = found.results[0]
    return json({ user }, { headers: { 'Set-Cookie': await signIn(origin, env, user.id) } })
  }

  if (path === '/api/me/username' && request.method === 'POST') {
    const user = await userOf(request, env)
    if (!user) return bad('signed out', 401)
    const username = cleanUsername(((await request.json().catch(() => ({}))) as { username?: unknown }).username)
    if (!username) return bad('username')
    // One statement: the unique column, not a look first, keeps two accounts from taking the same one, and the time
    // in it keeps a second change within USERNAME_DAYS out.
    let done
    try {
      done = await env.DB.prepare('UPDATE users SET username = ?1, username_changed_at = ?2 WHERE id = ?3 AND (username_changed_at IS NULL OR username_changed_at <= ?2 - ?4) RETURNING id')
        .bind(username, now(), user.id, USERNAME_DAYS * 86400_000)
        .first()
    } catch {
      return bad('taken', 409)
    }
    if (!done) return bad('soon', 429)
    return json({ user: { ...user, username } })
  }

  if (path === '/api/auth/sign-out' && request.method === 'POST') {
    const token = cookie(request, COOKIE)
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(await sha256(token)).run()
    return json({ ok: true }, { headers: { 'Set-Cookie': setCookie(origin, COOKIE, '', 0) } })
  }

  // ── Passkeys ──────────────────────────────────────────────────────────────

  if (path === '/api/auth/passkey/new' && request.method === 'POST') {
    const user = await userOf(request, env)
    const body = (await request.json().catch(() => ({}))) as { name?: unknown }
    const name = user ? user.name : cleanName(body.name)
    if (!name) return bad('name')
    // The account the passkey is for: the one signed in, or a new one made once it is verified.
    const userId = user ? user.id : crypto.randomUUID()
    const existing = user ? await env.DB.prepare('SELECT id, transports FROM passkeys WHERE user_id = ?').bind(user.id).all<{ id: string; transports: string | null }>() : null
    const options = await generateRegistrationOptions({
      rpName: 'wintery.io',
      rpID,
      userName: name,
      userDisplayName: name,
      userID: isoUint8Array.fromUTF8String(userId),
      attestationType: 'none',
      excludeCredentials: (existing?.results ?? []).map((p) => ({ id: p.id, transports: p.transports ? (p.transports.split(',') as AuthenticatorTransport[]) : undefined })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
    })
    const ticket = await newTicket(env, 'passkey-new', options.challenge, { userId, name, existing: user ? '1' : '' })
    return json({ ticket, options })
  }

  if (path === '/api/auth/passkey/new/verify' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { ticket?: unknown; response?: RegistrationResponseJSON }
    const t = await takeTicket(env, 'passkey-new', body.ticket)
    if (!t || !body.response) return bad('ticket')
    let verification
    try {
      verification = await verifyRegistrationResponse({ response: body.response, expectedChallenge: t.challenge, expectedOrigin: origin, expectedRPID: rpID })
    } catch {
      return bad('passkey')
    }
    if (!verification.verified || !verification.registrationInfo) return bad('passkey')
    const { credential } = verification.registrationInfo
    const userId = t.data.userId
    if (t.data.existing) {
      // Still signed in as that account?
      const user = await userOf(request, env)
      if (!user || user.id !== userId) return bad('signed out', 401)
    } else {
      await newUser(env, t.data.name, userId)
    }
    await env.DB.prepare('INSERT INTO passkeys (id, user_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(credential.id, userId, isoBase64URL.fromBuffer(credential.publicKey), credential.counter, credential.transports?.join(',') ?? null, now())
      .run()
    const headers = t.data.existing ? undefined : { 'Set-Cookie': await signIn(origin, env, userId) }
    return json({ user: await userById(env, userId) }, { headers })
  }

  if (path === '/api/auth/passkey/sign-in' && request.method === 'POST') {
    const options = await generateAuthenticationOptions({ rpID, userVerification: 'preferred', allowCredentials: [] })
    const ticket = await newTicket(env, 'passkey-sign-in', options.challenge, {})
    return json({ ticket, options })
  }

  if (path === '/api/auth/passkey/sign-in/verify' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { ticket?: unknown; response?: AuthenticationResponseJSON }
    const t = await takeTicket(env, 'passkey-sign-in', body.ticket)
    if (!t || !body.response || typeof body.response.id !== 'string') return bad('ticket')
    const key = await env.DB.prepare('SELECT id, user_id, public_key, counter, transports FROM passkeys WHERE id = ?')
      .bind(body.response.id)
      .first<{ id: string; user_id: string; public_key: string; counter: number; transports: string | null }>()
    if (!key) return bad('unknown passkey', 404)
    let verification
    try {
      verification = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: t.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: key.id,
          publicKey: isoBase64URL.toBuffer(key.public_key),
          counter: key.counter,
          transports: key.transports ? (key.transports.split(',') as AuthenticatorTransport[]) : undefined,
        },
      })
    } catch {
      return bad('passkey')
    }
    if (!verification.verified) return bad('passkey')
    await env.DB.prepare('UPDATE passkeys SET counter = ? WHERE id = ?').bind(verification.authenticationInfo.newCounter, key.id).run()
    const headers = { 'Set-Cookie': await signIn(origin, env, key.user_id) }
    return json({ user: await userById(env, key.user_id) }, { headers })
  }

  // ── Google ────────────────────────────────────────────────────────────────

  if (path === '/api/auth/google' && request.method === 'GET') {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return bad('google', 503)
    const back = url.searchParams.get('back') ?? '/'
    const state = random(16)
    const verifier = random(32)
    const challenge = isoBase64URL.fromBuffer(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
    await newTicket(env, 'google', state, { verifier, origin, back: back.startsWith('/') && !back.startsWith('//') ? back : '/' })
    const to = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    to.search = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: `${origin}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString()
    // The state is this browser's: Google sends it back, and the cookie has to match it.
    return new Response(null, { status: 302, headers: { Location: to.toString(), 'Set-Cookie': setCookie(origin, 'gstate', state, 600) } })
  }

  if (path === '/api/auth/google/callback' && request.method === 'GET') {
    const state = url.searchParams.get('state')
    const code = url.searchParams.get('code')
    // Back where the sign-in was asked for (an invitation's address with it), saying it failed (or, `new`, that there is no account yet).
    let back = '/'
    const failed = (why: string, headers?: HeadersInit) => {
      const to = new URL(back, url.origin)
      to.searchParams.set('signin', why)
      return new Response(null, { status: 302, headers: { ...headers, Location: to.pathname + to.search } })
    }
    if (!state || state !== cookie(request, 'gstate')) return failed('state')
    const rows = await env.DB.prepare("DELETE FROM tickets WHERE kind = 'google' AND challenge = ? AND expires_at > ? RETURNING data").bind(state, now()).first<{ data: string }>()
    if (!rows) return failed('google')
    const t = JSON.parse(rows.data) as { verifier: string; origin: string; back: string }
    back = t.back
    // (No code: the player said no on Google's page.)
    if (!code || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return failed('google')
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${t.origin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
        code_verifier: t.verifier,
      }),
    })
    if (!res.ok) return failed('google')
    const { id_token } = (await res.json()) as { id_token?: string }
    // Straight from Google's token endpoint over TLS: its claims are Google's (OpenID Connect Core 3.1.3.7).
    const claims = id_token ? (JSON.parse(new TextDecoder().decode(isoBase64URL.toBuffer(id_token.split('.')[1]))) as { sub?: string; aud?: string; iss?: string; exp?: number }) : null
    if (!claims?.sub || claims.aud !== env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss ?? '') || (claims.exp ?? 0) * 1000 < now()) return failed('google')
    let userId = (await env.DB.prepare('SELECT user_id FROM google WHERE sub = ?').bind(claims.sub).first<{ user_id: string }>())?.user_id
    if (!userId) {
      // Signed in already (with a passkey): Google is added to that account; else a new account, once the page has asked its name.
      userId = (await userOf(request, env))?.id
      if (!userId) return failed('new', { 'Set-Cookie': setCookie(t.origin, GOOGLE_NEW_COOKIE, await newTicket(env, 'google-new', claims.sub, {}), TICKET_MS / 1000) })
      await env.DB.prepare('INSERT INTO google (sub, user_id) VALUES (?, ?)').bind(claims.sub, userId).run()
    }
    const headers = new Headers({ Location: t.back })
    headers.append('Set-Cookie', await signIn(t.origin, env, userId))
    headers.append('Set-Cookie', setCookie(t.origin, 'gstate', '', 0))
    return new Response(null, { status: 302, headers })
  }

  if (path === '/api/auth/google/new' && request.method === 'POST') {
    const name = cleanName(((await request.json().catch(() => ({}))) as { name?: unknown }).name)
    if (!name) return bad('name')
    const t = await takeTicket(env, 'google-new', cookie(request, GOOGLE_NEW_COOKIE))
    if (!t) return bad('ticket', 410)
    const userId = await newUser(env, name)
    await env.DB.prepare('INSERT INTO google (sub, user_id) VALUES (?, ?)').bind(t.challenge, userId).run()
    return json({ user: await userById(env, userId) }, { headers: { 'Set-Cookie': await signIn(origin, env, userId) } })
  }

  return json({ error: 'not found' }, { status: 404 })
}
