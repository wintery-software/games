// The errors that nothing caught, of the pages and of the server, kept for their repair (weatRepairs.ts; migrations/0037):
// an hour's of a kind as one row, with nothing of who met them (src/shared/errors.ts). On a local server only (DEV_ORIGINS):
// on the site nothing is kept, and the pages are told so (404).
//
//   POST /api/errors   { place, text, stack, n }: what a page met, `n` times since it last told of it; signed in

import { framesOf, idOf, placeOf, type Problem, PROBLEM_BYTES_MOST, problemOf, redacted } from '../src/shared/errors'
import type { Met } from '../src/weat/repairs'
import { weatVersion } from './weatVersion'

const HOUR_MS = 3_600_000
const KEPT_MS = 30 * 24 * HOUR_MS
/** The most kinds kept of an hour: what is new after them is not. */
const KINDS_MOST = 100
/** No more is believed of one page at once. */
const TIMES_MOST = 100_000

type Env = { DB: D1Database; ASSETS?: Fetcher; DEV_ORIGINS?: string }

async function keep(env: Env, problem: Problem, n: number) {
  const now = Date.now()
  const hour = Math.floor(now / HOUR_MS)
  const version = env.ASSETS ? ((await weatVersion({ ASSETS: env.ASSETS }))?.number ?? null) : null
  await env.DB.batch([
    env.DB
      .prepare(
        `INSERT INTO errors (hour, id, side, place, text, stack, version, n, first_at, last_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9 WHERE (SELECT COUNT(*) FROM errors WHERE hour = ?1) < ?10 OR EXISTS (SELECT 1 FROM errors WHERE hour = ?1 AND id = ?2)
         ON CONFLICT (hour, id) DO UPDATE SET n = n + excluded.n, last_at = excluded.last_at, stack = excluded.stack, version = excluded.version`,
      )
      .bind(hour, idOf(problem), problem.side, problem.place, problem.text, problem.stack, version, n, now, KINDS_MOST),
    env.DB.prepare('DELETE FROM errors WHERE hour < ?').bind(hour - KEPT_MS / HOUR_MS),
  ])
}
/** Keeps one the server met. Whatever comes of that, no more goes wrong for it. */
export async function keepProblem(env: Env, side: Problem['side'], place: string, e: unknown) {
  if (env.DEV_ORIGINS) await keep(env, problemOf(side, place, e), 1).catch((no) => console.warn('errors:', no))
}

/** The answer to a page that tells of one, or null if `request` is not about this. */
export async function handleErrors(request: Request, env: Env): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/errors') return null
  if (!env.DEV_ORIGINS || request.method !== 'POST') return new Response('Not found', { status: 404 })
  const raw = await request.text()
  let said: Record<string, unknown> | null = null
  try {
    said = raw.length > PROBLEM_BYTES_MOST ? null : JSON.parse(raw)
  } catch {
    // (Not what a page of ours sends.)
  }
  const { place, text, stack, n } = said ?? {}
  if (typeof place !== 'string' || typeof text !== 'string' || !text || typeof stack !== 'string' || !Number.isInteger(n) || (n as number) < 1) return Response.json({ error: 'error' }, { status: 400 })
  await keep(env, { side: 'browser', place: placeOf(place), text: redacted(text), stack: framesOf(stack).join('\n') }, Math.min(n as number, TIMES_MOST))
  return Response.json({ ok: true })
}

/** Those met since, of each kind as one. */
export async function errorsSince(db: D1Database, from: number): Promise<Met[]> {
  type Row = Problem & { id: string; n: number; first_at: number; last_at: number }
  // (The stack is that of any of its hours.)
  const { results } = await db.prepare('SELECT id, side, place, text, stack, SUM(n) AS n, MIN(first_at) AS first_at, MAX(last_at) AS last_at FROM errors WHERE last_at >= ? GROUP BY id').bind(from).all<Row>()
  return results.map(({ first_at, last_at, ...r }) => ({ ...r, firstAt: first_at, lastAt: last_at }))
}
