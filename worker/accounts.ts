// The account service (accounts.wintery.io): one account for every site of wintery.io. With it on, it keeps the usernames, the names, the
// passkeys and the Google accounts, and this site keeps a copy of who is who, beside what is its own (chips, seats, admins).
//
// The page asks the service itself to sign in (src/components/account.ts), with the service's own cookie, and brings the code it gets
// here (POST /api/auth/code, good once). This server changes it for a token, the browser's on this site, kept in COOKIE; its hash is in
// `sessions`, with when the service was last asked of it. Signed out on any site is signed out on all.
//
// An account has the id it always had here. The service's is another for a player who had one on each site (`account_peers`), who keeps
// their username here too; for all others the two are the same.
//
// It is all off without ACCOUNTS_ORIGIN (its address) and ACCOUNTS_KEY (this site's key there, of 32 characters or more): the site then
// signs players in by itself (auth.ts).

import { type Formats, formatsFrom, formatsIn } from '../src/shared/formats'
import { type AuthEnv, cleanName, cleanUsername, cookie, dropCookie, OLD_COOKIE, setCookie, sha256, type User, USER_COLUMNS, userById } from './auth'

const ANSWER_MS = 4000
const KEY_LENGTH_MIN = 32
/** For so long the service is not asked again whether a browser is signed in; where it did not answer, for so long. */
const CHECK_MS = 10 * 60_000
const CHECK_AGAIN_MS = 60_000
/** A token from before is good for so long after it was changed for one of the service's: other requests with it are under way. */
const OLD_TOKEN_MS = 60_000

/** (`__Host-`: a browser takes and sends it at this address alone, and no other of the domain can set one. Only over https.) */
const COOKIE = '__Host-games-session'
const DEV_COOKIE = 'games-session'
const cookieName = (origin: string) => (origin.startsWith('https:') ? COOKIE : DEV_COOKIE)

type Preferences = { formats: { value: Formats; changedAt: number } | null }
type Told = { token: string; user: { id: string; username: string; name: string }; expiresAt: number; preferences?: Preferences; remember?: string }

export const accountsOn = (env: AuthEnv) => !!env.ACCOUNTS_ORIGIN && !!env.ACCOUNTS_KEY && env.ACCOUNTS_KEY.length >= KEY_LENGTH_MIN

/** What the service says; null: it knows no such code or token. Throws if it gives no answer. */
export async function ask<T = Told>(env: AuthEnv, path: string, body: object): Promise<T | null> {
  const res = await fetch(`${env.ACCOUNTS_ORIGIN}/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ACCOUNTS_KEY}` },
    body: JSON.stringify(body),
    // (The key goes to that address alone.)
    redirect: 'manual',
    signal: AbortSignal.timeout(ANSWER_MS),
  })
  const said = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (res.status === 200 && said) return said
  if (res.status === 404 && said?.error === 'unknown') return null
  throw new Error(`accounts: no answer (${res.status})`)
}

const tokenOf = (request: Request, env: AuthEnv) => cookie(request, COOKIE) ?? (env.DEV_ORIGINS ? cookie(request, DEV_COOKIE) : null)

/** The account here of a player of the service; its id is not known here: a new one is made. */
async function accountOf(env: AuthEnv, { id, username, name }: Told['user']) {
  const find = () =>
    env.DB.prepare('SELECT u.id FROM users u LEFT JOIN account_peers p ON p.user_id = u.id WHERE p.peer_id = ?1 OR u.id = ?1 ORDER BY p.peer_id IS ?1 DESC LIMIT 1').bind(id).first<{ id: string }>()
  const here = await find()
  if (here) return here.id
  if (!cleanUsername(username)) throw new Error('accounts: username')
  // (Of two requests at once, the first makes it. Another's with the username: neither, and it throws.)
  await env.DB.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING').bind(id, username, cleanName(name) ?? username, Date.now()).run()
  return id
}

/**
 * How the player has dates, numbers and money written is the same on every site: of the choice here and the service's, the later one
 * holds, and the service is told of one it does not have. (The other preference, the language, is none of this site's: it has one.)
 */
export async function shareFormats(env: AuthEnv, token: string, id: string, theirs: Preferences['formats'] | undefined) {
  if (theirs === undefined) return
  const take = ({ value, changedAt }: NonNullable<typeof theirs>) =>
    env.DB.prepare('UPDATE users SET formats = ?2, formats_changed_at = ?3 WHERE id = ?1 AND COALESCE(formats_changed_at, -1) <= ?3').bind(id, JSON.stringify(formatsIn(value)), changedAt).run()
  const mine = await env.DB.prepare('SELECT formats, formats_changed_at AS changedAt FROM users WHERE id = ? AND formats_changed_at IS NOT NULL').bind(id).first<{ formats: string | null; changedAt: number }>()
  if (theirs && theirs.changedAt >= (mine?.changedAt ?? -1)) return void (await take(theirs))
  if (!mine) return
  try {
    const told = await ask<{ preferences: Preferences }>(env, 'session/preferences', { token, preferences: { formats: { value: formatsFrom(mine.formats), changedAt: mine.changedAt } } })
    if (told?.preferences.formats) await take(told.preferences.formats)
  } catch (e) {
    // (Told again the next time the service is asked of the browser.)
    console.warn(e)
  }
}

