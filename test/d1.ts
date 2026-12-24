// A D1 made of Node's own SQLite, on the migrations: as much of D1 as the Worker asks of it, for the tests of its server.

import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

/** A database as the migrations make it, its foreign keys kept as D1 keeps them. */
export function migrated() {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'))
  return db
}

/** What a request that changes something says of why (worker/audit.ts). */
export const WHY = { 'X-Reason': encodeURIComponent('测试') }
/** What of the audit log (migrations/0032) was written by changes made as they should be, in order. */
export const auditOf = (db: DatabaseSync) =>
  db.prepare("SELECT actor, type, object, attribute, before, after FROM audit_log WHERE source <> 'direct' ORDER BY id").all().map((r) => Object.values(r))

/** Fails on a change that is written down as made to the database itself: it was not made by `audited` (worker/audit.ts). */
export function d1(db: DatabaseSync) {
  const direct = () => db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE source = 'direct'").get()!.n
  const watched = <T>(does: () => T): T => {
    const was = direct()
    const out = does()
    if (direct() !== was) throw new Error('a change that is not in the audit log as it should be: use audited (worker/audit.ts)')
    return out
  }
  const statement = (sql: string, args: unknown[] = []) => ({
    sql,
    args,
    bind: (...a: unknown[]) => statement(sql, a),
    first: async <T>() => watched(() => (db.prepare(sql).get(...(args as never[])) ?? null) as T | null),
    all: async <T>() => watched(() => ({ results: db.prepare(sql).all(...(args as never[])) as T[] })),
    run: async () => watched(() => (db.prepare(sql).run(...(args as never[])), { success: true })),
  })
  return {
    prepare: (sql: string) => statement(sql),
    // (One transaction, as D1's: all of it, or none.)
    batch: async (all: ReturnType<typeof statement>[]) => {
      db.exec('BEGIN')
      try {
        const out = watched(() => all.map((s) => (/^\s*SELECT|\bRETURNING\b/i.test(s.sql) ? { results: db.prepare(s.sql).all(...(s.args as never[])) } : { results: [], meta: { changes: Number(db.prepare(s.sql).run(...(s.args as never[])).changes) } })))
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}
