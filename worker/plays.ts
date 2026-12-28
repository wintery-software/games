// The time players play each game, for the library they have at the account service (accounts.ts; its README, "Games, play time and
// achievements"). It is counted in `plays`, and reported from there every few minutes (wrangler.toml, `crons`), so none of it is lost
// while the service gives no answer, and no game waits for it.
//
// A game with a room is counted by its room, as its players' messages come (playIn); one played in the page alone, by the page:
//
//   POST /api/plays   { game, startedMsAgo, endedMsAgo }: played from then to then → { ok }
//
// which is reported as not verified. An account's time in a game is counted once, however many devices it plays on: only what comes
// after all that is counted already.

import { CATALOG, gameAt } from '../src/shared/catalog'
import { newClock, type PlayClock, type PlayEvent, runClock } from '../src/shared/playClock'
import { accountsOn, ask } from './accounts'
import type { AuthEnv, User } from './auth'

const SITE = 'https://games.wintery.io'
/** Played again within so long, it is the same session still. */
const SESSION_GAP_MS = 30 * 60_000
/** The most a page may say at once, more than it ever has to (playClock.ts, WRITE_MS and IDLE_MS). */
const PAGE_SPAN_MAX_MS = 10 * 60_000
/** The most sessions the service takes at once. */
const REPORT_MAX = 100

type Db = Pick<AuthEnv, 'DB'>
type Play = { userId: string; game: string; from: number; to: number; isVerified: boolean }

export async function countPlay(env: Db, { userId, game, from, to, isVerified }: Play) {
  const latest = '(SELECT MAX(last_active_at) FROM plays WHERE user_id = ?1 AND game = ?2)'
  await env.DB.batch([
    // A new session, but where the latest goes on.
    env.DB.prepare(
      `INSERT INTO plays (id, user_id, game, started_at, last_active_at, is_verified)
       SELECT ?3, ?1, ?2, start, start, ?6 FROM (SELECT MAX(?4, COALESCE(${latest}, 0)) AS start)
       WHERE start < ?5 AND NOT EXISTS (SELECT 1 FROM plays WHERE user_id = ?1 AND game = ?2 AND last_active_at = ${latest} AND last_active_at >= ?4 - ${SESSION_GAP_MS} AND is_verified = ?6)`,
    ).bind(userId, game, crypto.randomUUID(), from, to, Number(isVerified)),
    env.DB.prepare(
      `UPDATE plays SET played_ms = played_ms + ?4 - MAX(?3, last_active_at), last_active_at = ?4
       WHERE last_active_at < ?4 AND id = (SELECT id FROM plays WHERE user_id = ?1 AND game = ?2 ORDER BY last_active_at DESC, started_at DESC LIMIT 1)`,
    ).bind(userId, game, from, to),
  ])
}

/**
 * The clock of the player at `ws`, in a room of the game at `path`, run on what has happened (playClock.ts). It is kept with the
 * socket, which the room's sleep does not end. The room never waits for it.
 */
export function playIn(env: Db, ws: WebSocket, userId: string, path: string, event: PlayEvent) {
  const now = Date.now()
  const kept = ws.deserializeAttachment() as { clock?: PlayClock } | null
  // (An aim moves many times a second.)
  if (kept?.clock && !event.isEnd && now - kept.clock.inputAt < 1000) return
  const { clock, span } = runClock(kept?.clock ?? newClock(now), now, event)
  if (ws.readyState === WebSocket.OPEN) ws.serializeAttachment({ ...kept, clock: event.isEnd ? undefined : clock })
  if (span) void countPlay(env, { userId, game: gameAt(path).id, ...span, isVerified: true }).catch((e) => console.warn(e))
}

/** The answer to a page's request, or null if it is none of these. */
export async function handlePlays(request: Request, env: Db, user: User): Promise<Response | null> {
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/plays') return null
  const { game, startedMsAgo, endedMsAgo } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const isKnown = CATALOG.some(({ id, path }) => id === game && !path.startsWith('/cards/'))
  if (!isKnown || !Number.isSafeInteger(startedMsAgo) || !Number.isSafeInteger(endedMsAgo) || (endedMsAgo as number) < 0) return new Response('Bad request', { status: 400 })
  const to = Date.now() - (endedMsAgo as number)
  const from = Math.max(Date.now() - (startedMsAgo as number), to - PAGE_SPAN_MAX_MS)
  if (from < to) await countPlay(env, { userId: user.id, game: game as string, from, to, isVerified: false })
  return Response.json({ ok: true })
}

/** Whether the service has the games as they are now: told by each running copy of the Worker once. */
let isCatalogSent = false

/** What the service has not had yet is reported to it. (Never by a local server: the players' library is the site's.) */
export async function reportPlays(env: AuthEnv) {
  if (!accountsOn(env) || env.DEV_ORIGINS) return
  if (!isCatalogSent) await ask(env, 'catalog', { games: CATALOG.map(({ id, name, path, icon }) => ({ id, name, url: SITE + path, icon: `${SITE}/icons/games/${icon}.png` })) })
  isCatalogSent = true
  for (let isMore = true; isMore; ) {
    const { results } = await env.DB.prepare(
      `SELECT p.id, COALESCE(a.peer_id, p.user_id) AS userId, p.game AS gameId, p.started_at AS startedAt, p.last_active_at AS lastActiveAt, p.played_ms AS playedMs, p.is_verified AS isVerified
       FROM plays p LEFT JOIN account_peers a ON a.user_id = p.user_id WHERE p.reported_at IS NULL OR p.reported_at < p.last_active_at ORDER BY p.last_active_at LIMIT ${REPORT_MAX}`,
    ).all<{ id: string; userId: string; gameId: string; startedAt: number; lastActiveAt: number; playedMs: number; isVerified: number }>()
    if (!results.length) break
    const told = await ask<{ rejected: { index: number; error: string }[] }>(env, 'activity', { sessions: results.map((play) => ({ ...play, isVerified: !!play.isVerified })) })
    if (!told) break
    const errors = new Map(told.rejected.map(({ index, error }) => [index, error]))
    if (errors.size) console.warn('plays: rejected', JSON.stringify(told.rejected.map(({ index, error }) => ({ ...results[index], error }))))
    // A game it does not know: told of the games again, then of this. Else one refused is refused for good (and, its record deleted by
    // the player, what they play from here on is a new session).
    if ([...errors.values()].includes('game')) isCatalogSent = false
    await env.DB.batch(
      results.flatMap(({ id, lastActiveAt }, i) =>
        errors.get(i) === 'game' ? [] : [errors.has(i) ? env.DB.prepare('DELETE FROM plays WHERE id = ?').bind(id) : env.DB.prepare('UPDATE plays SET reported_at = ? WHERE id = ?').bind(lastActiveAt, id)],
      ).concat(env.DB.prepare('DELETE FROM plays WHERE reported_at >= last_active_at AND last_active_at < ?').bind(Date.now() - SESSION_GAP_MS)),
    )
    isMore = isCatalogSent && results.length === REPORT_MAX
  }
}
