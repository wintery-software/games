// anycube's workshop: the levels players make (src/puzzles/anycube/workshop) and publish, for everyone signed in to
// play. A level sent is read as a draft is (only what one may hold kept) and taken only with two ways that win it,
// played through here: the one its maker won it in, and the fewest (no longer than the maker's) found in their
// browser. Finding a way is too much work for a request, checking one is not.
//
//   GET    /api/anycube/workshop?sort=new|plays|rated|mine&page=N   { levels: Listed[] }, PAGE at a time
//   GET    /api/anycube/workshop/:id                          Listed & { level, myStars }; 404 if there is none
//   POST   /api/anycube/workshop       { draft, n, w, l, way, best }: published (again, in place of the last time): { id };
//                                      400 if the level does not read, a way does not win it or best is the longer
//   DELETE /api/anycube/workshop/:id   unpublished, by its maker: { ok }; 404 if it is not theirs
//   POST   /api/anycube/workshop/:id/played { won }: begun (won: false) or won once more: { ok }
//   POST   /api/anycube/workshop/:id/rate { stars }: the player's stars (1 to 5) for it, given or changed: { stars, rated }
//                                      (its average and how many gave it); 403 for one's own, 404 if there is none

import { type Listed, PAGE } from '../src/puzzles/anycube/workshop/api'
import { draftOf } from '../src/puzzles/anycube/workshop/code'
import { faultOf, toLevel, wins } from '../src/puzzles/anycube/workshop/draft'
import type { AuthEnv, User } from './auth'


/** The most levels one account may have published. */
const MOST_EACH = 200


type Row = { id: string; user_id: string; name: string; maker: string; world: number; fewest: number; plays: number; wins: number; stars_sum: number; stars_count: number; created_at: number; level?: string }

/** The stars' average, to a tenth; null with none given. */
const average = (sum: number, count: number) => (count ? Math.round((sum / count) * 10) / 10 : null)

const listed = (r: Row, user: User): Listed => ({
  id: r.id,
  name: r.name,
  maker: r.maker,
  world: r.world,
  fewest: r.fewest,
  plays: r.plays,
  wins: r.wins,
  stars: average(r.stars_sum, r.stars_count),
  rated: r.stars_count,
  createdAt: r.created_at,
  mine: r.user_id === user.id,
})

const COLUMNS = 'w.id, w.user_id, w.name, u.name AS maker, w.world, w.fewest, w.plays, w.wins, w.stars_sum, w.stars_count, w.created_at'

function newId() {
  const b = crypto.getRandomValues(new Uint8Array(9))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_')
}

