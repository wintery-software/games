// The audit log (migrations/0032): every change of what admins manage, an attribute a row, with who made it, when, why, and
// what the site was running. Rows are only ever added: the database itself refuses to change or take away one.
//
// There is one way to change something, for a page, a script and a timed task alike:
//
//   const act = await actOf(request, env, user)          who, and why (the header X-Reason); null: no reason is given, 400
//   await audited(env.DB, act, [statement, …])           the changes, in one transaction; answers what each came to
//
// What it was and is now is not said by who changes it: the table's own triggers write it down, in the same transaction, and
// only what did change. So a new table that admins change needs its triggers, in the migration that makes it, and no more
// (test/auditServer.test.ts looks). What a Durable Object keeps itself has no triggers: it puts `pending(act, entries)` in the same
// write as the change, and has `sendPending` hand it on to the log, again until it is there.

import { AUDIT_FILTERS, AUDIT_PAGE, AUDIT_REASON_MOST, type AuditAsked, type AuditChoice, type AuditChoices, type AuditEntry, type AuditSource, type AuditValue, REASON_HEADER } from '../src/shared/audit'
import type { User } from './auth'
import { SYSTEM_ID } from './system'

export type Act = { at: number; actor: string; source: AuditSource; request: string; version: string | null; commit: string | null; reason: string }
export type Entry = { action?: AuditEntry['action']; type: string; object: string; attribute: string; before: AuditValue; after: AuditValue }
type Assets = { ASSETS?: { fetch(url: string): Promise<Response> } }

let release: Pick<Act, 'version' | 'commit'> | null = null
/** What the site is running (scripts/version.mjs). `version`: the game's, once it has one. */
async function releaseNow({ ASSETS }: Assets): Promise<Pick<Act, 'version' | 'commit'>> {
  if (release || !ASSETS) return release ?? { version: null, commit: null }
  try {
    const { commit = null } = (await (await ASSETS.fetch('https://assets/version.json')).json()) as { commit?: string | null }
    return (release = { version: null, commit })
  } catch (e) {
    console.warn('version:', e)
    return { version: null, commit: null }
  }
}

const isReason = (reason: string) => !!reason && reason.length <= AUDIT_REASON_MOST
/** Who asks for a change, and why; null: they give no reason. */
export async function actOf(request: Request, env: Assets, by: User | typeof SYSTEM_ID): Promise<Act | null> {
  let reason = ''
  try {
    reason = decodeURIComponent(request.headers.get(REASON_HEADER) ?? '').trim()
  } catch {
    // (Not encoded as it should be.)
  }
  if (!isReason(reason)) return null
  return { at: Date.now(), actor: by === SYSTEM_ID ? by : by.id, source: by === SYSTEM_ID ? 'system' : 'page', request: crypto.randomUUID(), reason, ...(await releaseNow(env)) }
}
export const noReason = () => Response.json({ error: 'reason' }, { status: 400 })
/** What the site does by itself, and why, in words. */
export const systemAct = async (env: Assets, source: 'system' | 'schedule', reason: string): Promise<Act> => ({ at: Date.now(), actor: SYSTEM_ID, source, request: crypto.randomUUID(), reason, ...(await releaseNow(env)) })

