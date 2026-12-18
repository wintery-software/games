// anycube's workshop: the levels players make (src/puzzles/anycube/workshop) and publish, for everyone signed in to
// play. A level sent is read as a draft is (only what one may hold kept) and taken only with a way that wins it,
// played through here: finding a way is too much work for a request, checking one is not.
//
//   GET    /api/anycube/workshop?sort=new|plays|mine&page=N   { levels: Listed[] }, PAGE at a time
//   GET    /api/anycube/workshop/:id                          Listed & { level }; 404 if there is none
//   POST   /api/anycube/workshop       { draft, n, w, l, way }: published (again, in place of the last time): { id };
//                                      400 if the level does not read or the way does not win it
//   DELETE /api/anycube/workshop/:id   unpublished, by its maker: { ok }; 404 if it is not theirs
//   POST   /api/anycube/workshop/:id/played { won }: begun (won: false) or won once more: { ok }

import { type Listed, PAGE } from '../src/puzzles/anycube/workshop/api'
import { draftOf } from '../src/puzzles/anycube/workshop/code'
import { faultOf, toLevel, wins } from '../src/puzzles/anycube/workshop/draft'
import type { AuthEnv, User } from './auth'


/** The most levels one account may have published. */
const MOST_EACH = 200


type Row = { id: string; user_id: string; name: string; maker: string; world: number; fewest: number; plays: number; wins: number; created: number; level?: string }

const listed = (r: Row, user: User): Listed => ({ id: r.id, name: r.name, maker: r.maker, world: r.world, fewest: r.fewest, plays: r.plays, wins: r.wins, created: r.created, mine: r.user_id === user.id })

const COLUMNS = 'w.id, w.user_id, w.name, u.name AS maker, w.world, w.fewest, w.plays, w.wins, w.created'

function newId() {
  const b = crypto.getRandomValues(new Uint8Array(9))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_')
}

/** The workshop's answer to `request`, or null if it is not the workshop's. */
export async function handleWorkshop(request: Request, env: AuthEnv, user: User): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/anycube\/workshop(?:\/([\w-]+)(\/played)?)?$/)
  if (!path) return null
  const [, id, played] = path
  if (!id && request.method === 'GET') {
    const sort = url.searchParams.get('sort')
    const page = Math.max(0, Math.min(1000, Number(url.searchParams.get('page')) || 0))
    const [where, order] = sort === 'mine' ? ['WHERE w.user_id = ?1', 'w.created DESC'] : sort === 'plays' ? ['', 'w.plays DESC, w.created DESC'] : ['', 'w.created DESC']
    const { results } = await env.DB.prepare(`SELECT ${COLUMNS} FROM workshop_levels w JOIN users u ON u.id = w.user_id ${where} ORDER BY ${order} LIMIT ?2 OFFSET ?3`)
      .bind(user.id, PAGE, page * PAGE)
      .all<Row>()
    return Response.json({ levels: results.map((r) => listed(r, user)) })
  }
  if (!id && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { draft?: unknown; way?: unknown } | null
    const draft = draftOf(body, 'sent')
    if (!body || !draft || typeof body.draft !== 'string' || body.draft.length > 64) return Response.json({ error: 'level' }, { status: 400 })
    // (The way is the maker's to find: only that it wins is checked here.)
    if (faultOf(draft)) return Response.json({ error: 'level' }, { status: 400 })
    const level = toLevel(draft)
    if (!wins(level, body.way)) return Response.json({ error: 'way' }, { status: 400 })
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM workshop_levels WHERE user_id = ?').bind(user.id).first<{ n: number }>()
    if ((count?.n ?? 0) >= MOST_EACH) return Response.json({ error: 'many' }, { status: 409 })
    const row = await env.DB.prepare(
      `INSERT INTO workshop_levels (id, user_id, draft_id, name, world, level, fewest, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, draft_id) DO UPDATE SET name = excluded.name, world = excluded.world, level = excluded.level, fewest = excluded.fewest
       RETURNING id`,
    )
      .bind(newId(), user.id, body.draft, draft.name, draft.world, JSON.stringify(level), (body.way as unknown[]).length, Date.now())
      .first<{ id: string }>()
    return Response.json({ id: row!.id })
  }
  if (!id) return new Response('Not found', { status: 404 })
  if (played && request.method === 'POST') {
    const { won } = ((await request.json().catch(() => null)) ?? {}) as { won?: unknown }
    await env.DB.prepare(`UPDATE workshop_levels SET ${won === true ? 'wins = wins + 1' : 'plays = plays + 1'} WHERE id = ?`).bind(id).run()
    return Response.json({ ok: true })
  }
  if (played) return new Response('Not found', { status: 404 })
  if (request.method === 'GET') {
    const r = await env.DB.prepare(`SELECT ${COLUMNS}, w.level FROM workshop_levels w JOIN users u ON u.id = w.user_id WHERE w.id = ?`).bind(id).first<Row>()
    if (!r) return new Response('Not found', { status: 404 })
    return Response.json({ ...listed(r, user), level: JSON.parse(r.level!) })
  }
  if (request.method === 'DELETE') {
    const r = await env.DB.prepare('DELETE FROM workshop_levels WHERE id = ? AND user_id = ? RETURNING id').bind(id, user.id).first()
    if (!r) return new Response('Not found', { status: 404 })
    return Response.json({ ok: true })
  }
  return new Response('Not found', { status: 404 })
}