/** A choice of the formats just made here, for the service. */
export async function tellFormats(request: Request, env: AuthEnv, id: string) {
  const token = tokenOf(request, env)
  if (token) await shareFormats(env, token, id, null)
}

/** The browser is signed in here as the service says: the account, and the cookies to set. */
async function enter(env: AuthEnv, origin: string, { token, user, expiresAt, preferences }: Told, id: string) {
  const at = Date.now()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(at),
    env.DB.prepare('INSERT INTO sessions (hash, user_id, expires_at, checked_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), id, expiresAt, at),
    env.DB.prepare('UPDATE users SET name = ?2 WHERE id = ?1 AND name <> ?2').bind(id, cleanName(user.name) ?? user.username),
  ])
  await shareFormats(env, token, id, preferences?.formats)
  return {
    user: (await userById(env, id))!,
    cookies: [setCookie(origin, cookieName(origin), token, Math.floor((expiresAt - at) / 1000)), dropCookie(origin, OLD_COOKIE)],
  }
}

/** The account a request comes from, by the service's token. Asked of it now and then; while it does not answer, as it last said. */
export async function serviceUserOf(request: Request, env: AuthEnv): Promise<User | null> {
  const token = tokenOf(request, env)
  if (!token) return null
  const hash = await sha256(token)
  const row = await env.DB.prepare(`SELECT ${USER_COLUMNS}, s.checked_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ? AND s.checked_at IS NOT NULL`)
    .bind(hash, Date.now())
    .first<User & { checked_at: number }>()
  if (!row) return null
  const { checked_at, ...user } = row
  const at = Date.now()
  if (checked_at > at - CHECK_MS) return user
  // Of the requests that find it due, one asks; and with no answer, none does for a while.
  const isMine = await env.DB.prepare('UPDATE sessions SET checked_at = ? WHERE hash = ? AND checked_at = ? RETURNING hash').bind(at - CHECK_MS + CHECK_AGAIN_MS, hash, checked_at).first()
  if (!isMine) return user
  let told: Told | null
  try {
    told = await ask(env, 'session', { token })
  } catch (e) {
    console.warn(e)
    return user
  }
  if (!told) {
    await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(hash).run()
    return null
  }
  const name = cleanName(told.user.name) ?? user.name
  await env.DB.batch([
    env.DB.prepare('UPDATE sessions SET checked_at = ? WHERE hash = ?').bind(Date.now(), hash),
    env.DB.prepare('UPDATE users SET name = ?2 WHERE id = ?1 AND name <> ?2').bind(user.id, name),
  ])
  await shareFormats(env, token, user.id, told.preferences?.formats)
  return await userById(env, user.id)
}

/** The page has a code of the service's: the browser is signed in here. Null: the code is good no more. Throws if it cannot be told. */
export async function enterByCode(request: Request, env: AuthEnv, origin: string, code: unknown) {
  if (typeof code !== 'string') return null
  const told = await ask(env, 'session/code', { code })
  if (!told) return null
  const entered = await enter(env, origin, told, await accountOf(env, told.user))
  // (Whoever was signed in by this browser before is no more.)
  for (const token of [tokenOf(request, env), cookie(request, OLD_COOKIE)]) if (token) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(await sha256(token)).run()
  return entered
}

/**
 * A browser signed in here from before there was the service: signed in by it from now on, and `remember` is what its page brings the
 * service, to be signed in there too. Null: not now (it knows nothing of it, or does not answer), and what was goes on.
 */
export async function adopt(request: Request, env: AuthEnv, origin: string) {
  const old = cookie(request, OLD_COOKIE)
  if (!old) return null
  try {
    const told = await ask(env, 'session/adopt', { token: old })
    if (!told) return null
    const hash = await sha256(old)
    const was = await env.DB.prepare('SELECT user_id FROM sessions WHERE hash = ?').bind(hash).first<{ user_id: string }>()
    const id = await accountOf(env, told.user)
    if (was && was.user_id !== id) throw new Error('accounts: another account')
    const entered = await enter(env, origin, told, id)
    await env.DB.prepare('UPDATE sessions SET expires_at = MIN(expires_at, ?) WHERE hash = ?').bind(Date.now() + OLD_TOKEN_MS, hash).run()
    return { ...entered, remember: told.remember }
  } catch (e) {
    console.warn(e)
    return null
  }
}

/** Signed out, here and on every site: the cookies to set, and whether the service knows of it. */
export async function leave(request: Request, env: AuthEnv, origin: string) {
  const [token, old] = [tokenOf(request, env), cookie(request, OLD_COOKIE)]
  let isEverywhere = true
  try {
    // (One from before has to be the service's to be ended there.)
    const its = token ?? (old && (await ask(env, 'session/adopt', { token: old }))?.token)
    if (its) await ask(env, 'session/end', { token: its })
  } catch (e) {
    console.warn(e)
    isEverywhere = false
  }
  for (const t of [token, old]) if (t) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(await sha256(t)).run()
  return { isEverywhere, cookies: [cookieName(origin), OLD_COOKIE].map((name) => dropCookie(origin, name)) }
}

/** A new name, kept by the service: as it has it now. Null: signed in no more, or not by it. Throws if it gives no answer. */
export async function renameThere(request: Request, env: AuthEnv, name: string) {
  const token = tokenOf(request, env)
  return token ? ((await ask<Pick<Told, 'user'>>(env, 'session/name', { token, name }))?.user.name ?? null) : null
}
