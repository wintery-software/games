// Signed in through the account service (worker/accounts.ts): the site's side, before a service that says what the site's server may hear.

import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { d1, migrated } from './d1'

import { handleAuth, sha256, type AuthEnv, userOf } from '../worker/auth'

const SITE = 'https://games.wintery.io'
const SERVICE = 'https://accounts.example'
const KEY = 'k'.repeat(32)
const YEAR_MS = 365 * 86400_000

let db: ReturnType<typeof migrated>
let env: AuthEnv
/** Who the service has: by their id, and by what opens each: a code, a token of its own, a token of this site's from before. */
let players: Record<string, { username: string; name: string }>
let opens: Map<string, string>
let isUp: boolean
let asked: string[]
let count: number
/** The formats each player has chosen, as the service has them. */
let formats: Record<string, { value: object; changedAt: number }>

beforeEach(() => {
  vi.useFakeTimers({ now: 1e12 })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  db = migrated()
  env = { DB: d1(db), ACCOUNTS_ORIGIN: SERVICE, ACCOUNTS_KEY: KEY } as unknown as AuthEnv
  players = { w: { username: 'snow', name: '雪' } }
  opens = new Map([['code-w', 'w']])
  isUp = true
  asked = []
  count = 0
  formats = {}
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = url.replace(`${SERVICE}/api/session`, '')
    asked.push(path)
    if (!isUp) return new Response('', { status: 502 })
    if (new Headers(init.headers).get('Authorization') !== `Bearer ${KEY}`) return Response.json({ error: 'not found' }, { status: 404 })
    const body = JSON.parse(init.body as string) as { code?: string; token?: string; name?: string; preferences?: { formats: { value: object; changedAt: number } } }
    const what = body.code ?? body.token!
    const id = opens.get(what)
    if (path === '/end') return opens.delete(what), Response.json({ ok: true })
    if (!id) return Response.json({ error: 'unknown' }, { status: 404 })
    if (path === '/name') players[id].name = body.name!
    const sent = body.preferences?.formats
    if (sent && sent.changedAt > (formats[id]?.changedAt ?? -1)) formats[id] = sent
    const preferences = { locale: null, formats: formats[id] ?? null }
    if (path === '/preferences') return Response.json({ preferences })
    const token = path === '/code' || path === '/adopt' ? `token-${++count}` : what
    if (path === '/code') opens.delete(what)
    opens.set(token, id)
    return Response.json({ token, user: { id, ...players[id] }, expiresAt: Date.now() + YEAR_MS, preferences, ...(path === '/adopt' && { remember: 'r' }) })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const addUser = (id: string, username: string) => void db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 1)').run(id, username, username)
const users = () => db.prepare('SELECT id, username, name FROM users ORDER BY id').all().map((u) => `${u.id} ${u.username} ${u.name}`)

/** A browser on this site. */
class Browser {
  cookies = new Map<string, string>()
  async ask(path: string, body?: object, origin = SITE) {
    const headers = { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...(body && { Origin: origin }) }
    const res = (await handleAuth(new Request(SITE + path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) }), env))!
    for (const c of res.headers.getSetCookie()) {
      const [, name, value] = c.match(/^([\w-]+)=([^;]*); Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/)!
      if (/Max-Age=0\b/.test(c)) this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
    return res
  }
  me = async () => (await (await this.ask('/api/me')).json()) as { user: { id: string; username: string; name: string } | null; accounts?: string; remember?: string }
  /** Signed in here from before. */
  async before(id: string, token = `old-${id}`) {
    db.prepare('INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, ?)').run(await sha256(token), id, Date.now() + YEAR_MS)
    this.cookies.set('sid', token)
    return token
  }
}

test('a code signs in: a new player has the same id, username and name here, and one who had an account here has that, and its username', async () => {
  const a = new Browser()
  expect(await a.me()).toEqual({ user: null, google: true, dev: false, accounts: SERVICE })
  expect((await a.ask('/api/auth/code', { code: 'code-w' }, 'https://weat.wintery.io')).status).toBe(403)
  expect((await a.ask('/api/auth/code', { code: 'code-w' })).status).toBe(200)
  expect([...a.cookies.keys()]).toEqual(['__Host-games-session'])
  expect((await a.me()).user).toMatchObject({ id: 'w', username: 'snow', name: '雪' })
  expect((await a.ask('/api/auth/code', { code: 'code-w' })).status).toBe(400)
  addUser('g', 'rain')
  db.prepare("INSERT INTO account_peers VALUES ('g', 'x', 1)").run()
  players.x = { username: 'rain-weat', name: '雨' }
  opens.set('code-x', 'x')
  const b = new Browser()
  await b.ask('/api/auth/code', { code: 'code-x' })
  expect((await b.me()).user).toMatchObject({ id: 'g', username: 'rain', name: '雨' })
  expect(users()).toEqual(['g rain 雨', 'w snow 雪'])
})

