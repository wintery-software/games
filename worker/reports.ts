// What players report of a problem met in a game (遇到问题, GameBase; src/shared/report.ts), and the reports screen
// that reads them (Reports.tsx). Anyone may send one, signed in or not; only a reader may read them: an account
// named in REPORT_READERS (a secret: `npx wrangler secret put REPORT_READERS`), or anyone signed in on a local server (DEV_ORIGINS).
//
//   POST /api/reports              { screen, kinds, text, facts }: kept: { id }; 400 if it says nothing or is too
//                                  big, 429 past REPORTS_A_DAY_MAX in a day
//   GET  /api/reports?open=1&before=ID   { reports: ReportRead[] }, newest first, PAGE at a time (open: those not
//                                  dealt with yet); 403 for anyone but a reader
//   POST /api/reports/:id          { isDone }: { ok }; 403 for anyone but a reader

import { kindsOf, REPORT_BYTES_MAX, REPORTS_A_DAY_MAX, textOf, type ReportFacts, type ReportRead } from '../src/shared/report'
import { sha256, type AuthEnv, type User } from './auth'

export interface ReportsEnv extends AuthEnv {
  /** The accounts that may read the reports, by id, comma-separated. */
  REPORT_READERS?: string
}

/** Reports in a page of the list. */
const PAGE = 50
const DAY_MS = 86_400_000

type Row = {
  id: number
  user_id: string | null
  name: string | null
  screen: string
  kinds: string
  text: string
  facts: string
  country: string | null
  created: number
  is_done: number
}

export const canReadReports = (env: ReportsEnv, user: User | null) =>
  !!user && (!!env.DEV_ORIGINS || (env.REPORT_READERS ?? '').split(',').some((id) => id.trim() === user.id))

const read = (r: Row): ReportRead => ({
  id: r.id,
  user: r.user_id ? { id: r.user_id, name: r.name ?? '' } : null,
  screen: r.screen,
  kinds: kindsOf(JSON.parse(r.kinds)),
  text: r.text,
  facts: JSON.parse(r.facts) as ReportFacts,
  country: r.country,
  created: r.created,
  isDone: !!r.is_done,
})

/** The reports' answer to `request`, or null if it is not theirs. `user`: who sends it, null signed out. */
export async function handleReports(request: Request, env: ReportsEnv, user: User | null): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/reports(?:\/(\d+))?$/)
  if (!path) return null
  const id = path[1] ? Number(path[1]) : null
  if (id === null && request.method === 'POST') {
    const raw = await request.text()
    if (raw.length > REPORT_BYTES_MAX) return Response.json({ error: 'big' }, { status: 400 })
    let body: { screen?: unknown; kinds?: unknown; text?: unknown; facts?: unknown } | null = null
    try {
      body = JSON.parse(raw)
    } catch {
      body = null
    }
    const kinds = kindsOf(body?.kinds)
    const text = textOf(body?.text)
    const screen = typeof body?.screen === 'string' ? body.screen.slice(0, 200) : ''
    if (!screen || (!kinds.length && !text) || typeof body?.facts !== 'object' || body.facts === null) return Response.json({ error: 'empty' }, { status: 400 })
    const address = await sha256(`report:${request.headers.get('CF-Connecting-IP') ?? ''}`)
    const since = Date.now() - DAY_MS
    const sent = user
      ? await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE user_id = ? AND created > ?').bind(user.id, since).first<{ n: number }>()
      : await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE address = ? AND created > ?').bind(address, since).first<{ n: number }>()
    if ((sent?.n ?? 0) >= REPORTS_A_DAY_MAX) return Response.json({ error: 'many' }, { status: 429 })
    const cf = (request as Request & { cf?: { country?: string } }).cf
    const row = await env.DB.prepare(
      'INSERT INTO reports (user_id, address, screen, kinds, text, facts, user_agent, country, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
    )
      .bind(user?.id ?? null, address, screen, JSON.stringify(kinds), text, JSON.stringify(body.facts), request.headers.get('User-Agent')?.slice(0, 500) ?? null, cf?.country ?? null, Date.now())
      .first<{ id: number }>()
    return Response.json({ id: row!.id })
  }
  if (!canReadReports(env, user)) return Response.json({ error: 'reader' }, { status: user ? 403 : 401 })
  if (id === null && request.method === 'GET') {
    const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER
    const open = url.searchParams.get('open') === '1'
    const { results } = await env.DB.prepare(
      `SELECT r.id, r.user_id, u.name, r.screen, r.kinds, r.text, r.facts, r.country, r.created, r.is_done FROM reports r LEFT JOIN users u ON u.id = r.user_id
       WHERE r.id < ?1 ${open ? 'AND r.is_done = 0' : ''} ORDER BY r.id DESC LIMIT ?2`,
    )
      .bind(before, PAGE)
      .all<Row>()
    return Response.json({ reports: results.map(read) })
  }
  if (id !== null && request.method === 'POST') {
    const { isDone } = ((await request.json().catch(() => null)) ?? {}) as { isDone?: unknown }
    if (typeof isDone !== 'boolean') return Response.json({ error: 'isDone' }, { status: 400 })
    const r = await env.DB.prepare('UPDATE reports SET is_done = ? WHERE id = ? RETURNING id').bind(isDone ? 1 : 0, id).first()
    if (!r) return new Response('Not found', { status: 404 })
    return Response.json({ ok: true })
  }
  return new Response('Not found', { status: 404 })
}
