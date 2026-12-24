// The log of what admins (admin.ts) and the site itself (system.ts) have done, read on the admin screen (AdminLog.tsx).
// What is changed in the database is written down in the same transaction as the change (logIf); what is changed in a
// game's own world, before it is begun, and then how it went (logged, loggedRun).

import { LOG_PAGE, type LogEntry, type Task } from '../src/shared/adminLog'
import { beforePage, type Paged } from '../src/shared/paging'
import type { Stretch } from '../src/shared/timeRange'

/** `by`: the account. `detail`: to what, in words. `at`: when (ms). `about`: the account it is done to, if it is to one. */
export type Done = { by: string; task: Task; detail: string; at: number; about?: string }

/** An account as it is named there. */
export const accountTold = ({ name, username }: { name: string; username: string }) => (name === username ? name : `${name}（${username}）`)

/** Writes it down if `isSo`, a query, finds anything, which it does only while the change is still to be made: for a batch with the change, before it. */
export const logIf = (db: D1Database, { by, task, detail, at, about }: Done, isSo: string, ...args: unknown[]) =>
  db.prepare(`INSERT INTO admin_log (user_id, task, detail, about, result, created_at) SELECT ?, ?, ?, ?, 'ok', ? WHERE EXISTS (${isSo})`).bind(by, task, detail, about ?? null, at, ...args)

/** Writes it down, does it, and writes down that it is done; should it fail, it stays there as begun. */
export async function logged<T>(db: D1Database, { by, task, detail, at, about }: Done, act: () => Promise<T>): Promise<T> {
  const row = await db.prepare('INSERT INTO admin_log (user_id, task, detail, about, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id').bind(by, task, detail, about ?? null, at).first<{ id: number }>()
  const done = await act()
  await db.prepare("UPDATE admin_log SET result = 'ok' WHERE id = ?").bind(row!.id).run()
  return done
}

/**
 * The same of what is done once for each `run`, however often it is asked for by that name, and may come to something other
 * than 'ok': what it came to. Null, and not done: that name is of something else. (Whoever does it keeps the name with it.)
 */
export async function loggedRun<T extends string>(db: D1Database, { by, task, detail, at, about }: Done, run: string, act: () => Promise<T>): Promise<T | null> {
  const row = await db
    .prepare(
      `INSERT INTO admin_log (user_id, task, detail, about, run, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (run) DO UPDATE SET run = excluded.run WHERE detail = excluded.detail AND task = excluded.task RETURNING id`,
    )
    .bind(by, task, detail, about ?? null, run, at)
    .first<{ id: number }>()
  if (!row) return null
  const result = await act()
  await db.prepare('UPDATE admin_log SET result = ? WHERE id = ?').bind(result, row.id).run()
  return result
}
export const isRun = (run: unknown): run is string => typeof run === 'string' && /^[\w:.-]{1,80}$/.test(run)

/** The log, newest first, LOG_PAGE at a time; `task`: of that alone; `about`: what was done to that account; `from`, `to`: what was done then. */
export async function readLog(db: D1Database, page: number, task: string | null = null, about: string | null = null, { from, to }: Stretch = { from: 0, to: Number.MAX_SAFE_INTEGER }): Promise<Paged<LogEntry>> {
  const which = 'FROM admin_log l LEFT JOIN users u ON u.id = l.user_id WHERE (?1 IS NULL OR l.task = ?1) AND (?2 IS NULL OR l.about = ?2) AND l.created_at >= ?3 AND l.created_at < ?4'
  const asked = [task, about, from, to]
  const [rows, count] = await db.batch([
    db.prepare(`SELECT l.id, l.user_id, u.username, u.name, l.task, l.detail, l.result, l.created_at ${which} ORDER BY l.id DESC LIMIT ?5 OFFSET ?6`).bind(...asked, LOG_PAGE, beforePage(page, LOG_PAGE)),
    db.prepare(`SELECT COUNT(*) AS n ${which}`).bind(...asked),
  ])
  type Row = { id: number; user_id: string; username: string | null; name: string | null; task: Task; detail: string; result: string | null; created_at: number }
  return {
    rows: (rows.results as Row[]).map((r) => ({ id: r.id, user: { id: r.user_id, username: r.username, name: r.name }, task: r.task, detail: r.detail, result: r.result, createdAt: r.created_at })),
    total: (count.results as { n: number }[])[0].n,
  }
}
