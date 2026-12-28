// The account this browser is signed in as (worker/auth.ts): known once the page has asked, and
// kept here for every screen. Signing in is with a passkey or with Google: asked of this site, or, where it says so, of the account
// service of every site (worker/accounts.ts), at the same paths; its answer is a code, which this site's server takes.

import { useSyncExternalStore } from 'react'

import { startAuthentication, startRegistration } from '@simplewebauthn/browser'

import { changeSettings, settingsNow } from '@/components/useSettings'
import { type Formats, formatsFrom, formatsText } from '@/shared/formats'

/** `username`: unique on the site, never changed; `name`: shown at the tables. `claims`: how many times the account has been given chips again (领取; CLAIMS at most). `formats`: how they have dates, numbers and money written, as JSON (shared/formats.ts); null: nothing chosen. */
export type User = { id: string; username: string; name: string; chips: number; claims: number; formats: string | null }
type State = { user: User | null; google: boolean; dev?: boolean; asking?: Asking | null; isSkipped?: boolean }
/** A game asked for while signed out: where it is, and what opens it once signed in. */
type Asking = { href: string; then: () => void }

/** The account service's address, once the page has asked; null: this site signs in by itself. */
let service: string | null = null
/** Signed out here while the service did not answer: it still takes the browser for signed in, and is not asked till someone signs in. */
const SIGNED_OUT_KEY = 'games:signed-out'
/** How long the page waits to hear from the service whether the browser is signed in there. */
const SERVICE_MS = 3000

/** Null until the page has asked. */
let state: State | null = null
const listeners = new Set<() => void>()

function set(next: State) {
  const was = state
  state = { ...next, dev: next.dev ?? was?.dev, asking: next.asking === undefined ? (was?.asking ?? null) : next.asking, isSkipped: next.isSkipped ?? was?.isSkipped }
  // Signed in for a game: it opens.
  if (!was?.user && state.user && state.asking) {
    const { then } = state.asking
    state = { ...state, asking: null }
    queueMicrotask(then)
  }
  if (state.user) shareFormats(state.user, was?.user ?? null)
  for (const l of listeners) l()
}

/** The account's formats are this browser's too; an account that has chosen none, as it is signed in, takes the browser's. */
function shareFormats(user: User, was: User | null) {
  const here = formatsText(settingsNow().formats)
  if (user.formats === here) return
  if (!user.formats && user.id !== was?.id) void keepFormats(settingsNow().formats)
  else if (user.formats !== was?.formats) changeSettings({ formats: formatsFrom(user.formats) })
}
async function keepFormats(formats: Formats) {
  if (!state?.user) return
  state = { ...state, user: { ...state.user, formats: formatsText(formats) } }
  await post('/api/me/formats', { formats }).catch(() => {})
}
/** Dates, numbers and money written otherwise from now on: here at once, and wherever else the account is signed in. */
export function changeFormats(change: Partial<Formats>) {
  const formats = { ...settingsNow().formats, ...change }
  changeSettings({ formats })
  void keepFormats(formats)
}

/** Asks who this browser is signed in as. */
export async function loadAccount() {
  try {
    const res = await fetch('/api/me', { cache: 'no-store' })
    if (!res.ok) set({ user: null, google: false })
    else {
      const { accounts, remember, ...me } = (await res.json()) as State & { accounts?: string; remember?: string }
      service = accounts ?? null
      if (remember) void askService('/api/remember', { code: remember }).catch(() => {})
      set({ ...me, user: me.user ?? (await signedInThere()) })
    }
  } catch {
    set({ user: null, google: false })
  }
  return state!
}

/** Signed in on another site, one is signed in here too, asked nothing. */
async function signedInThere(): Promise<User | null> {
  if (!service || localStorage.getItem(SIGNED_OUT_KEY)) return null
  try {
    const signal = AbortSignal.timeout(SERVICE_MS)
    const res = await askService('/api/code', {}, signal)
    return res.ok ? await userIn(res, signal) : null
  } catch {
    return null
  }
}

export function account() {
  return state?.user ?? null
}

/** Signed out, a game asks to sign in first; `then` opens it once signed in. */
export function askToSignIn(href: string, then: () => void) {
  set({ user: null, google: state?.google ?? false, asking: { href, then } })
}

/**
 * The sign-in skipped, for a game played signed out too (nav.ts): the game opens, and those games ask
 * no more till the page is opened again.
 */
export function skipSignIn() {
  if (!state) return
  const then = state.asking?.then
  set({ ...state, asking: null, isSkipped: true })
  if (then) queueMicrotask(then)
}

/** Whether the sign-in was skipped (skipSignIn). */
export function isSignInSkipped() {
  return !!state?.isSkipped
}

