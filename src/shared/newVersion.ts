// A page open on an older version of the site than there is by now: how it finds out, and how it is refreshed.
//
// Each page is told as it is built which version it is of, and /version.json says which there is (scripts/version.mjs).
// That is asked as the page is opened, every few minutes, as the player comes back to the page, and as a link to a room
// or to Weat comes back after a drop, as it does with every new version put up (online.ts). A page may be opened from what
// was kept of an old version (the network asleep): it is refreshed before anything is begun. The player may then refresh (NewVersion.tsx), and
// where a refresh spoils nothing the page does it by itself: the browser's own, so all of the page is new.
//
// A page whose protocol (`protocol`, src/config/protocol.ts) is no longer the server's is let in nowhere: it refreshes at once.

import { PROTOCOL } from '@/config/protocol'
import { leavingPage } from '@/shared/keepPage'

/** How often it is asked for while the page is looked at, and, coming back to the page, no sooner than so long after the last time (ms). */
const CHECK_EVERY_MS = 5 * 60_000
export const CHECK_LEAST_MS = 20_000
/** Opened, it is asked at these times until it is answered; and answered so soon after, the page is refreshed (ms). */
const OPENED_ASKS_MS = [0, 1500, 5000, 15_000]
const OPENED_MS = 6000
/** No answer in so long: there is none (ms). An answer that never came would stop every later asking. */
const ANSWER_MOST_MS = 10_000
/** A link come back may be ahead of the files: asked for again after so long (ms). */
const CHECK_AGAIN_MS = 30_000
/** Refused by the server, no sooner than so long after the last time (ms). */
const REFUSED_LEAST_MS = 5000
/** The longest a refresh waits for what was kept of the old version to be out of the way (ms). */
const CLEAR_MOST_MS = 3000
/** A page does not refresh by itself for the same version again so soon, if the first time did not bring it: one that can still play, and one that cannot (ms). */
const AGAIN_MS = 10 * 60_000
const AGAIN_UNFIT_MS = 15_000

/** Where the last refresh is kept, in the tab. */
const KEPT = 'games:refreshed'

/** A version other than the page's: since when it is known (ms, Date.now's), and whether the page can still play with the server's. */
export type Newer = { version: string; at: number; isUnfit: boolean }

/** The version of this page; null on the dev server, which has none. */
function ownVersion(name: string) {
  const v = typeof document === 'undefined' ? null : document.querySelector<HTMLMetaElement>(`meta[name=${name}]`)?.content
  return v && !v.startsWith('%') ? v : null
}
const OWN = ownVersion('version')
/** The number of Weat's version this page is of (src/weat/VERSIONING.md). */
export const WEAT_VERSION = ownVersion('weat-version')

