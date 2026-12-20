// The workshop's server (worker/workshop.ts) on the migrations, over a D1 made of Node's own SQLite.

import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

import { beforeEach, describe, expect, test } from 'vitest'

import { solve, readLevel } from '@/puzzles/anycube/game'
import { written } from '@/puzzles/anycube/workshop/code'
import { newDraft, toLevel } from '@/puzzles/anycube/workshop/draft'
import type { AuthEnv, User } from '../worker/auth'
import { handleWorkshop } from '../worker/workshop'

/** As much of D1 as the workshop asks of it. */
function d1(db: DatabaseSync) {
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
    batch: async (all: ReturnType<typeof statement>[]) => {
      db.exec('BEGIN')
      try {
        const out = all.map((s) => (/^\s*SELECT/i.test(s.sql) ? { results: db.prepare(s.sql).all(...(s.args as never[])) } : (db.prepare(s.sql).run(...(s.args as never[])), { results: [] })))
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}

let env: AuthEnv
const maker: User = { id: 'u1', username: 'u1', name: '甲', chips: 0, claims: 0 }
const player: User = { id: 'u2', username: 'u2', name: '乙', chips: 0, claims: 0 }

beforeEach(() => {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'))
  for (const u of [maker, player]) db.prepare('INSERT INTO users (id, username, name, created_at) VALUES (?, ?, ?, 0)').run(u.id, u.username, u.name)
  env = { DB: d1(db) } as unknown as AuthEnv
})

const call = async (user: User, method: string, path: string, body?: unknown) => {
  const r = await handleWorkshop(new Request(`http://x/api/anycube/workshop${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), env, user)
  return { status: r!.status, json: (await r!.json().catch(() => null)) as Record<string, unknown> }
}

/** The new board, published by its maker with its fewest way. */
async function publishOne() {
  const d = newDraft('draft-1', '第一关')
  const way = solve(readLevel(toLevel(d)))!
  const r = await call(maker, 'POST', '', { draft: d.id, ...written(d), way, best: way })
  expect(r.status).toBe(200)
  return r.json.id as string
}

describe('stars for a level', () => {
  test('given and changed, one each, its average and count kept', async () => {
    const id = await publishOne()
    expect((await call(player, 'POST', `/${id}/rate`, { stars: 4 })).json).toEqual({ stars: 4, rated: 1 })
    expect((await call(player, 'POST', `/${id}/rate`, { stars: 2 })).json).toEqual({ stars: 2, rated: 1 })
    const got = await call(player, 'GET', `/${id}`)
    expect([got.json.stars, got.json.rated, got.json.myStars]).toEqual([2, 1, 2])
    expect((await call(maker, 'GET', `/${id}`)).json.myStars).toBe(null)
  })
  test("not by the level's maker", async () => {
    const id = await publishOne()
    expect((await call(maker, 'POST', `/${id}/rate`, { stars: 5 })).status).toBe(403)
  })
  test('only a whole 1 to 5, and only for a level there is', async () => {
    const id = await publishOne()
    for (const stars of [0, 6, 2.5, '3', null]) expect((await call(player, 'POST', `/${id}/rate`, { stars })).status).toBe(400)
    expect((await call(player, 'POST', '/nothing/rate', { stars: 3 })).status).toBe(404)
  })
  test('listed, the best liked first', async () => {
    const a = await publishOne()
    const d = newDraft('draft-2', '第二关')
    const b = (await call(maker, 'POST', '', { draft: d.id, ...written(d), way: solve(readLevel(toLevel(d)))!, best: solve(readLevel(toLevel(d)))! })).json.id as string
    await call(player, 'POST', `/${a}/rate`, { stars: 3 })
    await call(player, 'POST', `/${b}/rate`, { stars: 5 })
    const list = (await call(player, 'GET', '?sort=rated')).json.levels as { id: string; stars: number }[]
    expect(list.map((l) => [l.id, l.stars])).toEqual([
      [b, 5],
      [a, 3],
    ])
  })
  test('gone with its level', async () => {
    const id = await publishOne()
    await call(player, 'POST', `/${id}/rate`, { stars: 5 })
    expect((await call(maker, 'DELETE', `/${id}`)).status).toBe(200)
    expect((await call(player, 'POST', `/${id}/rate`, { stars: 5 })).status).toBe(404)
  })
})

describe('a level published', () => {
  const d = newDraft('draft-1', '第一关')
  const best = solve(readLevel(toLevel(d)))!
  // (Turned round and back first: the maker's way, longer than the fewest.)
  const way = ['left', 'right', ...best]
  const send = (body: Record<string, unknown>) => call(maker, 'POST', '', { draft: d.id, ...written(d), ...body })
  test("with its maker's way and the fewest, kept as the fewest", async () => {
    const r = await send({ way, best })
    expect(r.status).toBe(200)
    expect((await call(player, 'GET', `/${r.json.id}`)).json.fewest).toBe(best.length)
  })
  test('not without both ways, each winning it, the fewest no longer than the other', async () => {
    expect((await send({ way })).status).toBe(400)
    expect((await send({ best })).status).toBe(400)
    expect((await send({ way, best: [...best, 0] })).status).toBe(400)
    expect((await send({ way: best, best: way })).status).toBe(400)
    expect((await send({ way: ['left'], best })).status).toBe(400)
  })
})
