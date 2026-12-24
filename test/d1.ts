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

export function d1(db: DatabaseSync) {
  const statement = (sql: string, args: unknown[] = []) => ({
    sql,
    args,
    bind: (...a: unknown[]) => statement(sql, a),
    first: async <T>() => (db.prepare(sql).get(...(args as never[])) ?? null) as T | null,
    all: async <T>() => ({ results: db.prepare(sql).all(...(args as never[])) as T[] }),
    run: async () => (db.prepare(sql).run(...(args as never[])), { success: true }),
  })
  return {
    prepare: (sql: string) => statement(sql),
    // (One transaction, as D1's: all of it, or none.)
    batch: async (all: ReturnType<typeof statement>[]) => {
      db.exec('BEGIN')
      try {
        const out = all.map((s) => (/^\s*SELECT|\bRETURNING\b/i.test(s.sql) ? { results: db.prepare(s.sql).all(...(s.args as never[])) } : { results: [], meta: { changes: Number(db.prepare(s.sql).run(...(s.args as never[])).changes) } }))
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}