let newer: Newer | null = null
const listeners = new Set<() => void>()
export const newerNow = () => newer
export function onNewer(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

let checking: Promise<void> | null = null
let checkedAt = -Infinity
let isAnswered = false

/** Asks which version there is, unless that was asked less than `leastMs` ago. No answer: as it was. */
export function check(leastMs = 0): Promise<void> {
  if (!OWN || (!checking && performance.now() - checkedAt < leastMs)) return Promise.resolve()
  return (checking ??= ask().finally(() => ((checking = null), (checkedAt = performance.now()))))
}
async function ask() {
  try {
    const answer = await fetch('/version.json', { cache: 'no-store', signal: AbortSignal.timeout(ANSWER_MOST_MS) })
    if (!answer.ok) return
    const { version, protocol } = (await answer.json()) as { version?: unknown; protocol?: unknown }
    if (typeof version !== 'string') return
    isAnswered = true
    // (Known since the first of them, when there has been one more since.)
    newer = version === OWN ? null : { version, at: newer?.at ?? Date.now(), isUnfit: protocol !== PROTOCOL }
    for (const fn of listeners) fn()
  } catch {
    // Off the network.
  }
}

/** Asks as the page is opened, and from time to time for as long as it is open. */
export function watchVersion() {
  const openedAt = performance.now()
  const asks = OPENED_ASKS_MS.map((ms) =>
    setTimeout(() => {
      if (!isAnswered) void check().then(() => performance.now() - openedAt < OPENED_MS && refreshByItself())
    }, ms),
  )
  const timer = setInterval(() => document.hidden || void check(), CHECK_EVERY_MS)
  return () => {
    asks.forEach(clearTimeout)
    clearInterval(timer)
  }
}

/** A link has come back after a drop. */
export function linkBack() {
  void check()
  setTimeout(() => void check(), CHECK_AGAIN_MS)
}
/** A link could not be made: the server may no longer let in a page as old as this. */
export function linkRefused() {
  void check(REFUSED_LEAST_MS).then(() => newer?.isUnfit && refreshByItself({ isNeeded: true }))
}

// ── Put off ──

let isLater = false
/** The player would rather go on: no more is said of it (but for a mark, where the screen has a place for one: isPostponed), and the page refreshes by itself only where a scene is loaded anyway (a door, a hand over, another screen); or if it can no longer play. */
export function putOff() {
  isLater = true
  for (const fn of listeners) fn()
}
export const isPutOff = () => isLater
/** Whether there is a new version, and it is put off. */
export const isPostponed = () => isLater && !!newer

// ── Refreshing ──

const spoiled = new Set<() => boolean>()
/** While `fn` says so, there is something in the page that would be lost: it does not refresh by itself, whatever screen is up. Undone by what it returns. */
export function keepPageWhile(fn: () => boolean) {
  spoiled.add(fn)
  return () => {
    spoiled.delete(fn)
  }
}

/** What the player is writing would be lost. */
const isWriting = () => !!document.activeElement?.matches('input, textarea, [contenteditable]')

let isGoing = false

/** `to`: the address to come back at (none: the same); `leave`: what is done of the screen's own first. */
type Going = { to?: string; leave?: () => unknown }

/** The browser's refresh, with nothing of the old version kept. */
export async function refresh({ to, leave }: Going = {}) {
  if (isGoing) return
  isGoing = true
  try {
    sessionStorage.setItem(KEPT, JSON.stringify({ version: newer?.version ?? '', at: Date.now() }))
  } catch {}
  await Promise.all([leave?.(), Promise.race([clearOld().catch(() => {}), new Promise((r) => setTimeout(r, CLEAR_MOST_MS))])])
  leavingPage()
  if (to) location.assign(to)
  else location.reload()
}

/** The page refreshes by itself, if there is a new version (or it `isNeeded` all the same) and nothing is lost; whether it does. */
export function refreshByItself({ isNeeded = false, ...going }: Going & { isNeeded?: boolean } = {}) {
  if (isGoing) return true
  if (!isNeeded && (!newer || isWriting() || [...spoiled].some((fn) => fn()))) return false
  try {
    const last = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as { version: string; at: number } | null
    if (last && last.version === (newer?.version ?? '') && Date.now() - last.at < (isNeeded ? AGAIN_UNFIT_MS : AGAIN_MS)) return false
  } catch {}
  void refresh(going)
  return true
}

/**
 * The service worker (public/sw.js) brought up to date, and what it would first give of the old version taken out: the
 * files whose names are not of their contents. (The pages it asks the network for; they are kept for when there is none.)
 */
async function clearOld() {
  if (!('serviceWorker' in navigator)) return
  const registration = await navigator.serviceWorker.getRegistration()
  await registration?.update().catch(() => {})
  const next = registration?.installing ?? registration?.waiting
  if (next && next.state !== 'activated')
    await new Promise<void>((done) => next.addEventListener('statechange', () => (next.state === 'activated' || next.state === 'redundant') && done()))
  for (const name of await caches.keys()) {
    const cache = await caches.open(name)
    const old = (await cache.keys()).filter(({ url }) => !isKeptOver(new URL(url).pathname))
    await Promise.all(old.map((req) => cache.delete(req)))
  }
}
/** Whether a file kept is as good in a new version: its name is of its contents, or it is a page. */
export const isKeptOver = (path: string) => path.startsWith('/_astro/') || !/\.[a-z0-9]+$/i.test(path)

// ── When a game with no end to wait for refreshes ──

/** So long after the new version is known it is counted down to the refresh, for so long; a fight puts it off, by so much in all at the most (ms). */
export const COUNTED_AFTER_MS = 10 * 60_000
export const COUNT_MS = 60_000
export const PUT_OFF_MOST_MS = 5 * 60_000

/** What is left of the count, and how much it has been put off (ms). */
export type Count = { leftMs: number; putOffMs: number }
export const FULL_COUNT: Count = { leftMs: COUNT_MS, putOffMs: 0 }

/** The count `ms` on, the new version known for `knownMs`, the player busy or not. */
export function countOn(count: Count, ms: number, knownMs: number, isBusy: boolean): Count {
  if (knownMs < COUNTED_AFTER_MS) return count
  if (isBusy && count.putOffMs < PUT_OFF_MOST_MS) return { ...count, putOffMs: count.putOffMs + ms }
  return { ...count, leftMs: Math.max(0, count.leftMs - ms) }
}
/** Whether the count is shown, and goes on. */
export const isCounting = ({ putOffMs }: Count, knownMs: number, isBusy: boolean) => knownMs >= COUNTED_AFTER_MS && (!isBusy || putOffMs >= PUT_OFF_MOST_MS)
