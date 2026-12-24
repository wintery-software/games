// What of Weat is to be made anew by hand, as its admin page has it (components/WeatAdminAssets.tsx; src/weat/assets.ts): on a
// local server only (DEV_ORIGINS). An admin asks for it, looks at it as it was and as it would be, and has it put in the
// game, sent back or cancelled. It is made by scripts/weat-asset-maker.mjs, which acts as `system` (system.ts).
//
//   GET  /api/weat/assets                   { tasks, making, canEdit }: what is not over, the newest first; to anyone but an admin none of it
//   GET  /api/weat/assets/over?time=&page=  AssetsOver: a page of what was over in that time (src/shared/timeRange.ts), the last first
//   POST /api/weat/assets                   { assets, wish, cause? }: a task for each that has none open: { added }
//   POST /api/weat/assets/:id               { act, note? }: TASK_ACTS; `note`: why it is sent back. 409 if it no longer may be
//   PUT  /api/weat/assets/making            { isOn, aDay }: whether tasks are made by themselves, and how many in 24 hours
//   GET  /api/weat/assets/:id/before|after  its picture
//
// And by `system` alone:
//
//   POST /api/weat/assets/next              { task, made, isApproved } | { task: null }: one to put in the game, or else one to make, which is begun with this
//   PUT  /api/weat/assets/:id/before|after  its picture (WebP)
//   POST /api/weat/assets/:id/done          { state, told, rev? }: 'ready' or 'failed' of one being made, 'replaced' or 'failed' of one approved

import { beforePage, pageAsked } from '../src/shared/paging'
import { DAY_MS, stretchAsked } from '../src/shared/timeRange'
import { A_DAY, type AssetsNow, assetsOf, type AssetsOver, type AssetTask, isIcon, isSound, madeOf, mayAct, OVER_PAGE, SIDES, TASK_ACTS, type TaskAct, type TaskState, WISH_MOST } from '../src/weat/assets'
import { GEAR_KINDS, gearOf, type GearKind } from '../src/weat/gear'
import { type AdminEnv, isAdmin } from './admin'
import { type Act, actOf, audited, noReason, systemAct } from './audit'
import type { User } from './auth'
import { SYSTEM_ID } from './system'

/** One being made for longer than this was broken off (the maker gives one up sooner). */
const MAKING_MOST_MS = 60 * 60_000
/** Of those open, the newest told. */
const TOLD_MOST = 1000
const TEXT_MOST = 2000
/** As much as one row of D1 holds, about. */
const PICTURE_BYTES_MOST = 1_900_000

const ASSETS: ReadonlySet<string> = new Set(assetsOf(GEAR_KINDS))
const isAsset = (v: unknown): v is string => typeof v === 'string' && (ASSETS.has(v) || isIcon(v) || isSound(v))
const madeOfTask = (asset: string) => madeOf(asset, (kind) => gearOf(kind as GearKind).is === 'gun')

type Row = { id: number; asset: string; wish: string; cause: string | null; state: TaskState; notes: string; told: string | null; rev: string | null; pictures: number; added_at: number; changed_at: number }
const TASK = `t.id, t.asset, t.wish, t.cause, t.state, t.notes, t.told, t.rev, t.added_at, t.changed_at, (SELECT COUNT(*) FROM weat_asset_pictures p WHERE p.task = t.id) AS pictures FROM weat_asset_tasks t`
const taskOf = ({ notes, pictures, added_at, changed_at, ...t }: Row): AssetTask => ({ ...t, notes: JSON.parse(notes) as string[], pictures: pictures === SIDES.length, addedAt: added_at, changedAt: changed_at })
const bad = (error: string, status = 400) => Response.json({ error }, { status })