test('another’s username here opens nothing of theirs', async () => {
  addUser('g', 'snow')
  const a = new Browser()
  expect((await a.ask('/api/auth/code', { code: 'code-w' })).status).toBe(503)
  expect((await a.me()).user).toBe(null)
  expect(users()).toEqual(['g snow snow'])
})

test('the service is asked every 10 minutes, by one request; with no answer it is as it was, for a minute', async () => {
  const a = new Browser()
  await a.ask('/api/auth/code', { code: 'code-w' })
  const times = async (ms: number) => {
    vi.advanceTimersByTime(ms)
    asked = []
    const all = await Promise.all([a.me(), a.me(), a.me()])
    return [asked.length, all.map(({ user }) => user?.name ?? null)]
  }
  players.w.name = '霜'
  expect(await times(9 * 60_000)).toEqual([0, ['雪', '雪', '雪']])
  expect((await times(60_001))[0]).toBe(1)
  expect(await times(0)).toEqual([0, ['霜', '霜', '霜']])
  isUp = false
  expect(await times(10 * 60_000)).toEqual([1, ['霜', '霜', '霜']])
  expect((await times(59_000))[0]).toBe(0)
  // A key that will not do says nothing of the player.
  isUp = true
  env.ACCOUNTS_KEY = 'x'.repeat(32)
  expect(await times(1000)).toEqual([1, ['霜', '霜', '霜']])
  env.ACCOUNTS_KEY = KEY
  // Signed out on another site.
  opens.clear()
  await times(60_000)
  expect((await a.me()).user).toBe(null)
  expect(db.prepare('SELECT * FROM sessions').all()).toEqual([])
})

test('a browser signed in from before is the service’s from now on, and stays signed in where it is not', async () => {
  addUser('w', 'snow')
  const a = new Browser()
  const old = await a.before('w')
  isUp = false
  expect(await a.me()).toMatchObject({ user: { id: 'w' } })
  isUp = true
  expect(await a.me()).toMatchObject({ user: { id: 'w', name: 'snow' } })
  expect([...a.cookies.keys()]).toEqual(['sid'])
  opens.set(old, 'w')
  expect(await a.me()).toMatchObject({ user: { id: 'w', name: '雪' }, remember: 'r' })
  expect([...a.cookies.keys()]).toEqual(['__Host-games-session'])
  expect((await a.me()).remember).toBe(undefined)
  // What it had is good for a minute more.
  const with_ = () => userOf(new Request(SITE, { headers: { Cookie: `sid=${old}` } }), env)
  expect((await with_())?.id).toBe('w')
  vi.advanceTimersByTime(60_001)
  expect(await with_()).toBe(null)
  // The answer never came: asked again, though it is good here no more.
  const b = new Browser()
  b.cookies.set('sid', old)
  expect(await b.me()).toMatchObject({ user: { id: 'w' }, remember: 'r' })
})

test('one from before is not made another account’s', async () => {
  addUser('g', 'rain')
  const a = new Browser()
  opens.set(await a.before('g'), 'w')
  expect((await a.me()).user?.id).toBe('g')
  expect([...a.cookies.keys()]).toEqual(['sid'])
})

test('signed out: on every site, or here alone where the service does not answer', async () => {
  const out = async (b: Browser) => ((await (await b.ask('/api/auth/sign-out', {})).json()) as { isEverywhere: boolean }).isEverywhere
  const a = new Browser()
  await a.ask('/api/auth/code', { code: 'code-w' })
  expect(await out(a)).toBe(true)
  expect(opens.size).toBe(0)
  expect(a.cookies.size).toBe(0)
  const b = new Browser()
  const old = await b.before('w')
  opens.set(old, 'w')
  expect(await out(b)).toBe(true)
  expect([...opens.keys()]).toEqual([old])
  opens.set('code-w', 'w')
  await a.ask('/api/auth/code', { code: 'code-w' })
  isUp = false
  expect(await out(a)).toBe(false)
  expect((await a.me()).user).toBe(null)
  expect(db.prepare('SELECT * FROM sessions').all()).toEqual([])
})