/** The workshop's answer to `request`, or null if it is not the workshop's. */
export async function handleWorkshop(request: Request, env: AuthEnv, user: User): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/anycube\/workshop(?:\/([\w-]+)(\/played|\/rate)?)?$/)
  if (!path) return null
  const [, id, sub] = path
  const played = sub === '/played'
  const rate = sub === '/rate'
  if (!id && request.method === 'GET') {
    const sort = url.searchParams.get('sort')
    const page = Math.max(0, Math.min(1000, Number(url.searchParams.get('page')) || 0))
    const [where, order] =
      sort === 'mine'
        ? ['WHERE w.user_id = ?1', 'w.created_at DESC']
        : sort === 'plays'
          ? ['', 'w.plays DESC, w.created_at DESC']
          : sort === 'rated'
            ? // (The best liked first; of those given none, the newest.)
              ['', 'w.stars_count = 0, CAST(w.stars_sum AS REAL) / MAX(w.stars_count, 1) DESC, w.stars_count DESC, w.created_at DESC']
            : ['', 'w.created_at DESC']
    const { results } = await env.DB.prepare(`SELECT ${COLUMNS} FROM workshop_levels w JOIN users u ON u.id = w.user_id ${where} ORDER BY ${order} LIMIT ?2 OFFSET ?3`)
      .bind(user.id, PAGE, page * PAGE)
      .all<Row>()
    return Response.json({ levels: results.map((r) => listed(r, user)) })
  }
  if (!id && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { draft?: unknown; way?: unknown; best?: unknown } | null
    const draft = draftOf(body, 'sent')
    if (!body || !draft || typeof body.draft !== 'string' || body.draft.length > 64) return Response.json({ error: 'level' }, { status: 400 })
    if (faultOf(draft)) return Response.json({ error: 'level' }, { status: 400 })
    const level = toLevel(draft)
    // (That the fewest is the fewest is the browser's word: only that it wins, and is no longer, is checked here.)
    if (!wins(level, body.way) || !wins(level, body.best)) return Response.json({ error: 'way' }, { status: 400 })
    const [way, best] = [body.way as unknown[], body.best as unknown[]]
    if (best.length > way.length) return Response.json({ error: 'way' }, { status: 400 })
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM workshop_levels WHERE user_id = ?').bind(user.id).first<{ n: number }>()
    if ((count?.n ?? 0) >= MOST_EACH) return Response.json({ error: 'many' }, { status: 409 })
    const row = await env.DB.prepare(
      `INSERT INTO workshop_levels (id, user_id, draft_id, name, world, level, fewest, author_moves, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, draft_id) DO UPDATE SET name = excluded.name, world = excluded.world, level = excluded.level, fewest = excluded.fewest, author_moves = excluded.author_moves
       RETURNING id`,
    )
      .bind(newId(), user.id, body.draft, draft.name, draft.world, JSON.stringify(level), best.length, way.length, Date.now())
      .first<{ id: string }>()
    return Response.json({ id: row!.id })
  }
  if (!id) return new Response('Not found', { status: 404 })
  if (played && request.method === 'POST') {
    const { won } = ((await request.json().catch(() => null)) ?? {}) as { won?: unknown }
    await env.DB.prepare(`UPDATE workshop_levels SET ${won === true ? 'wins = wins + 1' : 'plays = plays + 1'} WHERE id = ?`).bind(id).run()
    return Response.json({ ok: true })
  }
  if (rate && request.method === 'POST') {
    const { stars } = ((await request.json().catch(() => null)) ?? {}) as { stars?: unknown }
    if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) return Response.json({ error: 'stars' }, { status: 400 })
    const r = await env.DB.prepare('SELECT user_id FROM workshop_levels WHERE id = ?').bind(id).first<{ user_id: string }>()
    if (!r) return new Response('Not found', { status: 404 })
    if (r.user_id === user.id) return Response.json({ error: 'own' }, { status: 403 })
    const [, , sums] = await env.DB.batch([
      env.DB.prepare('INSERT INTO workshop_ratings (user_id, level_id, stars) VALUES (?, ?, ?) ON CONFLICT (user_id, level_id) DO UPDATE SET stars = excluded.stars').bind(user.id, id, stars),
      env.DB.prepare(
        'UPDATE workshop_levels SET stars_sum = (SELECT COALESCE(SUM(stars), 0) FROM workshop_ratings WHERE level_id = ?1), stars_count = (SELECT COUNT(*) FROM workshop_ratings WHERE level_id = ?1) WHERE id = ?1',
      ).bind(id),
      env.DB.prepare('SELECT stars_sum, stars_count FROM workshop_levels WHERE id = ?').bind(id),
    ])
    const s = (sums.results as { stars_sum: number; stars_count: number }[])[0]
    return Response.json({ stars: average(s.stars_sum, s.stars_count), rated: s.stars_count })
  }
  if (played || rate) return new Response('Not found', { status: 404 })
  if (request.method === 'GET') {
    const r = await env.DB.prepare(`SELECT ${COLUMNS}, w.level, (SELECT stars FROM workshop_ratings WHERE level_id = w.id AND user_id = ?2) AS my_stars FROM workshop_levels w JOIN users u ON u.id = w.user_id WHERE w.id = ?1`)
      .bind(id, user.id)
      .first<Row & { my_stars: number | null }>()
    if (!r) return new Response('Not found', { status: 404 })
    return Response.json({ ...listed(r, user), level: JSON.parse(r.level!), myStars: r.my_stars ?? null })
  }
  if (request.method === 'DELETE') {
    const r = await env.DB.prepare('DELETE FROM workshop_levels WHERE id = ? AND user_id = ? RETURNING id').bind(id, user.id).first()
    if (!r) return new Response('Not found', { status: 404 })
    return Response.json({ ok: true })
  }
  return new Response('Not found', { status: 404 })
}