/** Makes the changes, all or none, and writes them down with them. `defaults`: what holds where nothing is kept yet, of a table with one value kept whole. */
export async function audited<T = unknown>(db: D1Database, act: Act, changes: readonly D1PreparedStatement[], defaults?: unknown): Promise<D1Result<T>[]> {
  const done = await db.batch<T>([
    db
      .prepare('INSERT INTO audit_now (id, at, actor, source, request, version, commit_id, reason, defaults) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(act.at, act.actor, act.source, act.request, act.version, act.commit, act.reason, defaults === undefined ? null : JSON.stringify(defaults)),
    ...changes,
    db.prepare('DELETE FROM audit_now'),
  ])
  return done.slice(1, -1)
}

// ── What is not kept in the database ──

const SECRET = /passw|token|secret|credential|api.?key/i
/** What differs between two sets of attributes. (Of a secret, only that it does.) */
export const entriesBetween = (type: string, object: string, was: Readonly<Record<string, AuditValue>>, now: Readonly<Record<string, AuditValue>>): Entry[] =>
  [...new Set([...Object.keys(was), ...Object.keys(now)])].flatMap((attribute) => {
    const [before, after] = [was[attribute] ?? null, now[attribute] ?? null]
    if (before === after) return []
    return [SECRET.test(attribute) ? { action: 'update', type, object, attribute, before: null, after: '已更改' } : { type, object, attribute, before, after }]
  })

const PENDING = 'audit:'
type Pending = { act: Act; entries: readonly Entry[] }
/** For the write that makes the change: there is the one only with the other. */
export const pending = (act: Act, entries: readonly Entry[]): Record<string, Pending> => (entries.length ? { [`${PENDING}${act.request}`]: { act, entries } } : {})
/** Hands on to the log what is not there yet. */
export async function sendPending(storage: DurableObjectStorage, db: D1Database) {
  for (const [key, { act, entries }] of await storage.list<Pending>({ prefix: PENDING })) {
    // (Handed on before, and not taken away: it is not written twice.)
    const add = db
      .prepare(
        `INSERT INTO audit (action, type, object, attribute, before, after)
         SELECT value ->> 'action', value ->> 'type', value ->> 'object', value ->> 'attribute', value ->> 'before', value ->> 'after' FROM json_each(?)
         WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE request = ? AND type = value ->> 'type' AND object = value ->> 'object' AND attribute = value ->> 'attribute')`,
      )
      .bind(JSON.stringify(entries), act.request)
    await audited(db, act, [add])
    await storage.delete(key)
  }
}

// ── What is read of it ──

const COLUMN = { actor: 'l.actor', type: 'l.type', object: 'l.object', attribute: 'l.attribute', commit: 'l.commit_id' } as const
type Then = { from: number; to: number }
/** The rows that are asked for: how it is said in SQL, and with what. */
function asks(asked: AuditAsked, { from, to }: Then, without?: keyof AuditAsked) {
  const by = AUDIT_FILTERS.filter((f) => asked[f] !== undefined && f !== without)
  return { where: ['l.at >= ?', 'l.at < ?', ...by.map((f) => `${COLUMN[f]} = ?`)].join(' AND '), args: [from, to, ...by.map((f) => asked[f]!)] }
}

/** The log, newest first, AUDIT_PAGE at a time, from before that row on. */
export async function readAudit(db: D1Database, asked: AuditAsked, then: Then, before = Number.MAX_SAFE_INTEGER): Promise<AuditEntry[]> {
  const { where, args } = asks(asked, then)
  const { results } = await db
    .prepare(
      `SELECT l.*, u.username, u.name, o.name AS object_name FROM audit_log l LEFT JOIN users u ON u.id = l.actor LEFT JOIN users o ON l.type = 'user' AND o.id = l.object
       WHERE ${where} AND l.id < ? ORDER BY l.id DESC LIMIT ?`,
    )
    .bind(...args, before, AUDIT_PAGE)
    .all<Omit<AuditEntry, 'actor' | 'commit' | 'objectName'> & { actor: string; commit_id: string | null; username: string | null; name: string | null; object_name: string | null }>()
  return results.map(({ actor, commit_id: commit, username, name, object_name: objectName, ...row }) => ({ ...row, actor: { id: actor, username, name }, commit, objectName }))
}
/** What each may be asked for, given all the others. */
export async function auditChoices(db: D1Database, asked: AuditAsked, then: Then): Promise<AuditChoices> {
  const found = await db.batch<AuditChoice>(
    AUDIT_FILTERS.map((f) => {
      const { where, args } = asks(asked, then, f)
      const account = f === 'actor' ? 'u.id = l.actor' : f === 'object' ? `l.type = 'user' AND u.id = l.object` : 'false'
      return db.prepare(`SELECT ${COLUMN[f]} AS value, l.type, u.name, MAX(l.id) AS last FROM audit_log l LEFT JOIN users u ON ${account} WHERE ${where} AND ${COLUMN[f]} <> '' GROUP BY 1 ORDER BY last DESC`).bind(...args)
    }),
  )
  return Object.fromEntries(AUDIT_FILTERS.map((f, i) => [f, found[i].results.map(({ value, type, name }) => ({ value, type, name }))])) as AuditChoices
}