/** The answer to `request`, or null if it is not about this. `by`: who is signed in, or `system`. */
export async function handleWeatAssets(request: Request, env: AdminEnv, by: User | typeof SYSTEM_ID): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/weat\/assets(?:\/(making|next|over|\d+)(?:\/(before|after|done))?)?$/)
  if (!path) return null
  if (!env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
  const [, at, part] = path
  const id = Number(at)
  const does = [request.method, id ? ':id' : at, part].filter(Boolean).join(' ')
  const { DB: db } = env
  const now = Date.now()
  const json = async () => ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>

  if (by === SYSTEM_ID) {
    if (does === 'POST next') return Response.json(await next(env, now))
    if (does === 'POST :id done') return done(env, id, await json())
    if (request.method !== 'PUT' || !SIDES.some((s) => s === part)) return null
    const body = new Uint8Array(await request.arrayBuffer())
    if (!body.length || body.length > PICTURE_BYTES_MOST) return bad('picture')
    const [{ results }] = await audited(db, await systemAct(env, 'system', '上传制作前后的图片'), [
      db
        .prepare(`INSERT INTO weat_asset_pictures (task, side, body) SELECT id, ?2, ?3 FROM weat_asset_tasks WHERE id = ?1 AND state = 'making' ON CONFLICT (task, side) DO UPDATE SET body = excluded.body RETURNING side`)
        .bind(id, part, body),
    ])
    return results.length ? Response.json({ ok: true }) : bad('state', 409)
  }

  if (!(await isAdmin(env, by))) return does === 'GET' ? Response.json({ tasks: [], making: { isOn: false, aDay: 0, today: 0, seenAt: null }, canEdit: false } satisfies AssetsNow) : bad('admin', 403)
  const why = request.method === 'GET' ? null : await actOf(request, env, by)
  if (!why && request.method !== 'GET') return noReason()
  switch (does) {
    case 'GET': {
      const [{ results }, making] = await Promise.all([
        db.prepare(`SELECT ${TASK} WHERE t.state NOT IN ('replaced', 'cancelled') ORDER BY t.id DESC LIMIT ?`).bind(TOLD_MOST).all<Row>(),
        db.prepare('SELECT is_on, a_day, seen_at, (SELECT COUNT(*) FROM weat_asset_runs WHERE begun_at > ?) AS today FROM weat_asset_making').bind(now - DAY_MS).first<{ is_on: number; a_day: number; seen_at: number | null; today: number }>(),
      ])
      return Response.json({ tasks: results.map(taskOf), making: { isOn: !!making!.is_on, aDay: making!.a_day, today: making!.today, seenAt: making!.seen_at }, canEdit: true } satisfies AssetsNow)
    }
    case 'GET over': {
      const { from, to } = stretchAsked(url)
      const which = `t.state IN ('replaced', 'cancelled') AND t.changed_at >= ?1 AND t.changed_at < ?2`
      const [rows, counts] = await db.batch([
        db.prepare(`SELECT ${TASK} WHERE ${which} ORDER BY t.changed_at DESC, t.id DESC LIMIT ?3 OFFSET ?4`).bind(from, to, OVER_PAGE, beforePage(pageAsked(url), OVER_PAGE)),
        db.prepare(`SELECT COUNT(*) AS total, COUNT(iif(t.state = 'replaced', 1, NULL)) AS replaced, (SELECT COUNT(*) FROM weat_asset_runs WHERE begun_at >= ?1 AND begun_at < ?2) AS runs FROM weat_asset_tasks t WHERE ${which}`).bind(from, to),
      ])
      return Response.json({ rows: (rows.results as Row[]).map(taskOf), ...(counts.results as Omit<AssetsOver, 'rows'>[])[0] } satisfies AssetsOver)
    }
    case 'POST': {
      const { assets, wish, cause = null } = await json()
      if (!Array.isArray(assets) || !assets.length || assets.length > 50 || !assets.every(isAsset)) return bad('assets')
      if (typeof wish !== 'string' || !wish.trim() || wish.length > WISH_MOST || (cause !== null && (typeof cause !== 'string' || cause.length > WISH_MOST))) return bad('wish')
      const made = await audited(
        db,
        why!,
        [...new Set(assets as string[])].map((asset) =>
          db
            .prepare(`INSERT INTO weat_asset_tasks (asset, wish, cause, state, added_by, added_at, changed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT DO NOTHING RETURNING id`)
            .bind(asset, wish.trim(), cause, isSound(asset) ? 'astra' : 'waiting', by.id, now),
        ),
      )
      return Response.json({ added: made.filter((r) => r.results.length).length })
    }
    case 'PUT making': {
      const { isOn, aDay } = await json()
      if (typeof isOn !== 'boolean' || !A_DAY.some((n) => n === aDay)) return bad('making')
      await audited(db, why!, [db.prepare('UPDATE weat_asset_making SET is_on = ?, a_day = ?').bind(isOn ? 1 : 0, aDay)])
      return Response.json({ ok: true })
    }
    case 'POST :id': {
      const { act, note = '' } = await json()
      if (typeof act !== 'string' || !Object.hasOwn(TASK_ACTS, act)) return bad('act')
      if (typeof note !== 'string' || note.length > WISH_MOST || (act === 'return' && !note.trim())) return bad('note')
      const task = await db.prepare('SELECT state FROM weat_asset_tasks WHERE id = ?').bind(id).first<{ state: TaskState }>()
      if (!task) return new Response('Not found', { status: 404 })
      if (!mayAct(act as TaskAct, task.state)) return bad('state', 409)
      return moved(db, why!, id, task.state, TASK_ACTS[act as TaskAct].to, { note: note.trim() })
    }
    case 'GET :id before':
    case 'GET :id after': {
      const row = await db.prepare('SELECT body FROM weat_asset_pictures WHERE task = ? AND side = ?').bind(id, part).first<{ body: ArrayLike<number> }>()
      return row ? new Response(new Uint8Array(row.body), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' } }) : new Response('Not found', { status: 404 })
    }
    default:
      return new Response('Not found', { status: 404 })
  }
}

/** A task from one state to another; 409 if it is not in that one any more. */
async function moved(db: D1Database, act: Act, id: number, from: TaskState, to: TaskState, { note = '', told = null, rev = null }: { note?: string; told?: string | null; rev?: string | null }): Promise<Response> {
  const [{ results }] = await audited(db, act, [
    db
      .prepare(
        `UPDATE weat_asset_tasks SET state = ?2, changed_at = ?3, notes = CASE WHEN ?4 = '' THEN notes ELSE json_insert(notes, '$[#]', ?4) END, told = COALESCE(?5, told), rev = COALESCE(?6, rev)
         WHERE id = ?1 AND state = ?7 RETURNING id`,
      )
      .bind(id, to, act.at, note, told, rev, from),
  ])
  return results.length ? Response.json({ ok: true }) : bad('state', 409)
}

const FIRST_WAITING = `SELECT id FROM weat_asset_tasks WHERE state = 'waiting' ORDER BY id LIMIT 1`
/** What the maker is to do: put in the game what was approved, whether tasks are made by themselves or not; else make the first that waits, if they are, and there is one left of those in 24 hours. */
async function next(env: AdminEnv, now: number) {
  const { DB: db } = env
  await audited(db, await systemAct(env, 'system', '制作超过 60 分钟未完成'), [
    db.prepare('UPDATE weat_asset_making SET seen_at = ?').bind(now),
    db.prepare(`UPDATE weat_asset_tasks SET state = 'failed', told = '制作中断', changed_at = ?1 WHERE state = 'making' AND changed_at < ?2`).bind(now, now - MAKING_MOST_MS),
  ])
  const approved = await db.prepare(`SELECT ${TASK} WHERE t.state = 'approved' ORDER BY t.changed_at LIMIT 1`).first<Row>()
  if (approved) return { task: taskOf(approved), made: madeOfTask(approved.asset), isApproved: true }
  // (The run first, if one is left, then its own task, if there was a run: told by the time, two takes in one millisecond
  // would be told of each other's.)
  const [, { results }] = await audited<{ id: number }>(db, await systemAct(env, 'system', '按顺序开始制作'), [
    db
      .prepare(
        `INSERT INTO weat_asset_runs (task, begun_at) SELECT id, ?1 FROM weat_asset_tasks WHERE id = (${FIRST_WAITING})
         AND EXISTS (SELECT 1 FROM weat_asset_making WHERE is_on AND a_day > (SELECT COUNT(*) FROM weat_asset_runs WHERE begun_at > ?2))`,
      )
      .bind(now, now - DAY_MS),
    db.prepare(`UPDATE weat_asset_tasks SET state = 'making', changed_at = ? WHERE changes() > 0 AND id = (${FIRST_WAITING}) RETURNING id`).bind(now),
  ])
  if (!results.length) return { task: null }
  const task = taskOf((await db.prepare(`SELECT ${TASK} WHERE t.id = ?`).bind(results[0].id).first<Row>())!)
  return { task, made: madeOfTask(task.asset), isApproved: false }
}

const DONE = { ready: ['making', '制作完成'], failed: ['making', '制作失败'], replaced: ['approved', '已替换'] } as const
async function done(env: AdminEnv, id: number, { state, told, rev = null }: Record<string, unknown>) {
  if (typeof state !== 'string' || !Object.hasOwn(DONE, state) || typeof told !== 'string' || (rev !== null && (typeof rev !== 'string' || !/^[0-9a-f]{40}$/.test(rev)))) return bad('done')
  const task = await env.DB.prepare('SELECT state FROM weat_asset_tasks WHERE id = ?').bind(id).first<{ state: TaskState }>()
  if (!task) return new Response('Not found', { status: 404 })
  const [from, word] = DONE[state as keyof typeof DONE]
  const isReplacing = task.state === 'approved' && state === 'failed'
  return moved(env.DB, await systemAct(env, 'system', isReplacing ? '替换失败' : word), id, isReplacing ? 'approved' : from, state as TaskState, { told: told.slice(0, TEXT_MOST), rev })
}
