// What is edited of Weat on its admin page (WeatAdmin.tsx), one kind of thing after another: each is one value, kept
// whole as JSON in a table of its own with a single row (migrations/0010, 0011), so it outlasts every update. It is
// edited on a local server only (DEV_ORIGINS), by its admins (admin.ts).
//
//   GET /api/weat/<what>    { <what>, version, canEdit }: as last edited, null if it never was (version 0)
//   PUT /api/weat/<what>    { <what>, version }: all of it, edited from that version: { version }; 400 if it is not what
//                           it should be, 409 if another edit came first, 403 for anyone who may not, 404 on the site

import { logIf } from './adminLog'
import { isAdmin, type AdminEnv } from './admin'
import type { User } from './auth'

/** `what`: its name in the path, the table and the messages. `of`: as it is kept, or null if it is not that. `read`: what was kept, as it holds now. `keep`: what is kept of it, if not all. `told`: what an edit changed, in words, for the log (adminLog.ts). */
export type Edited<T> = { what: 'tips' | 'guns'; of: (v: unknown) => T | null; read?: (v: unknown) => T | null; keep?: (v: T) => unknown; told: (was: T | null, now: T) => string }

export async function readEdited<T>(db: D1Database, { what, read }: Edited<T>): Promise<{ value: T | null; version: number }> {
  const row = await db.prepare(`SELECT ${what} AS value, version FROM weat_${what} WHERE id = 1`).first<{ value: string; version: number }>()
  if (!row) return { value: null, version: 0 }
  const value: unknown = JSON.parse(row.value)
  return { value: read ? read(value) : (value as T), version: row.version }
}

/** The answer to `request`, or null if it is not about this. `onKept`: once an edit is kept. */
export async function handleEdited<T>(request: Request, env: AdminEnv, user: User, edited: Edited<T>, onKept?: () => Promise<unknown>): Promise<Response | null> {
  const { what, of, keep = (v) => v, told } = edited
  if (new URL(request.url).pathname !== `/api/weat/${what}`) return null
  if (request.method === 'GET') {
    const { value, version } = await readEdited(env.DB, edited)
    return Response.json({ [what]: value, version, canEdit: !!env.DEV_ORIGINS && (await isAdmin(env, user)) })
  }
  if (request.method !== 'PUT' || !env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
  if (!(await isAdmin(env, user))) return Response.json({ error: 'admin' }, { status: 403 })
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const value = of(body[what])
  if (!value || !Number.isInteger(body.version)) return Response.json({ error: what }, { status: 400 })
  // (What it changes: of the version it is edited from. Should that not be the last, nothing is written.)
  const was = await readEdited(env.DB, edited)
  const at = Date.now()
  // One statement: no other edit comes between the version read and the value written.
  const [, { results }] = await env.DB.batch<{ version: number }>([
    logIf(env.DB, { by: user.id, task: what, detail: told(was.value, value), at }, `SELECT 1 WHERE COALESCE((SELECT version FROM weat_${what}), 0) = ?`, body.version),
    env.DB.prepare(
      `INSERT INTO weat_${what} (id, ${what}, version, edited_by, edited_at)
       SELECT 1, ?1, 1, ?3, ?4 WHERE ?2 = 0 OR EXISTS (SELECT 1 FROM weat_${what})
       ON CONFLICT (id) DO UPDATE SET ${what} = excluded.${what}, version = version + 1, edited_by = excluded.edited_by, edited_at = excluded.edited_at WHERE version = ?2
       RETURNING version`,
    ).bind(JSON.stringify(keep(value)), body.version, user.id, at),
  ])
  const row = results[0]
  if (!row) return Response.json({ error: 'version' }, { status: 409 })
  // (Kept it is, whatever comes of this.)
  await onKept?.().catch((e) => console.warn(`${what}:`, e))
  return Response.json({ version: row.version })
}
