// What players report of a problem met in a game (遇到问题, GameBase; src/shared/report.ts), and the reports screen
// that reads them (the admin screen's, Reports.tsx). A player signed in sends one; only an admin may read them
// (admin.ts).
//
//   POST /api/reports              { screen, kinds, text, facts }: kept: { id }; 400 if it says nothing or is too
//                                  big, 429 past REPORTS_A_DAY_MAX in a day
//   GET  /api/reports?open=1&time=3h&page=1   { rows: ReportRead[], total }, newest first, REPORTS_PAGE at a time (open: those not
//                                  dealt with yet; time: those of then, src/shared/timeRange.ts); 403 for anyone but an admin
//   POST /api/reports/:id          { isDone }: { ok }; 403 for anyone but an admin

import { kindsOf, type Network, REPORT_BYTES_MAX, REPORTS_PAGE, REPORTS_A_DAY_MAX, textOf, type ReportFacts, type ReportRead } from '../src/shared/report'
import { beforePage, pageAsked, type Paged } from '../src/shared/paging'
import { stretchAsked } from '../src/shared/timeRange'
import { logIf } from './adminLog'
import { isAdmin, type AdminEnv } from './admin'
import type { User } from './auth'

const DAY_MS = 86_400_000

type Row = {
  id: number
  user_id: string
  name: string
  screen: string
  kinds: string
  text: string
  facts: string
  ip: string | null
  network: string
  created_at: number
  is_done: number
}

const read = (r: Row): ReportRead => ({
  id: r.id,
  user: { id: r.user_id, name: r.name },
  screen: r.screen,
  kinds: kindsOf(JSON.parse(r.kinds)),
  text: r.text,
  facts: JSON.parse(r.facts) as ReportFacts,
  ip: r.ip,
  network: JSON.parse(r.network) as Network,
  createdAt: r.created_at,
  isDone: !!r.is_done,
})

/** The reports' answer to `request`, or null if it is not theirs. `user`: who sends it, signed in. */
export async function handleReports(request: Request, env: AdminEnv, user: User): Promise<Response | null> {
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
    const since = Date.now() - DAY_MS
    const cf = (request as Request & { cf?: Network }).cf
    const network: Network = cf
      ? { country: cf.country, region: cf.region, city: cf.city, asn: cf.asn, asOrganization: cf.asOrganization, colo: cf.colo, httpProtocol: cf.httpProtocol, clientTcpRtt: cf.clientTcpRtt }
      : {}
    // One statement: the day's count and the insert can't be split by another report.
    const row = await env.DB.prepare(
      `INSERT INTO reports (user_id, screen, kinds, text, facts, user_agent, ip, network, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
       WHERE (SELECT COUNT(*) FROM reports WHERE user_id = ?1 AND created_at > ?10) < ?11
       RETURNING id`,
    )
      .bind(user.id, screen, JSON.stringify(kinds), text, JSON.stringify(body.facts), request.headers.get('User-Agent')?.slice(0, 500) ?? null, request.headers.get('CF-Connecting-IP'), JSON.stringify(network), Date.now(), since, REPORTS_A_DAY_MAX)
      .first<{ id: number }>()
    if (!row) return Response.json({ error: 'many' }, { status: 429 })
    return Response.json({ id: row.id })
  }
  if (!(await isAdmin(env, user))) return Response.json({ error: 'admin' }, { status: 403 })
  if (id === null && request.method === 'GET') {
    const open = url.searchParams.get('open') === '1'
    const { from, to } = stretchAsked(url)
    const which = `FROM reports r LEFT JOIN users u ON u.id = r.user_id WHERE r.created_at >= ?1 AND r.created_at < ?2 ${open ? 'AND r.is_done = 0' : ''}`
    const [rows, count] = await env.DB.batch([
      env.DB.prepare(`SELECT r.id, r.user_id, u.name, r.screen, r.kinds, r.text, r.facts, r.ip, r.network, r.created_at, r.is_done ${which} ORDER BY r.id DESC LIMIT ?3 OFFSET ?4`).bind(from, to, REPORTS_PAGE, beforePage(pageAsked(url), REPORTS_PAGE)),
      env.DB.prepare(`SELECT COUNT(*) AS n ${which}`).bind(from, to),
    ])
    return Response.json({ rows: (rows.results as Row[]).map(read), total: (count.results as { n: number }[])[0].n } satisfies Paged<ReportRead>)
  }
  if (id !== null && request.method === 'POST') {
    const { isDone } = ((await request.json().catch(() => null)) ?? {}) as { isDone?: unknown }
    if (typeof isDone !== 'boolean') return Response.json({ error: 'isDone' }, { status: 400 })
    const is = isDone ? 1 : 0
    const [, { results }] = await env.DB.batch([
      logIf(env.DB, { by: user.id, task: isDone ? 'reportDone' : 'reportOpen', detail: `反馈 ${id}`, at: Date.now() }, 'SELECT 1 FROM reports WHERE id = ? AND is_done <> ?', id, is),
      env.DB.prepare('UPDATE reports SET is_done = ? WHERE id = ? RETURNING id').bind(is, id),
    ])
    if (!results.length) return new Response('Not found', { status: 404 })
    return Response.json({ ok: true })
  }
  return new Response('Not found', { status: 404 })
}