/** The sign-in given up: the game is not opened. */
export function cancelSignIn() {
  if (state) set({ ...state, asking: null })
}

/** The account (undefined while the page asks), whether Google sign-in is set up, the game waiting on a sign-in, and whether it was skipped. */
export function useAccount() {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
    () => null,
  )
  return { user: s ? s.user : undefined, google: s?.google ?? false, dev: s?.dev ?? false, asking: s?.asking ?? null, isSkipped: !!s?.isSkipped }
}

/** (With the page's address: on a local server, the Worker cannot see it; worker/auth.ts.) */
const post = (path: string, body: object = {}) =>
  fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, origin: location.origin }) })

const askService = (path: string, body: object, signal?: AbortSignal) =>
  fetch(service + path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
/** What signs in: asked of whoever does it. */
const postAuth = (path: string, body: object = {}) => (service ? askService(path, body) : post(path, body))

/** The account an answer signs in to: this site's own, or the service's, whose code goes to this site's server. */
async function userIn(res: Response, signal?: AbortSignal): Promise<User> {
  const said = (await res.json()) as { user: User } | { code: string }
  if ('user' in said) return said.user
  const here = await fetch('/api/auth/code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: said.code, origin: location.origin }), signal })
  if (!here.ok) throw new Error(`code: ${here.status}`)
  return ((await here.json()) as { user: User }).user
}
async function signedIn(res: Response): Promise<'ok'> {
  const user = await userIn(res)
  localStorage.removeItem(SIGNED_OUT_KEY)
  set({ user, google: state?.google ?? false })
  return 'ok'
}

/** What went wrong signing in, for the page to say; null when the person cancelled. */
export type Failure = 'unknown' | 'limit' | 'failed' | 'name' | 'username' | 'taken' | null

/** Why no account is made: its username or its name will not do, another has the username, or (`limit`) this network has made too many today. */
async function refusal(res: Response): Promise<Failure> {
  return res.status === 429 ? 'limit' : res.status === 409 ? 'taken' : res.status === 400 ? ((await res.json()) as { error: 'name' | 'username' }).error : 'failed'
}

function failure(e: unknown): Failure {
  // The system's own sheet, closed or timed out: nothing to say.
  return e instanceof Error && (e.name === 'NotAllowedError' || e.name === 'AbortError') ? null : 'failed'
}

/** Signs in with any passkey this site has on the device (the system asks which). */
export async function signInWithPasskey(): Promise<Failure | 'ok'> {
  try {
    const { ticket, options } = await (await postAuth('/api/auth/passkey/sign-in')).json()
    const response = await startAuthentication({ optionsJSON: options })
    const res = await postAuth('/api/auth/passkey/sign-in/verify', { ticket, response })
    if (res.status === 404) return 'unknown'
    if (!res.ok) return 'failed'
    return await signedIn(res)
  } catch (e) {
    return failure(e)
  }
}

/** A new account, with a passkey made for it. */
export async function createPasskey(username: string, name: string): Promise<Failure | 'ok'> {
  try {
    const start = await postAuth('/api/auth/passkey/new', { username, name })
    if (!start.ok) return await refusal(start)
    const { ticket, options } = await start.json()
    const response = await startRegistration({ optionsJSON: options })
    const res = await postAuth('/api/auth/passkey/new/verify', { ticket, response })
    if (!res.ok) return res.status === 400 ? 'failed' : await refusal(res)
    return await signedIn(res)
  } catch (e) {
    return failure(e)
  }
}

/** A new account, for the one just back from Google. */
export async function createWithGoogle(username: string, name: string): Promise<Failure | 'ok'> {
  try {
    const res = await postAuth('/api/auth/google/new', { username, name })
    if (!res.ok) return await refusal(res)
    return await signedIn(res)
  } catch {
    return 'failed'
  }
}

/** On a local server: the account by this username, or a new one (worker/auth.ts). */
export async function signInAsDev(username: string): Promise<Failure | 'ok'> {
  try {
    const res = await post('/api/auth/dev', { username })
    if (res.status === 400) return 'username'
    if (!res.ok) return 'failed'
    return await signedIn(res)
  } catch {
    return 'failed'
  }
}

/** To Google and back, signed in (or, signed in already, with Google added to the account): to `back`, or this page. */
export function signInWithGoogle(back = location.pathname + location.search) {
  localStorage.removeItem(SIGNED_OUT_KEY)
  location.assign(`/api/auth/google?back=${encodeURIComponent(back)}&origin=${encodeURIComponent(location.origin)}`)
}

export async function signOut() {
  const res = await post('/api/auth/sign-out').catch(() => null)
  const { isEverywhere } = (res?.ok && ((await res.json().catch(() => null)) as { isEverywhere?: boolean } | null)) || {}
  if (service && !isEverywhere) localStorage.setItem(SIGNED_OUT_KEY, '1')
  set({ user: null, google: state?.google ?? false })
}

/** The account's name changed; false if it will not do. */
export async function rename(name: string) {
  const res = await post('/api/me/name', { name }).catch(() => null)
  if (!res?.ok) return false
  set({ user: ((await res.json()) as { user: User }).user, google: state?.google ?? false })
  return true
}

/** The card game of this page, as the Worker names it (the dev panel's chips are its seat's, worker/seats.ts); '' for none. */
function pageGame() {
  const m = location.pathname.match(/^\/cards\/(blackjack|doudizhu|gandengyan)\/(classic\/)?/)
  return m ? m[1] + (m[2] ? '-classic' : '') : ''
}

/** The dev panel's answer (worker/seats.ts, DevChips): the account with its chips where they are, and the fewest they may be left with; null for none. */
async function devAnswer(res: Response) {
  if (!res.ok) return null
  const { user, floor } = (await res.json()) as { user: User; floor: number }
  set({ user, google: state?.google ?? false })
  return floor
}

/**
 * On a local server: the account's chips as the dev panel sees them, where they are now (at a table, the seat's; in a
 * round, those in hand). The fewest they may be left with; null if it could not be asked.
 */
export async function readChips() {
  try {
    return await devAnswer(await fetch(`/api/dev/chips?game=${pageGame()}`, { cache: 'no-store' }))
  } catch {
    return null
  }
}

/** On a local server: the account's chips set, or added to (the dev panel), at any time, never below what the game needs. As readChips. */
export async function changeChips(change: { set: number } | { add: number }) {
  try {
    return await devAnswer(await post(`/api/dev/chips?game=${pageGame()}`, change))
  } catch {
    return null
  }
}

/** On a local server: the account's claims of chips (领取) all given back (the dev panel). */
export async function resetClaims() {
  try {
    const res = await post('/api/dev/claims')
    if (!res.ok) return false
    set({ user: ((await res.json()) as { user: User }).user, google: state?.google ?? false })
    return true
  } catch {
    return false
  }
}

/** The chips, as the server now has them (after a game). */
export async function refreshAccount() {
  if (state?.user) await loadAccount()
}

/** What the account has bought with its chips (worker/shop.ts), as `<game>/<item>`; none signed out or if it could not be asked. */
export async function loadOwned(): Promise<string[] | null> {
  if (!state?.user) return []
  try {
    const res = await fetch('/api/shop', { cache: 'no-store' })
    return res.ok ? ((await res.json()) as { owned: string[] }).owned : null
  } catch {
    return null
  }
}

/** How many of each kind that is used up (worker/shop.ts) the account has left; none signed out, null if it could not be asked. */
export async function loadStock(): Promise<Record<string, number> | null> {
  if (!state?.user) return {}
  try {
    const res = await fetch('/api/shop', { cache: 'no-store' })
    return res.ok ? ((await res.json()) as { stock: Record<string, number> }).stock : null
  } catch {
    return null
  }
}

/** `n` more of `item`, paid with the account's chips: how many of each it has now, or why not ('chips': too few). */
export async function stockUp(item: string, n: number): Promise<{ stock: Record<string, number> } | 'chips' | 'failed'> {
  try {
    const res = await post('/api/shop/stock', { item, n })
    if (res.status === 402) return 'chips'
    if (!res.ok) return 'failed'
    const { user, stock } = (await res.json()) as { user: User; stock: Record<string, number> }
    set({ user, google: state?.google ?? false })
    return { stock }
  } catch {
    return 'failed'
  }
}

/** One of `item` used: how many of each the account has now, or why not ('none': none left). */
export async function takeOne(item: string): Promise<{ stock: Record<string, number> } | 'none' | 'failed'> {
  try {
    const res = await post('/api/shop/use', { item })
    if (res.status === 409) return 'none'
    if (!res.ok) return 'failed'
    return (await res.json()) as { stock: Record<string, number> }
  } catch {
    return 'failed'
  }
}

/** `item` bought with the account's chips: what it has now, or why not ('chips': too few, 'owned': had already). */
export async function buy(item: string): Promise<{ owned: string[] } | 'chips' | 'owned' | 'failed'> {
  try {
    const res = await post('/api/shop/buy', { item })
    if (res.status === 402) return 'chips'
    if (res.status === 409) return 'owned'
    if (!res.ok) return 'failed'
    const { user, owned } = (await res.json()) as { user: User; owned: string[] }
    set({ user, google: state?.google ?? false })
    return { owned }
  } catch {
    return 'failed'
  }
}
