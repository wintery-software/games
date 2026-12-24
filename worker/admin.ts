// The site's admins and the admin screen's own requests (Admin.tsx). Two ranks, as root and the sudoers:
//
// - The super admin: the account named in the secret SUPER_ADMIN_ID (`npx wrangler secret put SUPER_ADMIN_ID`).
//   Always an admin, in no table, and nobody can take that away. Only it names and removes the admins.
// - The admins: the accounts in the admins table. They read the players' reports (reports.ts) and use the screen.
//
// On a local server (DEV_ORIGINS) the rank is the dev sign-in's username alone, and the database is not asked: `winter` is
// the super admin, any other a player. There no admins are named or removed (409).
//
//   GET    /api/admin              { isAdmin, isSuper, superAdmin: { id, name } | null, admins: Admin[] } (to an admin;
//                                  to anyone else { isAdmin: false, isSuper: false, superAdmin: null, admins: [] })
//   GET    /api/admin/users?q=     to the super admin: { users: Found[] }, the accounts whose name holds q, or whose id or username is q
//   GET    /api/admin/log?before=ID   { entries: AuditEntry[] } (audit.ts), newest first; of a time (`time`), and of what the filters
//                                  say (src/shared/audit.ts, AUDIT_FILTERS); 403 to anyone but an admin
//   GET    /api/admin/log/choices  AuditChoices: what each filter may be, given the others
//   POST   /api/admin/admins       { id }: to the super admin, that account made an admin: { ok }; 404 if there is none
//   DELETE /api/admin/admins/:id   to the super admin, that one an admin no longer: { ok }
//   (On a local server the last two are 409: the ranks there are the usernames.)

import { AUDIT_FILTERS, type AuditAsked } from '../src/shared/audit'
import { stretchAsked } from '../src/shared/timeRange'
import { actOf, auditChoices, audited, noReason, readAudit } from './audit'
import type { AuthEnv, User } from './auth'
import { SYSTEM_ID } from './system'

export type Admin = { id: string; name: string; addedAt: number }
export type Found = { id: string; username: string; name: string; createdAt: number; isAdmin: boolean; isSuper: boolean }

/** The most accounts a search finds. */
const FOUND_MAX = 20

export interface AdminEnv extends AuthEnv {
  /** (For what the site is running: audit.ts.) */
  ASSETS?: Fetcher
  /** The super admin's account, by its id. */
  SUPER_ADMIN_ID?: string
}

const superId = (env: AdminEnv) => env.SUPER_ADMIN_ID?.trim() || null

/** On a local server, the username whose dev sign-in is the super admin's, and the only admin's. */
const DEV_SUPER_USERNAME = 'winter'
const isDevSuper = (username: string) => username === DEV_SUPER_USERNAME

export function isSuperAdmin(env: AdminEnv, user: User | null) {
  if (!user) return false
  return env.DEV_ORIGINS ? isDevSuper(user.username) : user.id === superId(env)
}

export async function isAdmin(env: AdminEnv, user: User | null) {
  if (!user) return false
  if (env.DEV_ORIGINS) return isDevSuper(user.username)
  if (isSuperAdmin(env, user)) return true
  return !!(await env.DB.prepare('SELECT 1 FROM admins WHERE user_id = ?').bind(user.id).first())
}

