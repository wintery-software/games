// The survival guide's lines in Weat (src/weat/tips.ts), as edited on its admin page (WeatAdmin.tsx). They are edited
// on a local server only (DEV_ORIGINS), by its admins (admin.ts); kept in the database, they outlast every update.
//
//   GET /api/weat/tips    { tips, version, canEdit }: the lists as last edited, by language, null if none was (version 0)
//   PUT /api/weat/tips    { tips, version }: all of the edited lists, edited from that version: { version }; 400 if one is no
//                         list (tipsOf), 409 if another edit came first, 403 for anyone who may not, 404 on the site

import { tipsOf } from '../src/weat/tips'
import { isAdmin, type AdminEnv } from './admin'
import type { User } from './auth'

/** The lines' answer to `request`, or null if it is not theirs. */
export async function handleWeatTips(request: Request, env: AdminEnv, user: User): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/weat/tips') return null
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT tips, version FROM weat_tips WHERE id = 1').first<{ tips: string; version: number }>()
    const canEdit = !!env.DEV_ORIGINS && (await isAdmin(env, user))
    return Response.json({ tips: row && tipsOf(JSON.parse(row.tips)), version: row?.version ?? 0, canEdit })
  }
  if (request.method !== 'PUT' || !env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
  if (!(await isAdmin(env, user))) return Response.json({ error: 'admin' }, { status: 403 })
  const body = ((await request.json().catch(() => null)) ?? {}) as { tips?: unknown; version?: unknown }
  const tips = tipsOf(body.tips)
  if (!tips || !Number.isInteger(body.version)) return Response.json({ error: 'tips' }, { status: 400 })
  // One statement: no other edit comes between the version read and the list written.
  const row = await env.DB.prepare(
    `INSERT INTO weat_tips (id, tips, version, edited_by, edited_at)
     SELECT 1, ?1, 1, ?3, ?4 WHERE ?2 = 0 OR EXISTS (SELECT 1 FROM weat_tips)
     ON CONFLICT (id) DO UPDATE SET tips = excluded.tips, version = version + 1, edited_by = excluded.edited_by, edited_at = excluded.edited_at WHERE version = ?2
     RETURNING version`,
  )
    .bind(JSON.stringify(tips), body.version, user.id, Date.now())
    .first<{ version: number }>()
  return row ? Response.json({ version: row.version }) : Response.json({ error: 'version' }, { status: 409 })
}