test('a new name is the service’s first', async () => {
  const a = new Browser()
  await a.ask('/api/auth/code', { code: 'code-w' })
  expect((await a.ask('/api/me/name', { name: ' 冰  雹 ' })).status).toBe(200)
  expect([players.w.name, (await a.me()).user?.name]).toEqual(['冰 雹', '冰 雹'])
  isUp = false
  expect((await a.ask('/api/me/name', { name: '霜' })).status).toBe(503)
  expect((await a.me()).user?.name).toBe('冰 雹')
})

test('the formats are the player’s on every site: the latest choice holds, and one the service did not hear is told it again', async () => {
  const chosen = (region: string | null) => ({ region, date: null, hours: null, number: null, currency: null })
  const here = () => db.prepare("SELECT formats FROM users WHERE id = 'w'").get()!.formats as string | null
  const choose = (region: string | null) => a.ask('/api/me/formats', { formats: chosen(region) })
  const a = new Browser()
  await a.ask('/api/auth/code', { code: 'code-w' })
  expect([here(), formats]).toEqual([null, {}])
  await choose('ja-JP')
  expect(formats.w).toEqual({ value: chosen('ja-JP'), changedAt: Date.now() })
  // Chosen elsewhere: here at the next check, and in what it answers.
  vi.advanceTimersByTime(10 * 60_000)
  formats.w = { value: chosen('de-DE'), changedAt: Date.now() - 1 }
  expect(((await a.me()).user as unknown as { formats: string }).formats).toBe(JSON.stringify(chosen('de-DE')))
  // Not heard, then told at the next check; all automatic is a choice as any.
  isUp = false
  await choose(null)
  expect([JSON.parse(here()!), formats.w.value]).toEqual([chosen(null), chosen('de-DE')])
  isUp = true
  vi.advanceTimersByTime(10 * 60_000)
  await a.me()
  expect([JSON.parse(here()!), formats.w.value]).toEqual([chosen(null), chosen(null)])
  // One from before this was kept gives way to any there is, and else is the service's too.
  db.prepare("UPDATE users SET formats = ?, formats_changed_at = 0").run(JSON.stringify(chosen('fr-FR')))
  opens.set('code-2', 'w')
  await a.ask('/api/auth/code', { code: 'code-2' })
  expect(JSON.parse(here()!)).toEqual(chosen(null))
  db.prepare("UPDATE users SET formats = ?, formats_changed_at = 0").run(JSON.stringify(chosen('fr-FR')))
  formats = {}
  opens.set('code-3', 'w')
  await a.ask('/api/auth/code', { code: 'code-3' })
  expect(formats.w).toEqual({ value: chosen('fr-FR'), changedAt: 0 })
})

test('with the service on, this site signs no one in by itself; without it, as ever', async () => {
  const a = new Browser()
  for (const path of ['passkey/sign-in', 'passkey/new', 'google/new']) expect((await a.ask(`/api/auth/${path}`, { username: 'hail', name: '雹' })).status).toBe(410)
  const to = async (back: string) => new URL((await a.ask(`/api/auth/google?back=${encodeURIComponent(back)}`)).headers.get('Location')!)
  expect((await to('/cards/?join=AB')).href).toBe(`${SERVICE}/api/auth/google?to=${encodeURIComponent(`${SITE}/cards/?join=AB`)}`)
  expect((await to('//elsewhere.example/')).searchParams.get('to')).toBe(SITE)
  for (const off of [{ ACCOUNTS_KEY: undefined }, { ACCOUNTS_KEY: 'short' }, { ACCOUNTS_ORIGIN: undefined }]) {
    env = { ...env, ACCOUNTS_ORIGIN: SERVICE, ACCOUNTS_KEY: KEY, ...off }
    expect(await a.me()).toEqual({ user: null, google: false, dev: false })
    expect((await a.ask('/api/auth/code', { code: 'code-w' })).status).toBe(404)
    expect((await a.ask('/api/auth/passkey/sign-in', {})).status).toBe(200)
  }
  expect(asked).toEqual([])
})