/** The admin screen's answer to `request`, or null if it is not its. */
export async function handleAdmin(request: Request, env: AdminEnv, user: User): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/admin(?:\/(users|admins|log)(?:\/([\w-]+))?)?$/)
  if (!path) return null
  const [, part, id] = path
  if (!part && request.method === 'GET') {
    if (!(await isAdmin(env, user))) return Response.json({ isAdmin: false, isSuper: false, superAdmin: null, admins: [] })
    if (env.DEV_ORIGINS) {
      const superAdmin = await env.DB.prepare('SELECT id, name FROM users WHERE username = ?').bind(DEV_SUPER_USERNAME).first<{ id: string; name: string }>()
      return Response.json({ isAdmin: true, isSuper: isSuperAdmin(env, user), isDev: true, superAdmin, admins: [] })
    }
    const sid = superId(env)
    const superAdmin = sid ? await env.DB.prepare('SELECT id, name FROM users WHERE id = ?').bind(sid).first<{ id: string; name: string }>() : null
    const { results } = await env.DB.prepare('SELECT a.user_id AS id, u.name, a.added_at AS addedAt FROM admins a JOIN users u ON u.id = a.user_id WHERE a.user_id IS NOT ?1 ORDER BY a.added_at')
      .bind(sid)
      .all<Admin>()
    return Response.json({ isAdmin: true, isSuper: isSuperAdmin(env, user), superAdmin, admins: results })
  }
  if (part === 'log' && (!id || id === 'choices') && request.method === 'GET') {
    if (!(await isAdmin(env, user))) return Response.json({ error: 'admin' }, { status: 403 })
    const asked = Object.fromEntries(AUDIT_FILTERS.flatMap((f) => (url.searchParams.has(f) ? [[f, url.searchParams.get(f)!]] : []))) as AuditAsked
    if (id) return Response.json(await auditChoices(env.DB, asked, stretchAsked(url)))
    return Response.json({ entries: await readAudit(env.DB, asked, stretchAsked(url), Number(url.searchParams.get('before')) || undefined) })
  }
  if (!isSuperAdmin(env, user)) return Response.json({ error: 'super' }, { status: 403 })
  if (part === 'users' && !id && request.method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 64)
    if (!q) return Response.json({ users: [] })
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.username, u.name, u.created_at, EXISTS (SELECT 1 FROM admins a WHERE a.user_id = u.id) AS is_admin FROM users u
       WHERE u.id <> ?4 AND (u.id = ?1 OR u.username = LOWER(?1) OR u.name LIKE ?2 ESCAPE '\\') ORDER BY u.created_at LIMIT ?3`,
    )
      .bind(q, like, FOUND_MAX, SYSTEM_ID)
      .all<{ id: string; username: string; name: string; created_at: number; is_admin: number }>()
    const sid = superId(env)
    const rank = (u: { id: string; username: string; is_admin: number }) =>
      env.DEV_ORIGINS ? { isAdmin: isDevSuper(u.username), isSuper: isDevSuper(u.username) } : { isAdmin: !!u.is_admin || u.id === sid, isSuper: u.id === sid }
    return Response.json({ users: results.map((u): Found => ({ id: u.id, username: u.username, name: u.name, createdAt: u.created_at, ...rank(u) })) })
  }
  if (part === 'admins' && env.DEV_ORIGINS) return Response.json({ error: 'dev' }, { status: 409 })
  if (part === 'admins' && !id && request.method === 'POST') {
    const { id: who } = ((await request.json().catch(() => null)) ?? {}) as { id?: unknown }
    if (typeof who !== 'string') return Response.json({ error: 'id' }, { status: 400 })
    if (who === SYSTEM_ID || !(await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(who).first())) return new Response('Not found', { status: 404 })
    const act = await actOf(request, env, user)
    if (!act) return noReason()
    // (The account can't be deleted between the check and the insert.)
    await audited(env.DB, act, [env.DB.prepare('INSERT INTO admins (user_id, added_by, added_at) SELECT id, ?2, ?3 FROM users WHERE id = ?1 ON CONFLICT (user_id) DO NOTHING').bind(who, user.id, act.at)])
    return Response.json({ ok: true })
  }
  if (part === 'admins' && id && request.method === 'DELETE') {
    const act = await actOf(request, env, user)
    if (!act) return noReason()
    await audited(env.DB, act, [env.DB.prepare('DELETE FROM admins WHERE user_id = ?').bind(id)])
    return Response.json({ ok: true })
  }
  return new Response('Not found', { status: 404 })
}
