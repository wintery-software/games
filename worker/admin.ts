// The site's admins and the admin screen's own requests (Admin.tsx). An admin is an account in the admins table;
// on a local server (DEV_ORIGINS) everyone signed in is one. The first is the account named in the secret FIRST_ADMIN
// (`npx wrangler secret put FIRST_ADMIN`), which claims it while there is no admin at all, and no other account may;
// after that only an admin names another, by finding their account by its name or id.
//
//   GET    /api/admin              { isAdmin, canClaim, admins: Admin[] (to an admin; else []) }
//   POST   /api/admin/claim        FIRST_ADMIN made the first admin: { ok }; 403 for any other account, 409 once there is one
//   GET    /api/admin/users?q=     to an admin: { users: Found[] }, the accounts whose name holds q, or whose id is q
//   POST   /api/admin/admins       { id }: to an admin, that account made one: { ok }; 404 if there is none
//   DELETE /api/admin/admins/:id   to an admin, that one no longer: { ok }; 409 for the last

import type { AuthEnv, User } from './auth'

export type Admin = { id: string; name: string; added: number }
export type Found = { id: string; name: string; created: number; isAdmin: boolean }

/** The most accounts a search finds. */
const FOUND_MAX = 20

export interface AdminEnv extends AuthEnv {
  /** The account that may claim the first admin, by its id. */
  FIRST_ADMIN?: string
}

export async function isAdmin(env: AuthEnv, user: User | null) {
  if (!user) return false
  if (env.DEV_ORIGINS) return true
  return !!(await env.DB.prepare('SELECT 1 FROM admins WHERE user_id = ?').bind(user.id).first())
}

const noAdmins = async (env: AuthEnv) => !(await env.DB.prepare('SELECT 1 FROM admins LIMIT 1').first())
const isFirst = (env: AdminEnv, user: User) => !!env.FIRST_ADMIN && env.FIRST_ADMIN.trim() === user.id

/** The admin screen's answer to `request`, or null if it is not its. */
export async function handleAdmin(request: Request, env: AdminEnv, user: User): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/admin(?:\/(claim|users|admins)(?:\/([\w-]+))?)?$/)
  if (!path) return null
  const [, part, id] = path
  if (!part && request.method === 'GET') {
    const is = await isAdmin(env, user)
    const { results } = is
      ? await env.DB.prepare('SELECT a.user_id AS id, u.name, a.added FROM admins a JOIN users u ON u.id = a.user_id ORDER BY a.added').all<Admin>()
      : { results: [] as Admin[] }
    return Response.json({ isAdmin: is, canClaim: !is && isFirst(env, user) && (await noAdmins(env)), admins: results })
  }
  if (part === 'claim' && !id && request.method === 'POST') {
    if (!isFirst(env, user)) return Response.json({ error: 'first' }, { status: 403 })
    const r = await env.DB.prepare('INSERT INTO admins (user_id, added_by, added) SELECT ?, NULL, ? WHERE NOT EXISTS (SELECT 1 FROM admins) RETURNING user_id')
      .bind(user.id, Date.now())
      .first()
    return r ? Response.json({ ok: true }) : Response.json({ error: 'taken' }, { status: 409 })
  }
  if (!(await isAdmin(env, user))) return Response.json({ error: 'admin' }, { status: 403 })
  if (part === 'users' && !id && request.method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 64)
    if (!q) return Response.json({ users: [] })
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.name, u.created, EXISTS (SELECT 1 FROM admins a WHERE a.user_id = u.id) AS is_admin FROM users u
       WHERE u.id = ?1 OR u.name LIKE ?2 ESCAPE '\\' ORDER BY u.created LIMIT ?3`,
    )
      .bind(q, like, FOUND_MAX)
      .all<{ id: string; name: string; created: number; is_admin: number }>()
    return Response.json({ users: results.map((u): Found => ({ id: u.id, name: u.name, created: u.created, isAdmin: !!u.is_admin })) })
  }
  if (part === 'admins' && !id && request.method === 'POST') {
    const { id: who } = ((await request.json().catch(() => null)) ?? {}) as { id?: unknown }
    if (typeof who !== 'string') return Response.json({ error: 'id' }, { status: 400 })
    const r = await env.DB.prepare('INSERT INTO admins (user_id, added_by, added) SELECT id, ?, ? FROM users WHERE id = ? ON CONFLICT (user_id) DO NOTHING RETURNING user_id')
      .bind(user.id, Date.now(), who)
      .first()
    if (!r && !(await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(who).first())) return new Response('Not found', { status: 404 })
    return Response.json({ ok: true })
  }
  if (part === 'admins' && id && request.method === 'DELETE') {
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM admins').first<{ n: number }>()
    if ((n?.n ?? 0) <= 1) return Response.json({ error: 'last' }, { status: 409 })
    await env.DB.prepare('DELETE FROM admins WHERE user_id = ?').bind(id).run()
    return Response.json({ ok: true })
  }
  return new Response('Not found', { status: 404 })
}
